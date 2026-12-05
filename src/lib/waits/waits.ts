// "Waits on" (R17) helpers for the board and the drawer. Pure, so they test without a repo.
// They only ever see the viewer's readable items; the repo already hides a blocker the viewer cannot read.
import type { Item } from "@/lib/data/types";

/** The open card this one waits on, or null (no link, the blocker is done, or it is not on the viewer's board). */
export function openBlocker(item: Item, items: Item[]): Item | null {
  if (!item.waitsOn) return null;
  const b = items.find((x) => x.id === item.waitsOn);
  return b && b.status !== "done" ? b : null;
}

/** The card this one waits on, done or not, if the viewer can see it. */
export function blockerOf(item: Item, items: Item[]): Item | null {
  if (!item.waitsOn) return null;
  return items.find((x) => x.id === item.waitsOn) ?? null;
}

/** A short title for a chip: whole words, at most `max` characters, with an ellipsis when cut. */
export function shortTitle(t: string, max = 28): string {
  const s = t.trim().replace(/\s+/g, " ");
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  const sp = cut.lastIndexOf(" ");
  return `${(sp > max / 2 ? cut.slice(0, sp) : cut).replace(/[\s,.;:]+$/, "")}…`;
}

/** Following waitsOn from `from` reaches `target` (or loops). */
function reaches(from: string, target: string, items: Item[]): boolean {
  const seen = new Set<string>();
  for (let cur: string | null | undefined = from; cur; cur = items.find((x) => x.id === cur)?.waitsOn) {
    if (cur === target) return true;
    if (seen.has(cur)) return false;
    seen.add(cur);
  }
  return false;
}

/** Cards this one may wait on: same desk, not itself, not done, no loop, and a shared card never waits on a sealed one. Sorted by title. */
export function linkChoices(item: Item, items: Item[]): Item[] {
  return items
    .filter((b) => b.id !== item.id && b.workspaceId === item.workspaceId && b.status !== "done" && (item.sealed || !b.sealed) && !reaches(b.id, item.id, items))
    .sort((a, b) => a.title.localeCompare(b.title));
}

/** Cards that wait on this one and are still open: what finishing it would unblock. */
export function waitingOn(item: Item, items: Item[]): Item[] {
  return items.filter((x) => x.waitsOn === item.id && x.status !== "done");
}
