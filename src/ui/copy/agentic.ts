// The agentic dial and AI-filled fields on proposals. Kept apart from copy.ts so parallel PRs do not collide on one file.
import type { DueWhy, Level, OwnerWhy } from "@/lib/agentic/level";

export const agentic = {
  label: "AI help",
  groupLabel: "How much the desk fills in before you look",
  levels: {
    suggest: { name: "Suggest", hint: "The desk suggests an owner. You press Use, then approve." },
    fill: { name: "Fill in", hint: "The desk fills blank owners and dates, marked AI filled with its reason. Change or undo any of them, then approve." },
    lineup: { name: "Line up", hint: "Fill in, plus complete safe cards wait first, marked Ready, with one button to approve that checked list." },
  } satisfies Record<Level, { name: string; hint: string }>,
  rule: "A person approves every card. Sealed cards and cards about one person are never filled. Approved cards never change.",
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
  readyHint: "Owner and date set, nothing flagged, not sealed. Still waits for your yes.",
  approveReady: (n: number) => (n === 1 ? "Approve the 1 ready card" : `Approve the ${n} ready cards`),
  readyNote: (n: number) => `${n} ${n === 1 ? "card is" : "cards are"} complete and safe. One press approves ${n === 1 ? "it" : "them"} with the filled owners and dates shown.`,
} as const;
