// Sprig reads the page: from the desk's counts and the page the person is on, the next things Sprig can do for them
// and the things they should do themselves. Pure, no React, no DOM. Counts only, never a card's words, and sealed
// cards are left out of every count, so nothing here can say or show a sealed item.
import type { Blast } from "./autonomy";

export type SprigAct =
  | "walkDay" | "goIntake" | "goWork" | "showLate" | "showNoOwner" | "showStale"
  | "fillDates" | "readNotes" | "approveWalk" | "sample";

/** How much each thing Sprig can do changes (src/lib/sprig/autonomy.ts). */
export const BLAST: Record<SprigAct, Blast> = {
  walkDay: "screen", goIntake: "screen", goWork: "screen", showLate: "screen", showNoOwner: "screen", showStale: "screen",
  sample: "screen", fillDates: "low", readNotes: "medium",
  // Approving puts a card on the board: Sprig walks the person to the button and never presses it on its own.
  approveWalk: "high",
};

/** What Sprig sees: counts from the readable, non-sealed desk. */
export type SprigSnap = {
  /** Proposals waiting for a yes. */
  proposals: number;
  /** Open cards past their date. */
  late: number;
  /** Open cards with no owner. */
  noOwner: number;
  /** Cards with no date where a project goal gives a suggested one (Sprig can set those, with Undo). */
  datesToFill: number;
  /** In progress cards with no change for STALE_DAYS. */
  stale: number;
  /** Characters typed in the Intake notes box. */
  notes: number;
  /** Cards on the board. */
  items: number;
  /** Rows on today's Sprig daily list. */
  picks: number;
};
export const EMPTY: SprigSnap = { proposals: 0, late: 0, noOwner: 0, datesToFill: 0, stale: 0, notes: 0, items: 0, picks: 0 };
export const STALE_DAYS = 7;
/** Enough pasted text to be worth reading. */
export const NOTES_MIN = 40;

type CardLike = { id: string; status: string; dueDate: string | null; ownerName: string | null; sealed: boolean };
type PlanLike = { itemId: string; reason: "noDate" | "tooLate" | null };

/** Builds the snapshot. `lastChange` is when each card last changed (its newest history event), ISO time. */
export function sprigSnap(o: {
  proposals: number; items: CardLike[]; plans: Iterable<PlanLike>; notes: string; today: string; now: number;
  lastChange: (id: string) => string | undefined; picks: number;
}): SprigSnap {
  const open = o.items.filter((i) => !i.sealed && i.status !== "done");
  const byId = new Map(o.items.map((i) => [i.id, i]));
  let datesToFill = 0;
  for (const p of o.plans) { const i = byId.get(p.itemId); if (p.reason === "noDate" && i && !i.sealed && i.status !== "done" && !i.dueDate) datesToFill++; }
  const staleEdge = o.now - STALE_DAYS * 86_400_000;
  return {
    proposals: o.proposals,
    late: open.filter((i) => i.dueDate !== null && i.dueDate < o.today).length,
    noOwner: open.filter((i) => !i.ownerName?.trim()).length,
    datesToFill,
    stale: open.filter((i) => { if (i.status !== "in_progress") return false; const t = Date.parse(o.lastChange(i.id) ?? ""); return Number.isFinite(t) && t < staleEdge; }).length,
    notes: o.notes.trim().length,
    items: o.items.length,
    picks: o.picks,
  };
}

export type SprigPage = "today" | "intake" | "work" | "other";
export const pageOf = (path: string): SprigPage => path === "/" ? "today" : path === "/intake" ? "intake" : path === "/work" ? "work" : "other";

/** One next step. `by`: Sprig does it, or the person does (Sprig can still walk them there with `act`). */
export type Suggestion = { key: string; by: "sprig" | "you"; act: SprigAct | null; n: number };

/** At most this many, so the list reads at a glance. */
export const READ_MAX = 4;

/**
 * The page read: what Sprig can do here and what the person should do, most useful first for this page.
 * Each page puts its own work first (notes on Intake, late and undated cards on Work, today's walk on Today).
 */
export function readPage(path: string, s: SprigSnap): Suggestion[] {
  const page = pageOf(path);
  const all: (Suggestion & { w: number })[] = [];
  const add = (key: string, by: Suggestion["by"], act: SprigAct | null, n: number, w: Partial<Record<SprigPage, number>>, base: number) =>
    all.push({ key, by, act, n, w: w[page] ?? base });
  if (s.notes >= NOTES_MIN) add("readNotes", "sprig", page === "intake" ? "readNotes" : "goIntake", 1, { intake: 100 }, 55);
  if (s.proposals > 0) add("approve", "you", "approveWalk", s.proposals, { intake: 90, today: 80 }, 70);
  if (s.picks > 0) add("walkDay", "sprig", "walkDay", s.picks, { today: 95 }, 40);
  if (s.late > 0) add("late", "sprig", "showLate", s.late, { work: 95, today: 75 }, 60);
  if (s.datesToFill > 0) add("fillDates", "sprig", "fillDates", s.datesToFill, { work: 85 }, 50);
  if (s.stale > 0) add("stale", "you", "showStale", s.stale, { work: 70 }, 35);
  if (s.noOwner > 0) add("noOwner", "you", "showNoOwner", s.noOwner, { work: 65 }, 30);
  if (s.items === 0 && s.proposals === 0 && s.notes < NOTES_MIN) add("sample", "sprig", "sample", 1, { intake: 60, today: 60 }, 60);
  return all.sort((a, b) => b.w - a.w || a.key.localeCompare(b.key)).slice(0, READ_MAX).map((x) => ({ key: x.key, by: x.by, act: x.act, n: x.n }));
}
