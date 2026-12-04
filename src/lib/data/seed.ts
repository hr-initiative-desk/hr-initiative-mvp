// Seeded demo meeting: the open enrollment kickoff (PLAN.md). Used by the local adapter on first visit.
export const SEED_MEETING = {
  title: "Open enrollment kickoff",
  meetingDate: "2026-12-03",
  notes: `Open enrollment kickoff, Dec 3
Attendees: Sam Okafor, Dana Reyes, Priya Shah, Jordan Kim

Dana will finish the benefits FAQ by Dec 12 once Priya sends the payroll deduction table.
Priya will send the deduction table on Monday.
Jordan: four January starts. Laptops need to be ordered by Dec 15.
Marcus is on medical leave until mid January, so his team needs a different onboarding buddy. Jordan will pick one by Friday.
The payroll cutover test is on Dec 18 and needs someone from IT.
Sam will send the enrollment reminder email to all managers by Dec 9.`,
};

export const DEMO_USERS = {
  you: { id: "demo-you", name: "Sam Okafor" },
  colleague: { id: "demo-colleague", name: "Dana Reyes" },
} as const;
