// The approval heat map: how much a person has to look at before the desk acts, by risk, not by a blanket rule.
// Mo, 2026-12-06: "a person approves everything" is wrong. At the top AI help level only critical or wide blast
// radius actions wait for a person; routine work just happens and can be undone.
//
// Every action is scored on three axes, each 0 to 3:
//   reach          0 changes a proposal only (nothing on the board yet), 1 one board card, 2 many cards or the
//                  whole team sees it, 3 leaves the desk (email, Slack, another app)
//   reversibility  1 one-click undo or stop before it happens, 2 undo takes work or is partial, 3 cannot be undone
//   sensitivity    1 standard work, 2 about one named person, 3 sealed
// plus two kinds of doubt:
//   guess          the desk filled a field itself, marked AI filled with its reason
//   doubt          the grounding pass raised a flag, the notes were ambiguous, a field is still blank, or the notes
//                  came from another app (a connector or an MCP client), not a person on the desk
//
// The band is read off the axes (the worst axis wins, never an average, so one hot axis cannot be diluted):
//   critical  sealed, or leaves the desk and cannot be undone
//   high      about one person, leaves the desk, cannot be undone, or doubt
//   medium    reaches many cards, undo takes work, or a guess
//   low       one board card, one-click undo, standard, nothing guessed
//   minimal   a proposal only, one-click undo, standard
//
// What each AI help level lets the desk do on its own (the "auto ceiling"):
//   suggest   nothing: the desk suggests, a person presses
//   fill      minimal (fill blank fields on proposals, marked AI filled, with Undo)
//   lineup    low (also put complete, stated, unflagged standard cards on the board, each with Undo)
// Above the ceiling: medium waits for one press on a checked list, high and critical wait for a person one at a
// time, at every level. Critical never runs by itself, whatever the level.
// Pure functions only. Sealed and one-person rules from src/lib/agentic/level.ts still apply on top.
import type { Level } from "@/lib/agentic/level";
import type { Proposal } from "@/lib/extraction/postpass";

export type Axis = 0 | 1 | 2 | 3;
export type Risk = { reach: Axis; reversibility: Axis; sensitivity: Axis; guess?: boolean; doubt?: boolean };
export const BANDS = ["minimal", "low", "medium", "high", "critical"] as const;
export type Band = (typeof BANDS)[number];
/** How an action at a band goes ahead: on its own, on one press for a checked list, or one at a time. */
export type Gate = "auto" | "batch" | "one";

export function band(r: Risk): Band {
  if (r.sensitivity >= 3 || (r.reach >= 3 && r.reversibility >= 3)) return "critical";
  if (r.sensitivity >= 2 || r.reach >= 3 || r.reversibility >= 3 || r.doubt) return "high";
  if (r.reach >= 2 || r.reversibility >= 2 || r.guess) return "medium";
  if (r.reach >= 1) return "low";
  return "minimal";
}

const rank = (b: Band) => BANDS.indexOf(b);
/** The highest band each level runs without asking. */
export const AUTO_CEILING: Record<Level, Band | null> = { suggest: null, fill: "minimal", lineup: "medium" };

export function gate(level: Level, b: Band): Gate {
  const ceiling = AUTO_CEILING[level];
  // Critical is checked first and on its own, so no future ceiling can let it through.
  if (b === "critical" || b === "high") return "one";
  if (ceiling !== null && rank(b) <= rank(ceiling)) return "auto";
  return "batch";
}

/** Sensitivity of a proposal on the heat map's scale. */
export function sensitivityOf(p: Proposal): Axis {
  if (p.sensitivity.level === "sealed") return 3;
  return p.sensitivity.categories.length > 0 ? 2 : 1;
}

/**
 * Putting one proposal on the board. Owner and due are what the card would be approved with; `filled` says whether
 * either came from the desk rather than the notes or a person.
 */
export function approveRisk(p: Proposal, o: { owner: string; due: string; filled: boolean; outside?: boolean }): Risk {
  const complete = !!o.owner.trim() && !!o.due;
  // A field the desk filled is a guess: marked, with its reason. Doubt is stronger: notes another app brought in (a
  // connector or an MCP client) that no person here read, a grounding flag, a blank, or an ambiguous owner or date.
  // A value the notes gave must be stated (a blank the desk filled is a guess, checked above); an ambiguous one is doubt.
  const said = (p.owner.status === "stated" || !p.owner.name) && (p.due.status === "stated" || p.due.status === "relative_resolved" || !p.due.date);
  return { reach: 1, reversibility: 1, sensitivity: sensitivityOf(p), guess: o.filled, doubt: !!o.outside || !complete || !said || p.flags.length > 0 };
}

/** The desk's actions, scored once, so the heat map in the docs and the code read the same table. */
export const ACTIONS = {
  fillField: { reach: 0, reversibility: 1, sensitivity: 1 },
  approveStatedCard: { reach: 1, reversibility: 1, sensitivity: 1 },
  approveFilledCard: { reach: 1, reversibility: 1, sensitivity: 1, guess: true },
  approveDoubtfulCard: { reach: 1, reversibility: 1, sensitivity: 1, doubt: true },
  approveMany: { reach: 2, reversibility: 1, sensitivity: 1 },
  approvePersonCard: { reach: 1, reversibility: 1, sensitivity: 2 },
  approveSealedCard: { reach: 1, reversibility: 1, sensitivity: 3 },
  shareSealed: { reach: 2, reversibility: 2, sensitivity: 3 },
  draftFollowUp: { reach: 0, reversibility: 1, sensitivity: 1 },
  /** Approving a follow-up draft: its words are lined up in the owner's queue for a person to copy or open in mail. Nothing is
   *  sent (sending is sendMessage, high). One message to one owner, about the work; Bring back undoes it. */
  approveFollowUp: { reach: 1, reversibility: 1, sensitivity: 1 },
  /** The same, on a draft a person edited or the AI reworded: their own words or the model's, so it is checked on a list first. */
  approveEditedFollowUp: { reach: 1, reversibility: 1, sensitivity: 1, guess: true },
  /** Drafting a document from a card: a draft in this browser, never approved or sent. The AI fills blanks (a guess, checked
   *  word for word) and spends a model call, so it runs by itself only at Auto. */
  draftDocument: { reach: 0, reversibility: 1, sensitivity: 1, guess: true },
  /** A desk agent step on one shared card: move it to another lane or link what it waits on. Undo puts it back. */
  agentStep: { reach: 1, reversibility: 1, sensitivity: 1 },
  sendMessage: { reach: 3, reversibility: 3, sensitivity: 1 },
  scheduleBrief: { reach: 3, reversibility: 3, sensitivity: 1 },
  connectApp: { reach: 3, reversibility: 2, sensitivity: 1 },
} as const satisfies Record<string, Risk>;
export type Action = keyof typeof ACTIONS;

/** The gate for every band at every level: what the dial's hint and the docs' heat map show. */
export const LEVEL_GATES = Object.fromEntries(
  (["suggest", "fill", "lineup"] as const).map((l) => [l, Object.fromEntries(BANDS.map((b) => [b, gate(l, b)])) as Record<Band, Gate>]),
) as Record<Level, Record<Band, Gate>>;
