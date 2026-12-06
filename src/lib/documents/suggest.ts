// Which documents fit one card, best first. Pure and plain: words on the card, no AI, so the same card always gets the same list.
// Only real documents are ever offered: things people read, follow or sign (a policy, an SOP, an agreement, an FAQ, a checklist,
// an offer letter, a policy acknowledgment). A card whose work is a message ("Send the reminder", "Book the training") gets none,
// and the drawer says so, because a document there only adds noise (Mo, Dec 6).
import type { CardIn } from "./fill";
import { OFFERED, type OfferedDoc } from "./templates";

// [type, words that fit it in a title that is document work, the document's own name].
const FITS: [OfferedDoc, RegExp, RegExp][] = [
  ["offer_letter", /\b(offer letters?|job offers?|[Oo]ffers? (to|for) [A-Z][a-z]+)/, /\b(offer letters?|[Oo]ffers? (to|for) [A-Z][a-z]+)/],
  ["policy_ack", /\b(acknowledg\w*|sign[ -]?offs?|attest\w*)\b/i, /\backnowledg(e?ment)s?\b/i],
  ["policy", /\b(polic(y|ies)|handbook|sections?|guidelines?|code of conduct)\b/i, /\bpolic(y|ies)\b/i],
  ["sop", /\b(sops?|standard operating procedures?|procedures?|playbooks?|runbooks?|how ?to guides?)\b/i, /\b(sops?|standard operating procedures?)\b/i],
  ["agreement", /\b(agreements?|ndas?|non[- ]disclosure|confidentiality)\b/i, /\b(agreements?|ndas?)\b/i],
  ["faq", /\b(faqs?|questions and answers|q ?& ?a)\b/i, /\bfaqs?\b/i],
  ["checklist", /\b(checklists?|onboarding|offboarding|first (day|week)|orientation|pre[- ]?boarding|new starts?|new hires?)\b/i, /\bchecklists?\b/i],
];

/** Document work: writing, updating or finishing something people read. A bare word ("onboarding", "section") fits only here. */
const DOC_WORK = /^(write|draft|update|refresh|revise|rewrite|finish|create|prepare|document|map|build|redo|edit|complete|collect|get|put together|turn)\b/i;
/** In a message title a document counts only as the thing being sent ("Send the onboarding checklist"), not a topic of the message. */
const SENT_DOC = /^(?:follow up|set up|\S+) (?:the |a |an |our |this )?(?:(?!(?:about|on|regarding|for|to|of|re|with|that)\b)[\w'-]+ ){0,3}(checklists?|sops?|ndas?|agreements?|faqs?|polic(?:y|ies)|acknowledg(?:e?ment)s? forms?|offer letters?)\b/i;

/** Work that is a message, a booking or a call: a document is offered only when the title names one outright. */
const MESSAGE = /^(send|email|e-mail|remind|announce|tell|ask|ping|text|message|call|follow up|share|post|book|schedule|invite|confirm|chase|nudge|find|pick|order|set up|make sure|log|route)\b/i;

/** The documents that fit this card, best first, at most three. Empty when the work needs a message, not a document. */
export function suggestDocs(card: Pick<CardIn, "title" | "detail" | "sourceQuote" | "project">): OfferedDoc[] {
  const title = (card.title ?? "").trim();
  const rest = [card.detail ?? "", card.sourceQuote ?? ""].join(" \n ");
  const message = MESSAGE.test(title);
  const sent = message ? title.match(SENT_DOC)?.[0] ?? "" : "";
  const work = DOC_WORK.test(title);
  const scored = FITS.map(([t, re, named], i) => {
    // A title that names the document leads (a message only when the document is what it sends); a bare fitting word counts only
    // in document work; the notes count only when they name a document and the work is not a message.
    const s = (message ? named.test(sent) : named.test(title)) ? 3 : work && re.test(title) ? 2 : !message && named.test(rest) ? 1 : 0;
    return { t, s, i };
  });
  // An offer to a named person is an offer letter even in a message title ("Send the offer to Nina Alvarez").
  if (message && FITS[0][2].test(title)) scored[0].s = 3;
  return scored.filter((x) => x.s > 0).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.t).slice(0, 3);
}

/** Every document a person may still pick by hand when the words miss ("Pick a document anyway"). */
export const otherDocs = (fit: readonly OfferedDoc[]) => OFFERED.filter((t) => !fit.includes(t));
