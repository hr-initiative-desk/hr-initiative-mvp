// When Sprig steps in on its own. Pure, no React. The watcher in src/components/desk/SprigBuddy.tsx feeds it the desk
// snapshot (src/lib/sprig/read.ts) as it changes, plus how long the person has been idle or away.
//
// Triggers, each at most once per kind per change, and snoozable for the day with "Not now":
//   arrivals  New proposals landed (a meeting was read, a source pulled one in, an import).
//   late      A card just went past its date.
//   dates     Cards with no date gained a suggested one from a project goal.
//   stale     A card in progress stopped moving for a week.
//   stuck     Notes sit in the Intake box unread, or the page has waiting work and nothing happened for a while.
//   back      The person came back after being away, and something waits.
import { NOTES_MIN, readPage, type SprigAct, type SprigSnap } from "./read";

export type NudgeKind = "arrivals" | "late" | "dates" | "stale" | "stuck" | "idle" | "back";
export type Nudge = { kind: NudgeKind; act: SprigAct; n: number };

/** Pacing, in ms. */
export const WATCH = {
  /** Notes typed and left unread this long on Intake. */
  stuckNotes: 40_000,
  /** No input this long on a page with waiting work. */
  idle: 120_000,
  /** Away (tab hidden or no input) this long counts as coming back. */
  away: 300_000,
  /** Quiet time after a nudge before the next one. */
  gap: 45_000,
};

/** A nudge from a change on the desk between two snapshots, most urgent first. Null for the first snapshot. */
export function changeNudge(prev: SprigSnap | null, cur: SprigSnap): Nudge | null {
  if (!prev) return null;
  if (cur.proposals > prev.proposals) return { kind: "arrivals", act: "approveWalk", n: cur.proposals - prev.proposals };
  if (cur.late > prev.late) return { kind: "late", act: "showLate", n: cur.late - prev.late };
  if (cur.datesToFill > prev.datesToFill) return { kind: "dates", act: "fillDates", n: cur.datesToFill };
  if (cur.stale > prev.stale) return { kind: "stale", act: "showStale", n: cur.stale - prev.stale };
  return null;
}

/** A nudge from time: coming back, notes left unread, or a quiet page with waiting work. */
export function timeNudge(o: { path: string; snap: SprigSnap; idleMs: number; awayMs: number }): Nudge | null {
  const s = o.snap;
  if (o.awayMs >= WATCH.away && (s.proposals > 0 || s.late > 0 || s.picks > 0)) return { kind: "back", act: "walkDay", n: s.proposals + s.late };
  if (o.path === "/intake" && s.notes >= NOTES_MIN && o.idleMs >= WATCH.stuckNotes) return { kind: "stuck", act: "readNotes", n: 1 };
  if (o.idleMs >= WATCH.idle) {
    const top = readPage(o.path, s).find((x) => x.act && x.act !== "sample");
    if (top?.act) return { kind: "idle", act: top.act, n: top.n };
  }
  return null;
}
