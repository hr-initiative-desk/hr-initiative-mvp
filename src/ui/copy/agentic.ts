// The agentic dial and AI-filled fields on proposals. Kept apart from copy.ts so parallel PRs do not collide on one file.
import type { DueWhy, Level, OwnerWhy } from "@/lib/agentic/level";

export const agentic = {
  label: "AI help",
  risk: "AI can make mistakes",
  riskLong: "Auto acts without asking. AI can make mistakes. Be sure you understand the risk in this setting.",
  riskGuide: "Read how Auto works.",
  groupLabel: "How much the desk fills in before you look",
  levels: {
    suggest: { name: "Suggest", hint: "The desk suggests an owner. You press Use, then approve every card." },
    fill: { name: "Fill in", hint: "The desk fills blank owners and dates, marked AI filled with its reason. Change or undo any of them, then approve." },
    lineup: { name: "Auto", hint: "Complete, safe cards go to the board by themselves after a short hold you can stop, including owners and dates the desk filled. Sealed cards, cards about one person, flagged cards and notes from other apps always wait for you." },
  } satisfies Record<Level, { name: string; hint: string }>,
  rule: "What waits for you depends on risk, not a blanket rule. Sealed cards, cards about one person and anything that leaves the desk always wait for a person. Routine work lands only after a hold you can stop.",
  filled: "AI filled",
  owner: "Owner",
  due: "Due",
  noOwner: "No owner",
  undo: "Undo",
  undoOwner: (name: string) => `Undo: remove ${name} as owner`,
  undoDue: "Undo: remove the filled date",
  changeOwner: "Change the owner",
  changeDue: "Change the due date",
  ownerWhy: (w: OwnerWhy, area: string) => w.kind === "area" ? `owns ${area} on the People page` : w.kind === "area_title" ? `owns ${area}, and their title says ${w.word}` : `their title says ${w.word}`,
  dueWhy: (w: DueWhy, days: number) => w.kind === "goal" ? `the desk default lands after ${w.project}'s goal date, so the goal date`
    : w.kind === "none" ? `no date was said, so ${days} working days out, the desk default`
    : w.kind === "asap" ? `notes said "${w.raw}", so ${days} working days out`
    : w.kind === "soon" ? `notes said "${w.raw}", so ${days} working days out`
    : `notes said "${w.raw}", which has no exact date, so ${days} working days out`,
  kept: "Not assigned until you approve.",
  changed: (was: string) => `changed by you (the desk filled ${was})`,
  allIncludes: (n: number) => (n === 1 ? "Includes 1 AI-filled owner or date. Check it on its card first." : `Includes ${n} AI-filled owners and dates. Check them on their cards first.`),
  ready: "Ready",
  readyHint: "Owner and date set, nothing flagged, not sealed. Waiting for your yes.",
  approveReady: (n: number) => (n === 1 ? "Approve the 1 ready card" : `Approve the ${n} ready cards`),
  readyNote: (n: number) => `${n} ${n === 1 ? "card is" : "cards are"} complete and safe. One press approves ${n === 1 ? "it" : "them"} with the filled owners and dates shown.`,
  demoHeld: "Demo proposals wait for you at every level, so you can try each one. Auto acts on notes you read in.",
  autoAdded: (n: number) => (n === 1 ? "Auto put 1 card on the board." : `Auto put ${n} cards on the board.`),
  holding: (n: number, secs: number) => (n === 1 ? `Auto adds 1 card to the board in ${secs} seconds, with the owner and date shown on it.` : `Auto adds ${n} cards to the board in ${secs} seconds, with the owners and dates shown on them.`),
  stop: "Stop, I will check them",
} as const;
