// Built-in reminders (Dec 6). A person sets one on a card or a project; when it is due the desk shows it in the bell,
// can raise a browser notification and lets Sprig mention it. Pure rules here; storage and timers in the component.
//
// Kept in this browser per desk and person (the same scope as the AI log), so a reminder is only ever seen by the person
// who set it, on the account and view that set it. A reminder never stores a card's title: the text is read at fire time
// from the cards the viewer can read, so a card that was sealed or taken away since never leaks through a reminder.
// Text meant for outside the app (a browser notification, a lock screen) never carries a sealed card's title.
import type { Goal, Item } from "@/lib/data/types";
import { projectOf } from "@/lib/projects/summary";

export type When = "day_before" | "morning_of" | "custom";
export type Target = { kind: "card"; id: string } | { kind: "project"; key: string };
export type Reminder = {
  id: string;
  target: Target;
  when: When;
  /** ISO time, for "custom" (and every sample). */
  at: string | null;
  createdAt: string;
  firedAt: string | null;
  readAt: string | null;
  /** Seeded by the demo desk; labelled Sample. */
  sample?: boolean;
};

export const MAX_REMINDERS = 100;
/** Local hour a day-based reminder fires at. */
export const REMIND_HOUR = 9;

const atHour = (iso: string, dayShift: number) => {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  return new Date(y, m - 1, d + dayShift, REMIND_HOUR, 0, 0, 0);
};

/** The date a target is due: a card's due date; a project's goal date, else its soonest open card date. */
export function targetDue(t: Target, items: readonly Item[], goals: readonly Goal[] = []): string | null {
  if (t.kind === "card") {
    const i = items.find((x) => x.id === t.id);
    return i && i.status !== "done" ? i.dueDate : null;
  }
  const goal = goals.find((g) => g.project === t.key)?.date;
  if (goal) return goal;
  const dates = items.filter((i) => projectOf(i) === t.key && i.status !== "done" && i.dueDate).map((i) => i.dueDate!).sort();
  return dates[0] ?? null;
}

/** When a reminder goes off, or null when it cannot (no date, or the card is gone or done). Day-based ones follow date changes. */
export function fireTime(r: Pick<Reminder, "target" | "when" | "at">, items: readonly Item[], goals: readonly Goal[] = []): Date | null {
  if (r.when === "custom") {
    const d = r.at ? new Date(r.at) : null;
    return d && !Number.isNaN(d.getTime()) ? d : null;
  }
  const due = targetDue(r.target, items, goals);
  if (!due || !/^\d{4}-\d{2}-\d{2}$/.test(due)) return null;
  return atHour(due, r.when === "day_before" ? -1 : 0);
}

/** Reminders whose time has come and that have not fired yet, oldest first. A card the viewer cannot read never fires. */
export function dueNow(list: readonly Reminder[], items: readonly Item[], goals: readonly Goal[], now: Date): Reminder[] {
  return list
    .filter((r) => !r.firedAt && readable(r, items))
    .map((r) => ({ r, t: fireTime(r, items, goals) }))
    .filter((x): x is { r: Reminder; t: Date } => !!x.t && x.t.getTime() <= now.getTime())
    .sort((a, b) => a.t.getTime() - b.t.getTime())
    .map((x) => x.r);
}

export function readable(r: Reminder, items: readonly Item[]): boolean {
  return r.target.kind === "card" ? items.some((i) => i.id === (r.target as { id: string }).id) : true;
}

export type ReminderText = { title: string; body: string; sealed: boolean };
const projectLabel = (key: string, none: string) => (key.startsWith("\u0000") ? none : key);

/** In-app text: the viewer can read the card (it is in their list), so a sealed card's own title shows here only. */
export function inAppText(r: Reminder, items: readonly Item[], c: ReminderCopy, now: Date): ReminderText | null {
  if (r.target.kind === "card") {
    const id = r.target.id;
    const i = items.find((x) => x.id === id);
    if (!i) return null;
    return { title: i.title, body: c.cardBody(i.dueDate, i.ownerName, now), sealed: i.sealed };
  }
  const key = r.target.key;
  const open = items.filter((i) => projectOf(i) === key && i.status !== "done");
  const soon = open.filter((i) => i.dueDate && daysBetween(now, i.dueDate) <= 3);
  return { title: projectLabel(key, c.noProject), body: c.projectBody(open.length, soon.length), sealed: false };
}

