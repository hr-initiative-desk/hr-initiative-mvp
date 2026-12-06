// Which documents fit one card, best first. Pure and plain: words on the card, no AI, so the same card always gets the same list.
// "Update the travel and expense section" gets a policy update memo, not an offer letter. Every card gets the one page brief, so
// there is always something that fits. The full list stays one click away for the rare card these words miss.
import type { CardIn } from "./fill";
import { CARD_TYPES, type CardDocType } from "./templates";

// [type, the words that fit it, the words that ask for it by name]. A title that asks for one by name leads.
const FITS: [CardDocType, RegExp, RegExp][] = [
  ["offer_letter", /\b(offers?|offer letters?|candidates?|new hires?|start dates?)\b/i, /\boffer/i],
  ["policy_update", /\b(polic(y|ies)|handbook|sections?|guidelines?|procedures?|expenses?|travel|code of conduct|rules)\b/i, /\b(update|revise|refresh|rewrite|change)\b/i],
  ["policy_ack", /\b(acknowledg\w*|sign[ -]?offs?|polic(y|ies)|handbook|code of conduct)\b/i, /\b(acknowledg\w*|sign[ -]?offs?)\b/i],
  ["announcement", /\b(announc\w*|remind\w*|enrol\w*|newsletter|all[ -]hands|launch\w*|roll ?out|communicat\w*|share with|send (the |an? )?\w+ to (all|every))\b/i, /\b(announc\w*|remind\w*|newsletter)\b/i],
];

/** Up to three document types for this card, best first; the brief is always offered. */
export function suggestDocs(card: Pick<CardIn, "title" | "detail" | "sourceQuote" | "project">): CardDocType[] {
  // The title says what the work is, so it decides first; the notes only add.
  const title = card.title ?? "";
  const rest = [card.detail ?? "", card.sourceQuote ?? "", card.project ?? ""].join(" \n ");
  const hit = (re: RegExp, named: RegExp) => (re.test(title) ? (named.test(title) ? 3 : 2) : re.test(rest) ? 1 : 0);
  const scored = FITS.map(([t, re, named], i) => ({ t, s: hit(re, named), i })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.t);
  // An acknowledgment only goes out after the update it acknowledges, so the memo leads when both fit.
  const out = [...new Set(scored)].slice(0, 2);
  out.push("work_brief");
  return out;
}

/** The rest of the card types, for "Other documents". */
export const otherDocs = (fit: CardDocType[]) => CARD_TYPES.filter((t) => !fit.includes(t));
