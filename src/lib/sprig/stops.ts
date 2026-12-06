// What Sprig does when a person presses one of today's stops (the top card on Today). Pure, no React.
// Mo, Dec 6: "Sprig pops up and does it for you." So a stop is not a link to a panel: at Auto Sprig works through it while
// the person watches. How far she goes follows the AI help level and the approval heat map (src/lib/agentic/risk.ts):
//   Auto     does the routine part end to end, one card at a time with a Stop. High and critical stay with the person.
//   Fill in  gets everything ready and asks for one confirm.
//   Suggest  walks the person to it; they press.
// A stop counts as done only when the work is done, never because it was pressed.
import type { Level } from "@/lib/agentic/level";
import type { Proposal } from "@/lib/extraction/postpass";
import { approveRisk, band, gate } from "@/lib/agentic/risk";

export type StopKey = "waiting" | "gaps" | "followups" | "brief";
/** doing it herself, getting it ready for one confirm, or walking the person to it. */
export type StopMode = "do" | "confirm" | "walk";
export const stopMode = (level: Level): StopMode => (level === "lineup" ? "do" : level === "fill" ? "confirm" : "walk");

/** Why a proposal is not Sprig's to approve. Only fixed words reach the screen, never a card's own text. */
export type Wait = "sealed" | "person" | "flagged" | "blank" | "unclear" | "outside" | "level";
export type Judged = { go: true } | { go: false; why: Wait };

/**
 * Whether one proposal is routine enough for Sprig to approve. Owner and due are what the card would be approved with
 * (the AI's fills included); `filled` says the desk filled one of them; `outside` means another app brought the notes in.
 * `at` is the level the person's press stands for: a confirm at Fill in vouches for the same list Auto would run.
 */
export function judgeProposal(at: Level, p: Proposal, o: { owner: string; due: string; filled: boolean; outside: boolean }): Judged {
  if (p.sensitivity.level === "sealed") return { go: false, why: "sealed" };
  if (p.sensitivity.categories.length > 0) return { go: false, why: "person" };
  if (p.flags.length > 0) return { go: false, why: "flagged" };
  if (!o.owner.trim() || !o.due) return { go: false, why: "blank" };
  if (o.outside) return { go: false, why: "outside" };
  const b = band(approveRisk(p, o));
  if (gate(at, b) === "auto") return { go: true };
  return { go: false, why: b === "high" || b === "critical" ? "unclear" : "level" };
}

/** Counts of why proposals were left for the person, in a steady order. */
export function waitCounts(list: Wait[]): { why: Wait; n: number }[] {
  const order: Wait[] = ["sealed", "person", "flagged", "unclear", "blank", "outside", "level"];
  return order.map((why) => ({ why, n: list.filter((w) => w === why).length })).filter((x) => x.n > 0);
}

/** Cards that still need a person after the dates are filled: no owner, or a date already past. */
export function gapsLeft(cards: { ownerName: string | null; dueDate: string | null; status: string; sealed: boolean }[], today: string) {
  const open = cards.filter((i) => !i.sealed && i.status !== "done");
  return { noOwner: open.filter((i) => !i.ownerName?.trim()).length, late: open.filter((i) => i.dueDate !== null && i.dueDate < today).length };
}
