// Judges page copy (/judges). Read only by that page. Honest by rule: every step points at something on main today, in the
// guest demo (?demo=1) unless it says sign in. No dashes (a phone number's hyphen is a plain hyphen). No vendor names on desk
// screens beyond what the features page already names. Mo's contact details are exactly as he gave them; do not reword them.
export type JudgeStep = {
  id: string;
  title: string;
  why: string;
  how: readonly string[];
  /** Where to try it in the guest demo. */
  tryHref: string;
  tryLabel: string;
  /** Extra links: a Features card that plays, or a Guides answer. */
  more: readonly { href: string; label: string }[];
};

export const judges = {
  metaTitle: "For judges",
  metaDescription: "A ten minute walkthrough of HR Initiative Desk for hackathon judges, in order, with links into the open demo.",
  back: "About",
  title: "For judges: what to check, in order",
  lede: "Everything below works in the open demo, with no account. Open it once, then follow the steps. Each step says where to click and links to a short card or guide if you want the why.",
  openDemo: "Open the demo",
  features: "All features",
  guides: "Guides",
  stepsTitle: "The walkthrough",
  startHere: "Start here",
  newTab: "(opens in a new tab)",
  step: (i: number) => `Step ${i}`,
  howLabel: "How to get there",
  try: "Try it",
  demoNote: "The demo desk is made up: four fictional HR projects, sample meetings and sample people. Each Try it link opens a fresh demo desk, and Reset demo in Settings puts it back as it started.",
  steps: [
    {
      id: "sealed",
      title: "Sealed work stays sealed",
      why: "Anything about one person's pay, leave, health, discipline or an investigation is sealed. Only its creator sees it, and it never reaches an AI summary, the voice, email, Slack or the MCP server.",
      how: [
        "Open People in the rail.",
        "Switch Viewing as, in the rail, from you to a colleague.",
        "Visit Today and Work: the sealed cards are gone everywhere, because they are filtered where the data is read.",
      ],
      tryHref: "/people?demo=1", tryLabel: "Open People",
      more: [{ href: "/guides#sealed-lane", label: "Guide: the sealed lane" }],
    },
    {
      id: "dial",
      title: "Sprig and the AI help dial",
      why: "You choose how much the desk does by itself: Suggest, Fill in or Auto. A risk heat map keeps sealed, one person, flagged and outbound work with a person at every level.",
      how: [
        "Set AI help to Auto in the header. It turns red and says AI can make mistakes.",
        "Go to Today and press Sprig, do it.",
        "Watch her approve routine cards one at a time after a short hold. Press Stop at any point.",
      ],
      tryHref: "/?demo=1", tryLabel: "Open Today",
      more: [{ href: "/features#dial", label: "Card: Sprig and AI help" }, { href: "/guides#auto", label: "Guide: Auto" }],
    },
    {
      id: "mcp",
      title: "The desk is an MCP server",
      why: "Connect Claude or ChatGPT and ask what you owe this week. It reads shared cards only, never a sealed one, and anything it suggests waits for a person.",
      how: [
        "Open Settings, then Connections.",
        "Read the Connect Claude or ChatGPT panel.",
        "Connecting a real app needs a sign in (see below). The card plays the whole flow.",
      ],
      tryHref: "/settings?demo=1#connections", tryLabel: "Open Connections",
      more: [{ href: "/features#mcp", label: "Card: MCP server" }, { href: "/guides#mcp", label: "Guide: connect an app" }],
    },
    {
      id: "notes",
      title: "Meeting notes in, action items out",
      why: "The AI drafts the action items and fills an owner or date only when the notes say it, with the source sentence shown. A blank owner is flagged, never guessed.",
      how: [
        "Open Intake and paste notes, or pick a sample meeting.",
        "Read the proposals: look for the source sentence, the flagged blank owner and the sealed proposal.",
        "Approve one, then open Work. Move a card and press Undo.",
      ],
      tryHref: "/intake?demo=1", tryLabel: "Open Intake",
      more: [{ href: "/guides#intake", label: "Guide: Intake" }, { href: "/guides#undo", label: "Guide: undo" }],
    },
    {
      id: "sources",
      title: "Meetings from your meeting apps",
      why: "The desk lists new meetings from the meeting apps you connect and reads only the ones you tick. HR looking meetings are shortlisted.",
      how: [
        "On Intake, open Meeting sources.",
        "Try the sample meetings and read one.",
      ],
      tryHref: "/intake?demo=1", tryLabel: "Open Intake",
      more: [{ href: "/features#sources", label: "Card: meeting sources" }, { href: "/guides#meeting-sources", label: "Guide: meeting sources" }],
    },
    {
      id: "agent",
      title: "Hand the desk a job",
      why: "Plain questions are answered from shareable cards. A job goes to the Desk agent, which plans steps and drafts check ins for a person to send.",
      how: [
        "On Today, find the Desk.",
        "Press Clear the bottlenecks and read the plan it makes.",
      ],
      tryHref: "/?demo=1", tryLabel: "Open Today",
      more: [{ href: "/features#agent", label: "Card: the Desk and voice" }],
    },
    {
      id: "room",
      title: "The live room",
      why: "Talk a meeting through with every line credited by name, then send the notes to the desk in one click.",
      how: [
        "Open Room in the rail.",
        "Press play to watch the two screen walkthrough, or type lines in the notes only room.",
      ],
      tryHref: "/room?demo=1", tryLabel: "Open the room",
      more: [{ href: "/features#room", label: "Card: live room" }, { href: "/guides#live-room", label: "Guide: live room" }],
    },
    {
      id: "edges",
      title: "Cost, follow ups, documents and reminders",
      why: "Usage and cost from real token counts, kind follow up drafts that wait for a yes, real document templates per card, and a bell for what is due.",
      how: [
        "Open Settings, then Usage and cost.",
        "On Today, open Follow ups and Documents.",
        "Press the bell in the header to see the sample reminders.",
      ],
      tryHref: "/settings?demo=1#usage", tryLabel: "Open Usage and cost",
      more: [{ href: "/features#followups", label: "Card: follow ups" }, { href: "/features#documents", label: "Card: documents" }, { href: "/features#reminders", label: "Card: reminders" }],
    },
  ] satisfies readonly JudgeStep[],
  signIn: {
    title: "What you will not see without a sign in",
    lede: "The demo is one browser and one made up team, so a few things need real accounts. Signing in gives you:",
    items: [
      { head: "A live team desk", body: "One shared desk that updates for everyone at once, with sealed work still visible only to its creator." },
      { head: "Team invites", body: "Invite a teammate by link and see them join the desk." },
      { head: "The Monday brief by Slack or email", body: "Every Monday at 8 AM your time, built from shareable work only. An owner switches it on." },
      { head: "Google Calendar sync", body: "Due dates and scheduled rooms on your own calendar. While the app is in Testing, this works only for accounts on its test user list, and a connection lasts 7 days." },
      { head: "The live room between teammates", body: "Real audio with one mic per person, room invites and scheduling a room ahead." },
      { head: "Connect Claude or ChatGPT", body: "Use the desk's MCP server from your own Claude or ChatGPT." },
    ],
    ask: "Want to try these? Email or message Mo. He can add you as a test user and send you an invite.",
    email: "mohalesdeis@gmail.com",
    emailLabel: "Email",
    whatsapp: "+1 (786) 291-0109",
    whatsappHref: "https://wa.me/17862910109",
    whatsappLabel: "WhatsApp",
    works: "Reminders, the bell and calendar file downloads work for everyone, including the demo.",
  },
  footer: "For judges",
};
