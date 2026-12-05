// Words for the one-at-a-time proposal stack on a phone.
export const stack = {
  label: "Proposals, one at a time",
  position: (i: number, n: number) => `Proposal ${i} of ${n}`,
  prev: "Previous proposal",
  next: "Next proposal",
} as const;
