// The one Desk box decides who answers. Plain questions are answered from the board in this browser, instantly and with no model.
// Jobs ("clear the bottlenecks", "draft check-ins") and planning asks go to the agent, which proposes steps for a person's yes.
// Pure, so it is tested exactly. Sealed work never matters here: both paths read only the shareable board.
export type Route = "answer" | "agent";

const JOB = /^(please\s+)?(clear|chase|prep|prepare|plan|draft|write|follow|nudge|remind|move|organi[sz]e|sort|triage|fix|unblock|get|make|line up|help me|can you|could you|go|run|start|set up|tidy|clean)\b/;
const PLAN = /\b(should i|should we|do first|next step|next move|plan|prioriti[sz]e|what now|game plan|on track|catch up|check-?ins?)\b/;

/** `hits` is how many cards the instant answer found; a longer question it cannot answer goes to the agent instead of a shrug. */
export function routeOf(text: string, opts: { hits: number }): Route {
  const q = text.trim().toLowerCase().replace(/[’']/g, "'");
  if (JOB.test(q) || PLAN.test(q)) return "agent";
  if (opts.hits === 0 && q.split(/\s+/).length >= 4) return "agent";
  return "answer";
}
