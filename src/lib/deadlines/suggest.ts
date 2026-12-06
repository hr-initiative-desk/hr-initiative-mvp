// Suggested deadlines (Mo, Dec 5): work back from a project's goal date along the "waits on" links, so each open card
// gets the latest day it can finish without making anything after it late. Plain arithmetic, so every date has a trace
// a person can read: which goal, which cards wait on it, and how many days each of them needs.
// Pure and unit tested. Sealed and finished cards are never nodes: a sealed card can't move a shared card's date or appear in a trace.
// Dates are about cards, never people: nothing here reads an owner, ranks anyone or counts what someone carries.
import type { Goal, Item } from "@/lib/data/types";

/** Days a card still needs, by lane. A rough, stated rule rather than a guess per card, so the trace can say it. */
export const DAYS_LEFT = { open: 2, in_progress: 1 } as const;

export type Step =
  | { kind: "goal"; project: string; date: string }
  /** `title` waits on the card below it. It is due `deadline` (set by a person, or suggested) and needs `days`. */
  | { kind: "waiter"; id: string; title: string; deadline: string; source: "set" | "suggested"; days: number };

export type Plan = {
  itemId: string;
  title: string;
  project: string | null;
  /** The days this card itself needs (DAYS_LEFT by lane). */
  days: number;
  /** Latest finish: the last day it can be done without making the goal or a later card late. Can be in the past. */
  latest: string;
  /** What the desk offers: `latest`, or today when that has passed. */
  suggest: string;
  /** Earliest finish if work on the chain started today. */
  earliest: string;
  /** Days between earliest and latest finish. Below zero means the chain can't make it as planned. */
  slack: number;
  /** Some open card waits on this one. */
  hasWaiters: boolean;
  /** Has the least slack in its project and sits on a chain: a slip here moves the goal. */
  critical: boolean;
  current: string | null;
  /** Why a person might act: no date yet, or a date after `latest`. Null when the current date already fits. */
  reason: "noDate" | "tooLate" | null;
  /** From the deciding constraint (a goal, or a date a person set) down to the card that waits on this one. */
  trace: Step[];
};

export const toDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const ms = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return Date.UTC(y, m - 1, d); };
export const addDays = (iso: string, n: number) => new Date(ms(iso) + n * 86_400_000).toISOString().slice(0, 10);
export const between = (a: string, b: string) => Math.round((ms(b) - ms(a)) / 86_400_000);

/** The goal for a project name (case does not matter), or null. */
export function goalFor(goals: readonly Goal[], project: string | null | undefined): Goal | null {
  const p = project?.trim().toLowerCase();
  return p ? goals.find((g) => g.project.toLowerCase() === p) ?? null : null;
}

type Bound = { date: string; trace: Step[] };

/** One plan per open, shareable card that a goal reaches (directly or through cards that wait on it). */
export function planDeadlines(items: readonly Item[], goals: readonly Goal[], now: Date): Map<string, Plan> {
  const today = toDay(now);
  const nodes = items.filter((i) => !i.sealed && i.status !== "done");
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const waiters = new Map<string, Item[]>();
  for (const n of nodes) if (n.waitsOn && byId.has(n.waitsOn)) waiters.set(n.waitsOn, [...(waiters.get(n.waitsOn) ?? []), n]);
  const days = (i: Item) => (i.status === "in_progress" ? DAYS_LEFT.in_progress : DAYS_LEFT.open);

  // Latest finish, worked back from goals. Memoized; a loop (which the backend refuses) just stops, and then the result
  // depends on which card was visited first.
  const lfMemo = new Map<string, Bound | null>();
  const busy = new Set<string>();
  const lf = (i: Item): Bound | null => {
    if (lfMemo.has(i.id)) return lfMemo.get(i.id)!;
    if (busy.has(i.id)) return null;
    busy.add(i.id);
    let best: Bound | null = null;
    const g = goalFor(goals, i.project);
    if (g) best = { date: g.date, trace: [{ kind: "goal", project: g.project, date: g.date }] };
    for (const w of [...(waiters.get(i.id) ?? [])].sort((a, b) => a.title.localeCompare(b.title))) {
      const lw = lf(w);
      // A date a person set wins when it is tighter than what the goal allows; otherwise the suggested date is the deadline.
      const dl: { date: string; source: "set" | "suggested"; base: Step[] } | null =
        w.dueDate && (!lw || w.dueDate <= lw.date) ? { date: w.dueDate, source: "set", base: [] } : lw ? { date: lw.date, source: "suggested", base: lw.trace } : null;
      if (!dl) continue;
      const date = addDays(dl.date, -days(w));
      if (!best || date < best.date) best = { date, trace: [...dl.base, { kind: "waiter", id: w.id, title: w.title, deadline: dl.date, source: dl.source, days: days(w) }] };
    }
    busy.delete(i.id);
    lfMemo.set(i.id, best);
    return best;
  };

  // Earliest finish if the chain above it starts today.
  const efMemo = new Map<string, string>();
  const ef = (i: Item, seen = new Set<string>()): string => {
    if (efMemo.has(i.id)) return efMemo.get(i.id)!;
    seen.add(i.id);
    const b = i.waitsOn ? byId.get(i.waitsOn) : undefined;
    const start = b && !seen.has(b.id) ? ef(b, seen) : today;
    const out = addDays(start, days(i));
    efMemo.set(i.id, out);
    return out;
  };

  const plans = new Map<string, Plan>();
  for (const i of nodes) {
    const b = lf(i);
    if (!b) continue;
    const earliest = ef(i);
    const suggest = b.date < today ? today : b.date;
    // Compared with the day offered, so a card already due on it (today, when the latest day has passed) needs nothing more.
    const reason = !i.dueDate ? "noDate" : i.dueDate > suggest ? "tooLate" : null;
    plans.set(i.id, {
      itemId: i.id, title: i.title, project: i.project ?? null, days: days(i), latest: b.date, suggest, hasWaiters: waiters.has(i.id),
      earliest, slack: between(earliest, b.date), critical: false, current: i.dueDate, reason, trace: b.trace,
    });
  }
  // Critical path: per project, the chained cards with the least slack.
  const onChain = (id: string) => waiters.has(id) || (!!byId.get(id)?.waitsOn && byId.has(byId.get(id)!.waitsOn!));
  const least = new Map<string, number>();
  for (const p of plans.values()) if (onChain(p.itemId)) { const k = (p.project ?? "").toLowerCase(); least.set(k, Math.min(least.get(k) ?? Infinity, p.slack)); }
  for (const p of plans.values()) if (onChain(p.itemId) && least.get((p.project ?? "").toLowerCase()) === p.slack) p.critical = true;
  return plans;
}

/** Plans a person might act on (no date, or a date after the latest finish), the tightest first. */
export function actionable(plans: Map<string, Plan>, project?: string | null): Plan[] {
  const p = project?.toLowerCase();
  return [...plans.values()]
    .filter((x) => x.reason !== null && (p === undefined || (x.project ?? "").toLowerCase() === (p ?? "")))
    .sort((a, b) => a.latest.localeCompare(b.latest) || a.title.localeCompare(b.title));
}
