// Which documents fit one card, best first. Pure and plain: words on the card, no AI, so the same card always gets the same list.
// Only real documents are ever offered: things people read, follow or sign (a policy, an SOP, an agreement, an FAQ, a checklist,
// an offer letter, a policy acknowledgment). A card whose work is a message ("Send the reminder", "Book the training") gets none,
// and the drawer says so, because a document there only adds noise (Mo, Dec 6).
import type { CardIn } from "./fill";
import { OFFERED, type OfferedDoc } from "./templates";

// [type, words in the title that fit it, words anywhere that name it outright].
const FITS: [OfferedDoc, RegExp, RegExp][] = [
  ["offer_letter", /\b(offers?|offer letters?)\b/i, /\boffer letters?\b/i],
  ["policy_ack", /\b(acknowledg\w*|sign[ -]?offs?|attest\w*)\b/i, /\backnowledg(e?ment)s?\b/i],
  ["policy", /\b(polic(y|ies)|handbook sections?|sections?|guidelines?|code of conduct|rules)\b/i, /\bpolic(y|ies)\b/i],
  ["sop", /\b(sops?|standard operating procedures?|procedures?|process(es)?|playbooks?|runbooks?|how ?tos?)\b/i, /\b(sops?|standard operating procedures?)\b/i],
  ["agreement", /\b(agreements?|ndas?|non[- ]disclosure|confidentiality|contracts?|terms of (service|engagement))\b/i, /\b(agreements?|ndas?)\b/i],
  ["faq", /\b(faqs?|questions and answers|q ?& ?a)\b/i, /\bfaqs?\b/i],
  ["checklist", /\b(checklists?|onboarding|offboarding|first (day|week)|orientation|pre[- ]?boarding|new starts?|new hires?)\b/i, /\bchecklists?\b/i],
];

/** Work that is a message, a booking or a call: a document is offered only when the title names one outright. */
const MESSAGE = /^(send|email|e-mail|remind|announce|tell|ask|ping|text|message|call|follow up|share|post|book|schedule|invite|confirm|chase|nudge|find|pick|order|set up|make sure|log|route)\b/i;

/** The documents that fit this card, best first, at most three. Empty when the work needs a message, not a document. */
export function suggestDocs(card: Pick<CardIn, "title" | "detail" | "sourceQuote" | "project">): OfferedDoc[] {
  const title = (card.title ?? "").trim();
  const rest = [card.detail ?? "", card.sourceQuote ?? ""].join(" \n ");
  const message = MESSAGE.test(title);
  const scored = FITS.map(([t, re, named], i) => {
    // A title that names the document leads; a title that fits comes next (not for a message); notes count only when they name one.
    const s = named.test(title) ? 3 : !message && re.test(title) ? 2 : !message && named.test(rest) ? 1 : 0;
    return { t, s, i };
  });
  // An offer letter is named by its own words even in a message title ("Send the offer to Nina").
  if (message && /\boffers?\b/i.test(title)) scored[0].s = Math.max(scored[0].s, 3);
  return scored.filter((x) => x.s > 0).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.t).slice(0, 3);
}

/** Every document a person may still pick by hand when the words miss ("Pick a document anyway"). */
export const otherDocs = (fit: readonly OfferedDoc[]) => OFFERED.filter((t) => !fit.includes(t));
