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
