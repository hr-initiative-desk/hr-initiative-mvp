// One project as a page: its cards by status, who is named on them, what is stuck, and the next thing to do.
// Pure, so it is unit tested. Same rules as the project summary and Work's filter bar (lib/brief/filter):
// only shareable cards are counted or listed, and nothing here scores or ranks a person.
import type { Item, Meeting, StoredProposal } from "@/lib/data/types";
import { matchesFilter } from "@/lib/brief/filter";
import { openBlocker } from "@/lib/waits/waits";
import { NO_PROJECT, projectOf, proposalProject } from "./summary";
import { daysUntil } from "@/ui/format";

/** A project travels in the URL as ?p=<name>; the no-project bucket as ?other=1, so no typed name can collide with it. */
export const projectHref = (key: string) => (key === NO_PROJECT ? "/projects?other=1" : `/projects?p=${encodeURIComponent(key)}`);
export const paramToKey = (p: string | null, other = false): string | null => (other ? NO_PROJECT : p === null || p === "" ? null : p);

/** Only cards due within this many days are offered as "move it forward"; later ones are not urgent. */
export const DUE_SOON_DAYS = 14;

export type Role = "owner" | "responsible" | "approves" | "consulted" | "supports" | "informed";
export type Involved = { name: string; on: { id: string; title: string; role: Role }[] };

export type NextStep =
  | { kind: "approve"; count: number }
  | { kind: "overdue"; item: Item; days: number }
  | { kind: "noOwner"; item: Item }
  | { kind: "blocked"; item: Item; blocker: Item }
  | { kind: "noDate"; item: Item }
  | { kind: "dueSoon"; item: Item; days: number };

export type ProjectView = {
  key: string;
  lanes: { open: Item[]; inProgress: Item[]; done: Item[] };
  /** Shareable cards: the sum of the three lanes. */
  total: number;
  waiting: StoredProposal[];
  overdue: Item[];
  noOwner: Item[];
  blocked: { item: Item; blocker: Item }[];
  involved: Involved[];
  /** Ordered: proposals to approve, then overdue, unowned, blocked, undated, and what is due within DUE_SOON_DAYS. */
  next: NextStep[];
  sealed: number;
};

const byDue = (a: Item, b: Item) => (a.dueDate ?? "9999") < (b.dueDate ?? "9999") ? -1 : (a.dueDate ?? "9999") > (b.dueDate ?? "9999") ? 1 : a.title.localeCompare(b.title);

export function projectView(key: string, items: Item[], proposals: StoredProposal[], meetings: Meeting[], now: Date): ProjectView {
  const mine = items.filter((i) => projectOf(i) === key);
  const cards = mine.filter((i) => i.sealed === false);
  const pick = (f: Parameters<typeof matchesFilter>[1]) => cards.filter((i) => matchesFilter(i, f, now)).sort(byDue);
  const lanes = { open: pick("open"), inProgress: pick("inProgress"), done: pick("done") };
  const overdue = pick("overdue");
  const noOwner = pick("noOwner");
  // A blocker is named only when it is itself a shareable card, so a shared card never points at sealed work.
  const blocked = cards
    .filter((i) => i.status !== "done")
    .map((item) => ({ item, blocker: openBlocker(item, items) }))
    .filter((x): x is { item: Item; blocker: Item } => !!x.blocker && x.blocker.sealed === false)
    .sort((a, b) => byDue(a.item, b.item));
  const waiting = proposals.filter((p) => p.status === "open" && proposalProject(p, meetings) === key);

  const people = new Map<string, Involved>();
  const add = (name: string | null | undefined, i: Item, role: Role) => {
    const n = name?.trim();
    if (!n) return;
    const p = people.get(n) ?? { name: n, on: [] };
    if (!p.on.some((x) => x.id === i.id && x.role === role)) p.on.push({ id: i.id, title: i.title, role });
    people.set(n, p);
  };
  for (const i of [...lanes.open, ...lanes.inProgress, ...lanes.done]) {
    add(i.ownerName, i, "owner");
    const r = i.roles;
    if (!r) continue;
    if (r.responsible !== i.ownerName) add(r.responsible, i, "responsible");
    add(r.approve, i, "approves");
    r.consult.forEach((n) => add(n, i, "consulted"));
    r.support.forEach((n) => add(n, i, "supports"));
    r.inform.forEach((n) => add(n, i, "informed"));
  }
  // Alphabetical, never by how much someone carries.
  const involved = [...people.values()].sort((a, b) => a.name.localeCompare(b.name));

  const next: NextStep[] = [];
  const used = new Set<string>();
  const take = (s: NextStep) => { if ("item" in s) { if (used.has(s.item.id)) return; used.add(s.item.id); } next.push(s); };
  if (waiting.length) take({ kind: "approve", count: waiting.length });
  overdue.forEach((item) => take({ kind: "overdue", item, days: -daysUntil(item.dueDate!, now) }));
  noOwner.forEach((item) => take({ kind: "noOwner", item }));
  blocked.forEach(({ item, blocker }) => take({ kind: "blocked", item, blocker }));
  [...lanes.open, ...lanes.inProgress].filter((i) => !i.dueDate).forEach((item) => take({ kind: "noDate", item }));
  [...lanes.open, ...lanes.inProgress].sort(byDue).filter((i) => i.dueDate && daysUntil(i.dueDate, now) <= DUE_SOON_DAYS).forEach((item) => take({ kind: "dueSoon", item, days: daysUntil(item.dueDate!, now) }));

  return { key, lanes, total: cards.length, waiting, overdue, noOwner, blocked, involved, next, sealed: mine.length - cards.length };
}
