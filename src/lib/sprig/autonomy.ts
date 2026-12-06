// Sprig on its own: what Sprig may do without asking, by the AI help level. Pure, no React.
//
// Every thing Sprig can do has a blast radius (how much it changes, and how hard it is to take back):
//   screen  Moves the screen only (go to a page, filter the board, start a walk). Changes no data. Always fine.
//   low     Changes a card's field, written to history with Undo (set suggested due dates).
//   medium  Starts work that makes new proposals, never board cards (read pasted notes with AI). Costs a model call.
//   high    Puts something on the board or changes who is responsible (approve a card). Sprig never does it itself:
//           it walks the person there and the person (or the Line up flow on Intake) presses.
//   never   Sealed work, anything about one person. Sprig does not touch it and does not offer to.
// Mirrors the approval heat map (docs/product/approval-heat-map.md, src/lib/agentic/risk.ts once that lands):
// gate(level, band) there: Suggest and Fill in ask for every desk change (Fill in only fills proposals); Line up does
// low and medium blast alone after an 8 second hold the person can stop. High always asks. Never is never.
// Screen moves change no data, so Sprig makes them at every level (that is what Sprig daily always did).
// TODO when risk.ts is on main: read gate(level, band) instead of this table.
import type { Level } from "@/lib/agentic/level";

export type Blast = "screen" | "low" | "medium" | "high" | "never";
/** do: Sprig does it now (with Undo where the desk has one). hold: does it after a short countdown with Stop.
 *  ask: waits for the person's tap. no: Sprig never does it. */
export type Verdict = "do" | "hold" | "ask" | "no";

const TABLE: Record<Blast, Record<Level, Verdict>> = {
  screen: { suggest: "do", fill: "do", lineup: "do" },
  low: { suggest: "ask", fill: "ask", lineup: "hold" },
  medium: { suggest: "ask", fill: "ask", lineup: "hold" },
  high: { suggest: "ask", fill: "ask", lineup: "ask" },
  never: { suggest: "no", fill: "no", lineup: "no" },
};

export function sprigMay(level: Level, blast: Blast): Verdict {
  return TABLE[blast][level];
}

/** True when Sprig may start this by itself (a proactive nudge runs it without a tap). */
export const actsAlone = (v: Verdict) => v === "do" || v === "hold";

/** How long a held action waits for a Stop, in ms. */
export const HOLD_MS = 8000;
