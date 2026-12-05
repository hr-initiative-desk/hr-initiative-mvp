// Card view: one grid, ordered by what needs attention. Only the card's own due date and gaps decide the order,
// never who owns it, so the view can not read as a ranking of people.
import type { Item } from "@/lib/data/types";

export type CardState = "late" | "gap" | "soon" | "later" | "done";
const RANK: Record<CardState, number> = { late: 0, gap: 1, soon: 2, later: 3, done: 4 };
const DAY = 86_400_000;
const SOON_DAYS = 7;

const days = (iso: string, now: Date) => Math.round((Date.parse(`${iso}T12:00:00Z`) - Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 12)) / DAY);

export function cardState(i: Item, now: Date): CardState {
  if (i.status === "done") return "done";
  if (i.dueDate && days(i.dueDate, now) < 0) return "late";
  if (!i.ownerName || !i.dueDate) return "gap";
  return days(i.dueDate, now) <= SOON_DAYS ? "soon" : "later";
}

export function cardOrder(items: Item[], now: Date): Item[] {
  return items
    .map((i, k) => ({ i, k, s: RANK[cardState(i, now)] }))
    .sort((a, b) => a.s - b.s || (a.i.dueDate ?? "9999").localeCompare(b.i.dueDate ?? "9999") || a.k - b.k)
    .map((x) => x.i);
}