/** Text for outside the app (browser notification): a sealed card is named only as a private card. */
export function outsideText(r: Reminder, items: readonly Item[], c: ReminderCopy, now: Date): ReminderText | null {
  const t = inAppText(r, items, c, now);
  if (!t) return null;
  // A project's name can itself be sensitive ("Case: J. Smith"): name it outside the app only when it holds a standard card.
  const hidden = t.sealed || (r.target.kind === "project" && !items.some((i) => projectOf(i) === (r.target as { key: string }).key && !i.sealed));
  return hidden ? { title: c.sealedTitle, body: c.sealedBody, sealed: true } : t;
}

export type ReminderCopy = {
  noProject: string;
  sealedTitle: string;
  sealedBody: string;
  cardBody(due: string | null, owner: string | null, now: Date): string;
  projectBody(open: number, soon: number): string;
};

export function daysBetween(now: Date, iso: string): number {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86_400_000);
}

/** Adds or replaces the reminder for the same target and timing; the list stays at most MAX_REMINDERS (oldest fired go first). */
export function upsert(list: readonly Reminder[], r: Reminder): Reminder[] {
  const same = (x: Reminder) => sameTarget(x.target, r.target) && x.when === r.when && (r.when !== "custom" || x.at === r.at);
  const next = [...list.filter((x) => !same(x)), r];
  while (next.length > MAX_REMINDERS) {
    const k = next.findIndex((x) => !!x.firedAt);
    next.splice(k >= 0 ? k : 0, 1);
  }
  return next;
}

export const sameTarget = (a: Target, b: Target) => a.kind === b.kind && (a.kind === "card" ? a.id === (b as { id: string }).id : a.key === (b as { key: string }).key);

export function forTarget(list: readonly Reminder[], t: Target): Reminder[] {
  return list.filter((r) => sameTarget(r.target, t));
}

/** Demo samples: two cards due soonest and one project, going off 20 s, 50 s and 90 s after the demo loads. Unsealed cards only. */
export function sampleReminders(items: readonly Item[], now: Date, newId: () => string): Reminder[] {
  const cards = items.filter((i) => !i.sealed && i.status !== "done" && i.dueDate).sort((a, b) => a.dueDate!.localeCompare(b.dueDate!)).slice(0, 2);
  const project = cards[0] ? projectOf(cards[0]) : items.find((i) => !i.sealed) ? projectOf(items.find((i) => !i.sealed)!) : null;
  const at = (s: number) => new Date(now.getTime() + s * 1000).toISOString();
  const base = { when: "custom" as const, createdAt: now.toISOString(), firedAt: null, readAt: null, sample: true };
  const out: Reminder[] = cards.map((i, n) => ({ ...base, id: newId(), target: { kind: "card", id: i.id }, at: at(n === 0 ? 20 : 50) }));
  if (project) out.push({ ...base, id: newId(), target: { kind: "project", key: project }, at: at(90) });
  return out;
}

/** Parses stored reminders, dropping anything malformed. */
export function parseReminders(raw: string | null): Reminder[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw) as unknown;
    if (!Array.isArray(v)) return [];
    return v.filter((r): r is Reminder => {
      if (!r || typeof r !== "object") return false;
      const x = r as Reminder;
      const t = x.target as Target | undefined;
      const okT = !!t && ((t.kind === "card" && typeof t.id === "string") || (t.kind === "project" && typeof t.key === "string"));
      return typeof x.id === "string" && okT && ["day_before", "morning_of", "custom"].includes(x.when) && typeof x.createdAt === "string";
    }).slice(-MAX_REMINDERS);
  } catch { return []; }
}
