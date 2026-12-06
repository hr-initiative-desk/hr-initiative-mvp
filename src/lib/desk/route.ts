// The one Desk box decides who answers. Plain questions are answered from the board in this browser, instantly and with no model.
// Jobs ("clear the bottlenecks", "draft check-ins") and planning asks go to the agent, which proposes steps for a person's yes.
// Pure, so it is tested exactly. Sealed work never matters here: both paths read only the shareable board.
import type { Intent } from "@/lib/ask/answer";

export type Route = "answer" | "agent";

/** A job starts with an action verb. Polite openers ("can you", "please") are skipped first, so "can you show me" stays a question. */
const OPENER = /^(please|can you|could you|would you|will you|hey|ok|okay)[\s,]+/;
const JOB = /^(clear|chase|prep|prepare|plan|draft|write|nudge|remind|move|organi[sz]e|triage|unblock|tidy|clean up|follow up|line up|help me|schedule|reassign|prioriti[sz]e)\b/;
const PLAN = /\b(should i|should we|do first|next steps?|next move|game plan|prioriti[sz]e|what now)\b/;

/** `intent` and `hits` come from the instant answer. A question it understands is answered instantly; a longer one it cannot
 *  answer at all (a search with no hits) goes to the agent instead of a shrug. */
export function routeOf(text: string, opts: { intent: Intent; hits: number }): Route {
  let q = text.trim().toLowerCase().replace(/[\u2019']/g, "'");
  while (OPENER.test(q)) q = q.replace(OPENER, "");
  if (JOB.test(q) || PLAN.test(q)) return "agent";
  if (opts.intent !== "search") return "answer";
  if (opts.hits === 0 && q.split(/\s+/).length >= 4) return "agent";
  return "answer";
}

/** The documents the studio drafts. Kept here as a plain union so routing stays pure; it matches src/lib/documents/templates.ts. */
export type DeskDoc = "policy" | "sop" | "agreement" | "faq" | "checklist" | "offer_letter" | "policy_ack" | "policy_update" | "announcement" | "work_brief" | "status_report";
const DOCS: [DeskDoc, RegExp][] = [
  ["sop", /\bsops?\b|\bstandard operating procedures?\b/],
  ["offer_letter", /\boffer(?: letter)?s?\b/],
  ["agreement", /\b(confidentiality )?agreements?\b|\bndas?\b/],
  ["faq", /\bfaqs?\b/],
  ["checklist", /\bchecklists?\b/],
  ["policy_update", /\b(policy|section) (update|change) memos?\b|\bupdate memos?\b|\bmemos?\b/],
  ["announcement", /\bannouncements?\b/],
  ["work_brief", /\b(one page|project|work) briefs?\b/],
  ["policy_ack", /\b(policy )?acknowledg(e?ment|e)s?\b|\bpolicy ack\b|\bsign-?off on (the )?policy\b/],
  ["status_report", /\b(status|weekly|progress) (report|update)s?\b/],
  ["policy", /\b(draft|write|make|create|prepare|prep|start|generate|need|build|produce) (?:a |an |the |our )?(?:[\w-]+ ){0,3}polic(y|ies)\b/],
];
const MAKE = /\b(draft|write|make|create|prepare|prep|start|generate|need|build|produce)\b/;

/** A request to draft one of the studio's documents, and the words left over for finding the card it is about. Null otherwise. */
export function docOf(text: string): { type: DeskDoc; rest: string } | null {
  const q = text.trim().toLowerCase();
  if (!MAKE.test(q)) return null;
  for (const [type, re] of DOCS) if (re.test(q)) {
    const rest = q.replace(re, " ").replace(MAKE, " ").replace(/\b(an?|the|for|about|on|me|please|letter|policy)\b/g, " ").replace(/\s+/g, " ").trim();
    return { type, rest };
  }
  return null;
}
