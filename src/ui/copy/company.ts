// Company name copy (Mo, Dec 6): every document prints the company, so owners are asked for it once. No dashes.
export const company = {
  saved: "Company name saved. New documents use it.",
  label: "Company name",
  hint: "Printed on every document this desk drafts: policies, SOPs, agreements and letters.",
  placeholder: "For example, Northwind Outfitters",
  save: "Save",
  tooLong: "Use 120 characters or fewer.",
  ownerOnly: "Only a desk owner can change it.",
  none: "Not set yet. Ask a desk owner to add it.",
  ask: {
    title: "What is your company called?",
    body: "Documents print it on every page: policies, SOPs, agreements and offer letters. You can change it later in Settings.",
    go: "Save and continue",
    failed: "That did not save. Check your connection and try again.",
  },
} as const;
