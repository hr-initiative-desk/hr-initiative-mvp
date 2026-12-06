// Sprig on watch: the buddy at the top of every page while Sprig daily is on, the page read she gives on a click, and
// the nudges she brings up by itself. Counts and kinds only, never a card's words or a person's name, so every line is
// safe to show and to speak. Kept apart from guide.ts so parallel PRs do not collide on one file.
import type { Verdict } from "@/lib/sprig/autonomy";
import type { SprigAct } from "@/lib/sprig/read";
import type { NudgeKind } from "@/lib/sprig/triggers";

const cards = (n: number) => `${n} ${n === 1 ? "card" : "cards"}`;

export const sprig = {
  name: "Sprig",
  buddy: "Ask Sprig what's next",
  buddyHint: "Sprig reads this page and tells you what she can do, and what is yours.",
  watching: "Watching",
  greetOn: "Ask Sprig",
  badge: (n: number) => `${n} ${n === 1 ? "thing" : "things"} Sprig noticed`,
  readTitle: "Sprig read this page",
  readBody: "Here is what I can do for you, and what needs you.",
  readSay: (n: number) => n === 0 ? "All clear here. Nothing needs you on this page." : `I see ${n === 1 ? "one thing" : `${n} things`} worth doing here.`,
  canDo: "I can do",
  yours: "Yours to do",
  nothing: "All clear. Nothing needs you on this page.",
  dayList: "Your day list",
  level: (name: string) => `AI help is at ${name}.`,
  verdict: {
    do: "Does it alone",
    hold: "Does it alone, with a Stop",
    ask: "Asks you first",
    no: "Yours only",
  } satisfies Record<Verdict, string>,
  verdictHint: {
    do: "At this AI help level Sprig does this by itself. Undo is always there.",
    hold: "At this AI help level Sprig starts this by itself after a short countdown you can stop.",
    ask: "At this AI help level Sprig waits for your tap.",
    no: "Sprig never does this one.",
  } satisfies Record<Verdict, string>,
  rule: "Sprig never approves a card on its own here, never opens private cards and never judges a person. At Auto, Intake lands complete, safe cards after a hold you can stop.",
  // One line per suggestion. Counts only.
  line: {
    readNotes: "You have notes in the box. I can read them into proposed to-dos.",
    approve: (n: number, auto = false) => auto
      ? `${n} ${n === 1 ? "proposal is" : "proposals are"} on Intake. At Auto the complete, safe ones land after a hold you can stop; the rest wait for your yes. I can walk you there.`
      : `${n} ${n === 1 ? "proposal waits" : "proposals wait"} for your yes. I can walk you to it.`,
    walkDay: (n: number) => `${n === 1 ? "1 thing matters" : `${n} things matter`} most today. I can walk you through them.`,
    late: (n: number) => `${cards(n)} ${n === 1 ? "is" : "are"} past due. I can pull ${n === 1 ? "it" : "them"} up.`,
    fillDates: (n: number) => `${cards(n)} ${n === 1 ? "has" : "have"} no date, and the project goal gives one. I can set ${n === 1 ? "it" : "them"}, with Undo.`,
    stale: (n: number) => `${cards(n)} in progress ${n === 1 ? "has" : "have"} not moved in a week. Check in on ${n === 1 ? "it" : "them"}.`,
    noOwner: (n: number) => `${cards(n)} ${n === 1 ? "has" : "have"} no owner. Picking a person is your call.`,
    sample: "Your desk is empty. I can fill in a sample meeting to try.",
  },
  button: {
    walkDay: "Walk me", goIntake: "Take me there", goWork: "Take me there", showLate: "Show me", showNoOwner: "Show me",
    showStale: "Show me", fillDates: "Set the dates", readNotes: "Read them", approveWalk: "Walk me there", sample: "Fill a sample",
  } satisfies Record<SprigAct, string>,
  // Nudges: Sprig steps in by itself. Short, friendly, counts only.
  nudge: {
    arrivals: (n: number) => `${n} new ${n === 1 ? "proposal just came" : "proposals just came"} in. Want to look?`,
    late: (n: number) => `Heads up: ${cards(n)} just went past due.`,
    dates: (n: number) => `${cards(n)} could use a date from the project goal.`,
    stale: (n: number) => `${cards(n)} in progress ${n === 1 ? "has" : "have"} sat still for a week.`,
    stuck: () => "Those notes are still waiting. Want me to read them?",
    idle: () => "Stuck? Here is what I would do next.",
    back: () => "Welcome back! A few things moved while you were away.",
  } satisfies Record<NudgeKind, (n: number) => string>,
  notNow: "Not now",
  notNowHint: "Sprig stays quiet about this for the rest of today.",
  holding: (s: number) => `Starting in ${s}s`,
  stop: "Stop",
  doNow: "Do it now",
  did: {
    fillDates: (n: number) => `I set dates on ${cards(n)}. Undo is at the bottom of the screen.`,
    readNotes: "I read your notes. The proposed to-dos are on Intake, waiting for your yes.",
    readNotesAuto: "I read your notes. At Auto the complete, safe to-dos land on the board after a hold you can stop; the rest wait on Intake for your yes.",
    readFailed: "I could not read the notes this time. Try Read on the Intake page.",
    stopped: "Okay, I stopped. Nothing changed.",
  },
  close: "Close",
} as const;
