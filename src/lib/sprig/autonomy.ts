// Sprig on its own: what Sprig may do without asking, by the AI help level. Pure, no React.
//
// Every thing Sprig can do has a blast radius (how much it changes, and how hard it is to take back):
//   screen  Moves the screen only (go to a page, filter the board, start a walk). Changes no data. Always fine.
//   low     Changes a card's field, written to history with Undo (set suggested due dates).
//   medium  Starts work that makes new proposals, never board cards (read pasted notes with AI). Costs a model call.
//   high    Puts something on the board or changes who is responsible (approve a card). Sprig buddy never does it itself:
//           it walks the person there and the person (or, at Auto, the Intake hold and the walk's countdown) presses.
//   never   Sealed work, anything about one person. Sprig does not touch it and does not offer to.
// The desk-change rows read the approval heat map's own gate (src/lib/agentic/risk.ts, docs/product/approval-heat-map.md),
// so Sprig and the Intake page never disagree: "auto" there means Sprig acts alone after the same short hold with Stop;
// "batch" and "one" mean it asks. Today that is: Suggest and Fill in ask; Auto (stored as "lineup") acts alone on low and medium.
// Screen moves change no data, so Sprig makes them at every level (that is what Sprig daily always did).
import type { Level } from "@/lib/agentic/level";
import { gate } from "@/lib/agentic/risk";

export type Blast = "screen" | "low" | "medium" | "high" | "never";
/** do: Sprig does it now. hold: does it after a short countdown with Stop. ask: waits for the person's tap.
 *  no: Sprig never does it. */
export type Verdict = "do" | "hold" | "ask" | "no";

export function sprigMay(level: Level, blast: Blast): Verdict {
  if (blast === "screen") return "do";
  if (blast === "never") return "no";
  return gate(level, blast) === "auto" ? "hold" : "ask";
}

/** True when Sprig may start this by itself (a proactive nudge runs it without a tap). */
export const actsAlone = (v: Verdict) => v === "do" || v === "hold";

/** How long a held action waits for a Stop, in ms (the same hold Auto uses on Intake). */
export const HOLD_MS = 8000;
