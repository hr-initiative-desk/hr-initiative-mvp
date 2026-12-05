// Follow-up agent and overnight desk copy. Plain, short, no dashes. Kept apart from copy.ts so parallel PRs do not collide.
import type { Channel, Change, Tone } from "@/lib/followups/rules";

const plural = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);

export const followups = {
  title: "Follow-ups",
  meta: (n: number) => (n ? `${n} for your yes` : "All clear"),
  intro: "Kind nudges for work that is late or due soon. Each draft is about the work, quotes the notes it came from, and goes only to the card's owner. Nothing is sent: you approve it, then copy it or open it in your own mail. If you edit out the quote, approving puts it back.",
  empty: "Nothing is late or due in the next 3 days. No nudges needed.",
  loading: "Checking the board for dates",
  held: (n: number) => `${plural(n, "card was", "cards were")} left out because the notes touch private matters. Follow up on those yourself.`,

  overnight: {
    title: "Overnight desk",
    on: "On",
    off: "Off",
    turnOn: "Turn on",
    turnOff: "Turn off",
    explain: "Once a day, on your first visit, the desk checks the board, lines up follow-up drafts and lists what changed. It uses the built-in writer, so it spends no AI credits and sends nothing.",
    preparedAt: (t: string) => `Prepared today at ${t}.`,
    offNote: "Off. Drafts still appear here when you open the desk; nothing is prepared ahead.",
    first: "First pass today. From tomorrow it lists what changed since your last visit.",
    none: "No changes on the board since your last visit.",
    changesTitle: "What changed since your last visit",
    what: { late: "Date passed", came_due: "Now due soon", done: "Moved to done", new: "New on the board" } as Record<Change["what"], string>,
    runNow: "Run it now",
  },

  toneLabel: "Tone",
  tones: { warm: "Warm", brief: "Brief", formal: "Formal" } as Record<Tone, string>,
  channelLabel: "Send as",
  channels: { email: "Email", chat: "Chat" } as Record<Channel, string>,
  write: "Rewrite with AI",
  writing: "Writing",
  writeHint: "Asks the AI to word every draft. The same rules check each one; any that break a rule keep the built-in wording.",
  // No vendor names on the desk: Settings, AI and privacy says which vendor wrote it.
  by: { claude: "AI-drafted wording", openai: "AI-drafted wording", local: "Built-in writer, no AI" } as Record<string, string>,
  fellBack: (n: number) => `${plural(n, "draft", "drafts")} kept the built-in wording because the AI's version broke a rule.`,
  failed: "The AI could not write the drafts, so the built-in wording stays.",

  overdue: (d: number) => (d === 1 ? "1 day late" : `${d} days late`),
  dueToday: "Due today",
  dueIn: (d: number) => (d === 1 ? "Due tomorrow" : `Due in ${d} days`),
  to: (n: string) => `To ${n}`,
  source: "From the notes",
  draftLabel: (n: string) => `Draft to ${n}`,
  subjectLabel: "Subject",
  approve: "Approve",
  approveFor: (t: string) => `Approve the follow-up on ${t}`,
  skip: "Skip",
  skipFor: (t: string) => `Skip the follow-up on ${t}`,
  approved: "Approved, ready to send",
  copy: "Copy",
  copyFor: (n: string) => `Copy the draft to ${n}`,
  copied: "Copied",
  mail: "Open in mail",
  mailFor: (n: string) => `Open in mail, the draft to ${n}`,
  mailNote: "Opens your own mail app with the draft filled in. You add the address and press send.",
  markSent: "Mark as sent",
  sent: "Sent by you",
  skipped: "Skipped for now",
  undo: "Bring back",
  openCard: (t: string) => `Open the card ${t}`,
  showAll: (n: number) => `Show all ${n}`,
  showFewer: "Show fewer",

  drawer: {
    title: "Follow up",
    note: "A kind nudge about this card, quoting its notes. You copy it or open it in your mail and send it yourself.",
    notEligible: "No nudge for this card: it needs an owner and a date, and its notes must not touch private matters.",
  },

  agentSubject: (title: string | null) => (title ? `Checking in: ${title.replace(/[.\s]+$/, "")}` : "Checking in"),

  palette: {
    run: "Draft follow-ups for late work",
    hint: "Lines up kind nudges for your yes. Nothing sends",
  },
} as const;
