// Roadmap page copy (/roadmap), after Talent Brand Studio's. Read only by that page (D483 pattern). Honest by rule: an item is
// "live" only when it is on main (check docs/CHANGELOG.md and the code); "building" means part of it ships and part waits.
// No dashes, no vendor names. A shipped item moves to live in the PR that ships it.
export type Station = "bring" | "read" | "decide" | "work" | "follow" | "learn";
export type Status = "live" | "building" | "next" | "later";
export type RoadItem = { title: string; body: string; station: Station; status: Status };

export const roadmap = {
  title: "Roadmap",
  subtitle: "One meeting's path through the desk, and where the build stands at each step. Pick a step to see only its work.",
  routeLabel: "Steps a meeting takes through the desk",
  all: "Every step",
  showing: (step: string) => `Showing ${step}`,
  whatsNew: "See what shipped each day",
  features: "See every feature play",
  count: (n: number) => (n === 1 ? "1 item" : `${n} items`),
  empty: "Nothing here for this step.",
  stations: {
    bring: { name: "Bring in", body: "Pasted notes, a transcript, a meeting source or the live room." },
    read: { name: "Read", body: "The AI proposes work, with the sentence each part came from." },
    decide: { name: "Decide", body: "You say yes, at the AI help level you chose." },
    work: { name: "Work", body: "The board, the sealed lane, history and undo." },
    follow: { name: "Follow through", body: "Follow ups, documents, reminders and the Monday brief." },
    learn: { name: "Learn", body: "Desk totals that show whether work moves faster." },
  } satisfies Record<Station, { name: string; body: string }>,
  status: {
    live: { name: "Live", body: "On the desk today." },
    building: { name: "Building", body: "Part of it ships; the rest is under way." },
    next: { name: "Next", body: "Planned for right after the hackathon." },
    later: { name: "Later", body: "Worth doing, not started." },
  } satisfies Record<Status, { name: string; body: string }>,
  // Where the build stands at each step: the route marks a step live when its core is on main.
  phase: { bring: "live", read: "live", decide: "live", work: "live", follow: "live", learn: "building" } satisfies Record<Station, Status>,
  items: [
    { station: "bring", status: "live", title: "Paste notes or load a sample", body: "Notes in, read in seconds, with a fallback reader when the AI is down." },
    { station: "bring", status: "live", title: "Meeting sources", body: "New meetings are listed every five minutes; turn on auto read and only HR meetings are read on their own." },
    { station: "bring", status: "live", title: "Live room", body: "Talk with your team, then send the notes to the desk in one press." },
    { station: "bring", status: "building", title: "Speaker names in live audio", body: "Typed and dictated lines work today; credited audio needs keys on the live site." },
    { station: "read", status: "live", title: "Source sentence behind every field", body: "Owners and dates are filled only when the notes say them; blanks are flagged." },
    { station: "read", status: "live", title: "Sealed lane", body: "Pay, leave, health and investigations are sealed on read and kept out of every summary." },
    { station: "read", status: "live", title: "Suggested owners and dates", body: "From a person's areas and title, or a project goal, each with its reason." },
    { station: "decide", status: "live", title: "AI help dial", body: "Suggest, Fill in or Auto, with a risk heat map so risky changes still wait." },
    { station: "decide", status: "live", title: "Sprig at work", body: "Today's stops do the work at your level, with an 8 second hold and Stop." },
    { station: "decide", status: "next", title: "Approve by link", body: "A guest approver says yes to one card from a link, with no account." },
    { station: "work", status: "live", title: "Board, history and undo", body: "Every change is an event; undo is a new event, never an erase." },
    { station: "work", status: "live", title: "View as a colleague", body: "Proof on People that a colleague sees zero sealed rows." },
    { station: "work", status: "live", title: "Projects with a status and a lead", body: "Progress, gaps and next steps per project." },
    { station: "work", status: "later", title: "Company accounts", body: "Several desks under one company, with shared people and areas." },
    { station: "follow", status: "live", title: "Follow ups", body: "Kind drafts about late work, to the card's owner only; nothing sends without you." },
    { station: "follow", status: "live", title: "Documents", body: "Policies, SOPs, letters and acknowledgments drafted from a card, ready to download." },
    { station: "follow", status: "live", title: "Monday brief", body: "From shareable work only, by email or a team channel once an owner turns it on." },
    { station: "follow", status: "live", title: "Reminders and calendar files", body: "A bell for what is due, and dates you can add to your own calendar." },
    { station: "follow", status: "later", title: "HR calendar", body: "Enrollment windows, reviews and filing dates in one view." },
    { station: "learn", status: "live", title: "Desk insights", body: "Meeting to approved board, time to completion and on time share. Desk totals only, never per person." },
    { station: "learn", status: "live", title: "Usage and cost", body: "Tokens and estimated spend per AI job, and what each one bought." },
    { station: "learn", status: "building", title: "Clean approvals, agent steps, follow ups copied", body: "Three insight tiles wait on server side logging of edits and agent steps." },
    { station: "learn", status: "later", title: "Playbook library", body: "Reusable plans for common HR projects, started from a past one." },
  ] satisfies readonly RoadItem[],
  footer: "Roadmap",
};
