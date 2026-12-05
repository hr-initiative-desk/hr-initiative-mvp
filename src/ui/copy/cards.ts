// Card view copy.
export const cards = {
  view: "Cards",
  label: "Cards, by what needs you first",
  groups: { late: "Past due", gap: "Needs an owner or a date", soon: "Due this week", later: "Later", done: "Done" },
  count: (n: number) => (n === 1 ? "1 card" : `${n} cards`),
  empty: "No cards yet. Approved proposals land here.",
};
