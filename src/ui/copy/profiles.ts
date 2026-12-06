// People profiles, owner suggestions and the RACI table. Kept apart from copy.ts so parallel PRs do not collide on one file.
export const profiles = {
  team: "The team",
  teamNote: "Who owns what. Titles and areas are what the desk uses to suggest an owner when the notes name no one. Nothing here rates anyone.",
  teamEmpty: "No profiles yet. Load the demo desk, or add the people on your team.",
  memberNote: "A desk owner edits profiles.",
  noProfilesYet: "This desk was loaded before profiles existed, so titles and areas are blank.",
  fillDemo: "Add the demo profiles",
  add: "Add a person",
  edit: (name: string) => `Edit ${name}'s profile`,
  editTitle: "Profile",
  addTitle: "Add a person",
  name: "Name, as it appears in meeting notes",
  title: "Title",
  titlePlaceholder: "For example: Benefits partner",
  areas: "Areas they own",
  areasHint: "Pick the areas this person answers for. When a card in one of them has no owner, the desk suggests this person.",
  lead: "Team lead",
  leadHint: "Mark this person as the lead of their team. When a card is given to the whole team, the desk suggests the lead first. It never guesses who is senior.",
  leadChip: "Lead",
  start: "Start date",
  startHint: "Shown as time with the team, for context. The desk never ranks or assigns by it.",
  save: "Save profile",
  cancel: "Cancel",
  close: "Close",
  saved: "Profile saved.",
  noProfile: "No profile yet",
  noTitle: "No title yet",
  noAreas: "No areas yet",
  owns: "Owns",
  cards: (n: number) => (n === 0 ? "On no open cards" : n === 1 ? "On 1 open card" : `On ${n} open cards`),
  tenure: (y: number, m: number) => {
    const ys = y ? `${y} ${y === 1 ? "yr" : "yrs"}` : "";
    const ms = m ? `${m} ${m === 1 ? "mo" : "mos"}` : "";
    return y || m ? `With the team ${[ys, ms].filter(Boolean).join(" ")}` : "New this month";
  },
  since: (d: string) => `Since ${d}`,
  you: "you",
  badName: "Add a name with at least one letter.",
  // Owner suggestions (src/lib/people/suggest.ts)
  suggested: "Suggested owner",
  because: {
    area: (area: string) => `owns ${area}`,
    area_title: (area: string, word: string) => `owns ${area}, title says ${word}`,
    title: (word: string) => `title says ${word}`,
  },
  use: (name: string) => `Use ${name}`,
  usedNote: "Filled in from the suggestion. It is not assigned until you approve.",
  tie: (names: readonly string[]) => names.length === 2
    ? `Could be ${names[0]} or ${names[1]}. They both own this area, so the desk does not pick.`
    : `Could be ${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}. They all own this area, so the desk does not pick.`,
  // A card the notes gave to a team (R26): the team owns it until a person is picked.
  teamOwner: {
    owns: (team: string) => `${team} owns this until you pick a person.`,
    lead: (team: string, name: string) => `${name}, team lead of ${team}`,
    member: (team: string, name: string) => `${name}, the one person on ${team}`,
    any: (team: string, names: readonly string[]) => names.length === 2
      ? `On ${team}: ${names[0]} or ${names[1]}. No lead is marked, so the desk does not pick.`
      : `On ${team}: ${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}. No lead is marked, so the desk does not pick.`,
    none: (team: string) => `No one on ${team} is on the desk yet. It stays with the team, so someone outside the desk can step in.`,
    rule: "Suggested from the Team lead mark on the People page only. Never from seniority guesses, workload or anything a person did.",
  },
  suggestRule: "Suggested from titles and areas on the People page only. Never from workload, history or anything a person did.",
  // Views of the accountability data
  views: "Views",
  viewWeb: "Web",
  viewTable: "RACI table",
  tableNote: "The same names as the web, as a grid: one row per open card, one column per person. A count of cards, never a rating.",
  tableCard: "Card",
  tableTotal: "Cards",
  notNamed: "Not named",
  tableCaption: "Who is responsible, approves, supports, is consulted or informed on each open card",
  letters: { responsible: "R", approve: "A", support: "S", consult: "C", inform: "I" },
} as const;
