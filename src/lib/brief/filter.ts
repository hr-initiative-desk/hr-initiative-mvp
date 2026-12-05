// R-Tier 1. The Monday brief's numbers as filters: tapping a number opens Work showing exactly the cards it counted.
// Same rules as buildBrief, and the same fail-closed stance: only a card that is explicitly unsealed can match,
// so a filter never brings sealed work onto the screen under a number that never counted it.
import type { Item } from "@/lib/data/types";
import { daysUntil } from "@/ui/format";

export type BriefFilter = "open" | "inProgress" | "done" | "overdue" | "dueThisWeek" | "noOwner";
export const BRIEF_FILTERS: readonly BriefFilter[] = ["open", "inProgress", "done", "overdue", "dueThisWeek", "noOwner"];
export const isBriefFilter = (x: unknown): x is BriefFilter => typeof x === "string" && (BRIEF_FILTERS as readonly string[]).includes(x);

export function matchesFilter(i: Item, f: BriefFilter, now: Date): boolean {
  if (i.sealed !== false) return false;
  const notDone = i.status !== "done";
  const d = i.dueDate ? daysUntil(i.dueDate, now) : null;
  switch (f) {
    case "open": return i.status === "open";
    case "inProgress": return i.status === "in_progress";
    case "done": return i.status === "done";
    case "overdue": return notDone && d !== null && d < 0;
    case "dueThisWeek": return notDone && d !== null && d >= 0 && d <= 7;
    case "noOwner": return notDone && !i.ownerName;
  }
}

export function applyFilter(items: Item[], f: BriefFilter | null, now: Date | null): Item[] {
  return f && now ? items.filter((i) => matchesFilter(i, f, now)) : items;
}
