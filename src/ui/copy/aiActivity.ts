// Words for the AI activity panel. Plain, short, no dashes.
export const aiActivity = {
  title: "What the AI did",
  intro: "Every time the desk asked an AI for help, and what people did with the answer. Counts only: no notes or names are kept here. Kept in this browser.",
  empty: "Nothing yet. Read a meeting on Intake, sync one, or ask the desk agent, and it shows up here.",
  kind: { read: "Read meeting notes", sync: "Read a synced meeting", agent: "Planned board moves", followup: "Wrote follow-up drafts", document: "Filled a document from a card" } as Record<string, string>,
  by: { claude: "Claude", openai: "OpenAI", local: "the built-in reader" } as Record<string, string>,
  with: (who: string) => `with ${who}`,
  failed: "Did not finish",
  fellBack: "Fell back to the built-in reader",
  found: (n: number) => (n === 1 ? "1 proposal" : `${n} proposals`),
  sealed: (n: number) => `${n} sealed by the net`,
  flagged: (n: number) => `${n} flagged for a closer look`,
  steps: (n: number) => (n === 1 ? "1 suggested step" : `${n} suggested steps`),
  outcome: (board: number, waiting: number, gone: number) => {
    const parts = [];
    if (board) parts.push(`${board} approved`);
    if (waiting) parts.push(`${waiting} waiting`);
    if (gone) parts.push(`${gone} turned down`);
    return parts.length ? `People since: ${parts.join(", ")}.` : "";
  },
  drafts: (n: number) => (n === 1 ? "1 draft" : `${n} drafts`),
  values: (n: number) => (n === 1 ? "1 value found" : `${n} values found`),
  documentNote: "Values copied word for word from the card. A person fills the blanks and approves the document.",
  followupNote: "Drafts only. A person approves, copies or opens each one and sends it themselves.",
  agentNote: "The agent only suggests. A person presses each step.",
  calls: (n: number) => (n === 1 ? "1 call" : `${n} calls`),
  totals: (sealed: number, fellBack: number) => `So far: ${sealed} sealed by the net, ${fellBack} ${fellBack === 1 ? "fallback" : "fallbacks"}.`,
  seconds: (ms: number) => (ms < 100 ? "under 0.1 s" : `${(ms / 1000).toFixed(1)} s`),
} as const;
