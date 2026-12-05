// Words for moving cards between board columns by drag and drop, or from the keyboard. Plain, short, no dashes.
export const drag = {
  handle: (title: string) => `Drag handle for ${title}. Press Space to pick it up, then the arrow keys to choose a column`,
  handleShort: "Drag to move",
  dropHere: "Drop here",
  sameLane: "Already here",
  picked: (title: string, lane: string) => `Picked up ${title}, in ${lane}. Left and right arrows choose a column, Space drops it, Escape cancels.`,
  over: (lane: string) => `Over ${lane}. Space drops it here.`,
  dropped: (title: string, lane: string) => `${title} moved to ${lane}.`,
  stayed: (title: string) => `${title} stays where it was.`,
  cancelled: "Move cancelled. The card stays where it was.",
  sealedNote: "Sealed cards move with their arrows only, so they never leave the sealed lane.",
};
