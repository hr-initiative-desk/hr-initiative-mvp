// Sitemap page copy (/map). Read only by that page, so it lives apart from the main strings (D483 pattern).
// Every page and section of the desk, grouped the way the rail groups them. Paths are real links; a #section opens that part of
// the page. Keep it in step with the rail and Settings: a new page or section gets a row here in the same PR.
export type MapPage = { name: string; path: string; body: string; badge?: "guest" | "signin" | "own" };
export type MapGroup = { id: string; title: string; blurb: string; pages: readonly MapPage[] };

export const sitemap = {
  title: "Sitemap",
  subtitle: "Every page in the desk, in one place. Type to narrow it down, then open what you need.",
  search: "Search pages",
  searchKey: "to search",
  clear: "Clear the search",
  count: (n: number) => (n === 1 ? "1 page" : `${n} pages`),
  none: (q: string) => `No page matches "${q}". Try a word like board, sealed, brief or invite.`,
  badges: { guest: "Works as a guest", signin: "Needs sign-in", own: "Opens on its own" },
  footer: "Sitemap",
  notFound: "See every page",
  palette: "Open the sitemap",
  paletteHint: "Every page in one list",
  groups: [
    {
      id: "desk", title: "The desk", blurb: "The five pages on the rail.",
      pages: [
        { name: "Today", path: "/", body: "What needs you and what is stuck: Sprig's stops, waiting yeses, follow ups, documents, the Monday brief and projects." },
        { name: "Intake", path: "/intake", body: "Bring in meetings and approve what the AI found. Nothing reaches the board without a yes." },
        { name: "Work", path: "/work", body: "The board in lanes, the top three, filters, and the history of every change." },
        { name: "People", path: "/people", body: "Who carries what, and who can see sealed work. No scores, no ranks." },
        { name: "Live room", path: "/room", body: "Talk with your team, and send the notes to the desk when you are done.", badge: "signin" },
      ],
    },
    {
      id: "today", title: "On Today", blurb: "Jump straight to a part of Today.",
      pages: [
        { name: "Waiting for your yes", path: "/#waiting-title", body: "Proposals the AI lined up that need a person." },
        { name: "Needs a person", path: "/#needs-person-title", body: "Cards with no owner, an unclear date, or a flag." },
        { name: "Follow ups", path: "/#followups", body: "Drafts that chase late or quiet work. Nothing is sent without you. Shows once the desk has work." },
        { name: "Documents", path: "/#documents", body: "Status reports, letters and policies drafted from the board. Shows once the desk has work." },
        { name: "Projects", path: "/#projects-title", body: "Each project's lanes, owners and what comes next." },
      ],
    },
    {
      id: "settings", title: "Settings", blurb: "Each section opens on its own.",
      pages: [
        { name: "Overview", path: "/settings#overview", body: "Everything on this desk at a glance." },
        { name: "AI and rules", path: "/settings#ai", body: "Which readers run, what they may do, and the AI help dial." },
        { name: "Usage and cost", path: "/settings#usage", body: "Tokens, estimated spend and what it bought." },
        { name: "Desk insights", path: "/settings#insights", body: "Is work getting done faster? Desk totals only." },
        { name: "Connections", path: "/settings#connections", body: "Meeting sources, AI apps and the Monday brief by email or Slack." },
        { name: "Team and areas", path: "/settings#team", body: "Who is on the desk, invites and work areas." },
        { name: "Demo data", path: "/settings#demo", body: "Load the demo desk, reset it, or start fresh." },
      ],
    },
    {
      id: "help", title: "Guides and help", blurb: "How the desk works, shown on the demo desk.",
      pages: [
        { name: "Guides", path: "/guides", body: "Guides, tips and answers with screenshots, from loading the demo to inviting your team." },
        { name: "AI help levels", path: "/guides#ai-help-levels", body: "Suggest, Fill in and Auto, and what always waits for a person." },
        { name: "Auto, and its warning", path: "/guides#auto", body: "What Auto does by itself, the 8 second hold, and why it says AI can make mistakes." },
        { name: "The sealed lane", path: "/guides#sealed-lane", body: "How sensitive work stays private and away from every AI summary." },
      ],
    },
    {
      id: "sprig", title: "Sprig", blurb: "The desk's helper, on the page or on its own.",
      pages: [
        { name: "Sprig on her own", path: "/sprig", body: "Sprig in a small window you can install, float on top, or run on your desktop.", badge: "own" },
      ],
    },
    {
      id: "about", title: "About this demo", blurb: "What it is, and where your words go.",
      pages: [
        { name: "About", path: "/welcome", body: "What the desk does, in one page." },
        { name: "For judges", path: "/judges", body: "A short walkthrough for judges, in order, and what a sign in adds." },
        { name: "Features", path: "/features", body: "Every feature as a card that plays: the MCP, meeting sources, Sprig, the Monday brief, cost and time saved, and more." },
        { name: "Roadmap", path: "/roadmap", body: "Where the build stands at each step a meeting takes through the desk." },
        { name: "Privacy", path: "/privacy", body: "Where your notes go, and what stays sealed." },
        { name: "Terms", path: "/terms", body: "The ground rules for this hackathon demo." },
        { name: "Feedback", path: "/?feedback=1", body: "Tell the team what worked and what didn't." },
      ],
    },
  ] satisfies readonly MapGroup[],
};
