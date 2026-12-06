// Sprig at work: what she says and shows while she does one of today's stops. Titles of cards appear on screen only
// (the person's own proposals, never sealed ones); nothing she speaks carries a card's words. No dashes in this file.
import type { StopKey, Wait } from "@/lib/sprig/stops";

const cards = (n: number) => `${n} ${n === 1 ? "card" : "cards"}`;

// Each spoken line has a few wordings; Sprig takes the next one each time, so a run of stops never repeats itself.
const spoken = {
  start: [
    "On it. I'll do the routine ones and leave the rest for you.",
    "Okay, I'll take the easy ones. Anything tricky stays with you.",
    "Let me handle the routine ones. I'll hand you the rest.",
    "Here we go. Routine ones first, the rest are yours.",
  ],
  nothing: ["Nothing to do here. It's all clear.", "All clear here, nothing waiting.", "This one's empty. Moving on."],
  done: [
    "Done. Here is what I did.",
    "All set. The list shows what I did.",
    "Finished. Take a look at what changed.",
    "That's it for this one. Everything I did is listed here.",
  ],
  gapsStart: ["Setting the dates from your project goals.", "Filling in dates from your project goals.", "Let me give these cards dates from their goals."],
  looked: ["I looked it over. This part is yours.", "I checked it. This one needs you.", "Had a look. The next move here is yours."],
  ready: ["I have it ready. One tap and I'll do it.", "All lined up. Just say the word.", "Ready when you are. One tap and it's done."],
} as const;

export const sprigDo = {
  spoken: Object.values(spoken).flat() as string[],
  say: spoken,
  label: "Sprig at work",
  title: { waiting: "Answering the proposals", gaps: "Filling in the dates", followups: "Looking over the follow ups", brief: "Looking at the Monday brief" } satisfies Record<StopKey, string>,
  // The stop's button, by AI help level.
  button: { lineup: "Sprig, do it", fill: "Get it ready", suggest: "Show me" },
  all: "Do all of today's stops",
  allHint: "Sprig works through each stop while you watch.",
  stop: "Stop",
  stopped: "Stopped. Nothing else was changed.",
  close: "Close",
  undo: "Undo",
  notNow: "Not now",
  working: { waiting: "Going through the proposals", gaps: "Reading the cards" },
  routine: (n: number, of: number) => `${n} of ${of} ${of === 1 ? "proposal is" : "proposals are"} routine. I'll approve ${n === 1 ? "it" : "them"} one at a time. Stop me anytime.`,
  approving: (k: number, n: number) => `Approving ${k} of ${n}`,
  approved: (title: string) => `Approved: ${title}`,
  doneApproved: (n: number) => `Done. I approved ${n === 1 ? "1 proposal" : `${n} proposals`}.`,
  noRoutine: "None of these are routine enough for me to approve. They are yours.",
  noUndoYet: "A yes can't be taken back yet, so I go one card at a time. Each card's history shows what happened.",
  left: (n: number, w: Wait) => ({
    sealed: `${n} sealed. I never open those. They stay with you.`,
    person: `${n} about one person. Those get your own look.`,
    flagged: `${n} flagged by the safety check. Your call.`,
    unclear: `${n} where the notes were unclear. Your call.`,
    blank: `${n} with a blank owner or date. Pick them in the list.`,
    outside: `${n} that another app brought in. You read those first.`,
    level: `${n} that this AI help level leaves to you.`,
  }[w]),
  confirm: {
    lead: (ready: number, all: number) => `I read ${all === 1 ? "the proposal" : `${all} proposals`}. ${ready} ${ready === 1 ? "is" : "are"} routine and ready.`,
    ask: (n: number) => `Approve ${n} now?`,
    yes: (n: number) => `Approve ${n}`,
    none: "None are routine enough for me to approve. They are yours.",
    dates: (n: number) => `I found dates for ${cards(n)} from your project goals. Set them now?`,
    datesYes: (n: number) => `Set ${n === 1 ? "1 date" : `${n} dates`}`,
  },
  walk: { waiting: "At Suggest I walk you to it and you press. Switch to Auto and I'll do it for you.", gaps: "At Suggest I show you the cards and you fill them in." },
  gaps: {
    did: (n: number) => `Done. I set dates on ${cards(n)} from your project goals.`,
    undoHint: "Undo puts every date I set back.",
    noDates: "No dates to fill from a project goal.",
    noOwner: (n: number) => `${cards(n)} still ${n === 1 ? "needs" : "need"} an owner. Choosing a person is your call.`,
    late: (n: number) => `${cards(n)} ${n === 1 ? "is" : "are"} past due. Open ${n === 1 ? "it" : "them"} to reset the date.`,
    clear: "Every card has an owner and a date.",
  },
  show: {
    followups: "The follow up drafts are in the panel I'm pointing at. I never send a message to a person for you, so they wait for your send.",
    brief: "The Monday brief is on the right. Sending it to people is yours.",
  } satisfies Record<"followups" | "brief", string>,
  yoursChip: "Waits for you",
  doneChip: "Done",
  workingChip: "Sprig is on it",
  // The auto start: a nudge when Today opens with routine work waiting.
  dayTitle: "Sprig is starting your day",
  holding: (s: number) => `Starting in ${s}s`,
  doNow: "Do it now",
  day: (n: number) => `${n === 1 ? "One stop has" : `${n} stops have`} routine work waiting. I'll do ${n === 1 ? "it" : "them"} now. Stop me if you want to look first.`,
};
