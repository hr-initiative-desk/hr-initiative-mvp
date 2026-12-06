// R23 "Yours" on Today and "This is me". Kept apart from copy.ts so parallel PRs do not collide on one file.
export const mine = {
  title: "Yours",
  count: (n: number) => (n === 1 ? "1 card" : `${n} cards`),
  note: "Open cards that name you as the owner, soonest first.",
  empty: "No open card names you right now.",
  you: (names: string) => `Cards that say ${names} are yours.`,
  notMe: "Not me",
  notMeLabel: (name: string) => `${name} is not me`,
  askTitle: "Which name on the cards is you?",
  askBody: "Cards name people the way the meeting notes do, so the desk cannot tell which one is you until you say. Pick your name once and your cards show here. It changes nothing anyone can see or open.",
  pick: "Your name on the cards",
  pickNone: "Pick your name",
  claim: "This is me",
  noNames: "No card names anyone yet. Once a card names you, pick your name here.",
  claimed: (name: string) => `Cards that say ${name} now show as yours.`,
  released: (name: string) => `${name} is no longer linked to you.`,
  dueOn: (d: string) => `Due ${d}`,
  noDate: "No date yet",
  sealed: "Sealed",
  // Follow-ups: your own cards are never a nudge to yourself.
  ownSkipped: (n: number) => (n === 1 ? "1 of your own cards is due soon. It is under Yours, not here: the desk never drafts a check-in to you about your own work." : `${n} of your own cards are due soon. They are under Yours, not here: the desk never drafts a check-in to you about your own work.`),
  // Intake: why a teammate's meeting does not show here.
  intakeNote: "Meetings a teammate brings in wait for their yes, in their Intake. Once approved, cards that name you show on Today under Yours.",
  // People: an owner links a profile to a signed-in account.
  linked: "Signed-in account",
  linkedNone: "Not linked",
  formerMember: "Someone no longer on this desk",
  linkedHint: "Ties this name on the cards to one teammate's sign-in, so their cards show as theirs.",
};
