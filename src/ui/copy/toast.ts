// Undo toast copy. Kept apart from copy.ts so parallel PRs do not collide on one file.
export const toast = {
  moved: (lane: string) => `Moved to ${lane}.`,
  sealed: "Sealed. Only you and the people you invite can see it now.",
  unsealed: "Back on the open board.",
  undo: "Undo",
  undoLabel: (what: string) => `Undo: ${what}`,
  undone: "Undone. The history keeps both steps.",
  dismiss: "Dismiss",
  reopened: "Back in Needs your yes.",
  reopenedMany: (n: number) => `${n} proposal${n === 1 ? "" : "s"} back in Needs your yes.`,
};
