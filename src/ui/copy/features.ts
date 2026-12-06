// Features page copy (/features). Read only by that page and the welcome strip that links to it (D483 pattern).
// Honest by rule: every card shows something that is on main today (check docs/CHANGELOG.md and the code). Everything in
// a scene is made up, and every stage carries a Sample badge. Never promise undo of an approval. No dashes. Never name the plant art's image tool.
export type FeatureId = "dial" | "mcp" | "sources" | "agent" | "room" | "brief" | "roi" | "followups" | "documents" | "desktop" | "reminders";
export type Feature = {
  id: FeatureId;
  kicker: string;
  title: string;
  line: string;
  /** One caption per step of the scene, in order. The scene draws step i with caption i. */
  steps: readonly string[];
  /** Where to see the real thing. Guest links carry ?demo=1 so the demo desk loads. */
  tryHref: string;
  tryLabel: string;
  /** What the scene leaves out or what needs a sign in, said plainly. */
  note: string;
};

export const features = {
  metaTitle: "Features",
  metaDescription: "Every part of HR Initiative Desk, one card at a time. Press a card and it plays.",
  back: "About",
  tryDemo: "Try the demo",
  kicker: "Features",
  title: "Everything the desk does, one card at a time",
  lede: "Press a card and it plays through in a few steps. Each one ends with a link to the real thing in the demo desk, no sign in.",
  play: "Play",
  sample: "Sample",
  player: {
    close: "Close",
    pause: "Pause",
    resume: "Play",
    again: "Play again",
    prev: "Previous step",
    next: "Next step",
    stepOf: (i: number, n: number) => `Step ${i} of ${n}`,
    goTo: (i: number, caption: string) => `Step ${i}: ${caption}`,
    stepsLabel: "Steps",
  },
  list: [
    {
      id: "dial", kicker: "Sprig and AI help", title: "Pick how much the desk does for you",
      line: "Suggest, Fill in or Auto. A risk heat map decides what may land by itself, and Sprig does the routine work with Stop.",
      steps: [
        "Suggest: the desk proposes each card. Nothing lands by itself.",
        "Fill in: a blank owner is suggested from People, who owns that area, and a blank date from the meeting date. Each is marked AI filled with its reason. You still say yes.",
        "Auto: a complete, routine card lands after an 8 second hold. Stop is there the whole time.",
        "The heat map: sealed, one person, flagged, from another app and anything sent out always wait for a person.",
      ],
      tryHref: "/intake?demo=1", tryLabel: "Try Auto in Intake",
      note: "On the demo, set AI help to Auto and read new notes in Intake to see the hold; the demo's own sample meetings always wait. AI can make mistakes, so Auto shows in red. A card on the board cannot be un-approved yet, so the hold with Stop is the way to stop one.",
    },
    {
      id: "mcp", kicker: "MCP server", title: "Ask your desk from Claude or ChatGPT",
      line: "Connect the desk to Claude or ChatGPT. Ask what is waiting on you, draft the Monday email, or propose cards from notes.",
      steps: [
        "You ask Claude or ChatGPT a plain question about your week.",
        "The app calls the desk's whats_waiting_on_me tool. Only shared cards come back.",
        "The answer quotes the notes behind each card, and says sealed work stays in the desk.",
        "Paste notes and ask for a dry run: the desk shows what it would propose and how many items it would seal, and saves nothing. This needs a connection made with Read and propose.",
        "A real propose waits under Needs your yes. Nothing reaches the board until a person approves.",
      ],
      tryHref: "/settings?demo=1#connections", tryLabel: "See Connect Claude or ChatGPT",
      note: "Connecting an app needs a signed in desk. Read only is the default; pick Read and propose to let it suggest cards. Proposals from an app never land by themselves, at any AI help level.",
    },
    {
      id: "sources", kicker: "Meeting sources", title: "Meetings from Granola and Tactiq",
      line: "Sign in to your meeting notes app. New meetings are listed, and with auto read on only HR meetings are read on their own.",
      steps: [
        "New meetings from your sources are listed. Listing reads only the title.",
        "Each title is checked: HR work, maybe, or never HR. A webinar or a customer call is never read on its own.",
        "With auto read on, only the HR meetings are read. The rest wait on the pick list for you.",
        "Their proposals arrive in Needs your yes, each with the sentence it came from.",
      ],
      tryHref: "/intake?demo=1", tryLabel: "Open Intake",
      note: "Signing in to a meeting app needs your own account there. The demo shows sample meetings.",
    },
    {
      id: "agent", kicker: "The Desk and voice", title: "Ask the desk, or hand it a job",
      line: "Ask a plain question by typing or by voice and get an answer from the shared board. Hand it a job and it plans the steps for your yes.",
      steps: [
        "Ask by voice or type: what is late this week?",
        "A plain question is answered right away from the shared board, and read aloud if you like.",
        "Hand it a job, like getting open enrollment back on track. The agent plans moves and links, and drafts a check in for you to send.",
        "At Suggest and Fill in each move waits for your yes, or Approve all does them in one press. At Auto it applies moves on shared cards by itself, with one Undo. Check ins are yours to copy and send.",
      ],
      tryHref: "/?demo=1", tryLabel: "Open the Desk on Today",
      note: "The Desk never reads sealed work and never talks about how someone is doing. Asking by voice works in Chrome, Edge and Safari.",
    },
    {
      id: "room", kicker: "Live room", title: "Talk it through, then send the notes",
      line: "A meeting room with names on every line. When it ends, one press sends the lines to the desk.",
      steps: [
        "The team talks or types. Each line shows up with the speaker's name.",
        "When the meeting ends, one person sends the lines to the desk.",
        "Intake opens with a title and a project suggested from the topics.",
        "At Auto the routine cards land after the hold. A card with no owner, or about one person, waits for you.",
      ],
      tryHref: "/room?demo=1", tryLabel: "Open the room",
      note: "Live audio needs a sign in, so every line carries a real name. Guests can type lines in the notes only room.",
    },
    {
      id: "brief", kicker: "Monday brief", title: "The Monday brief posts itself",
      line: "Every Monday at 8 AM the desk sends its brief by email or posts it to a Slack channel. Shared cards only.",
      steps: [
        "Monday, 8 AM your time. The desk builds the brief from shared cards only.",
        "It posts to the one Slack channel a desk owner connected.",
        "The same brief can go out by email, only to the address an owner typed.",
        "Cards that mention something sensitive are left out and counted. Sealed work is never read.",
      ],
      tryHref: "/settings?demo=1#connections", tryLabel: "See the brief settings",
      note: "Only a signed in desk owner can switch it on. The guest desk never posts or sends anything.",
    },
    {
      id: "roi", kicker: "Usage, cost and time saved", title: "See what the AI costs and what it saved",
      line: "Tokens and estimated spend per AI job, desk insights, and an estimate of time saved with the formula shown.",
      steps: [
        "Every AI job is logged with its tokens and model. Notes are read with Sonnet, light jobs use Haiku.",
        "Tokens become an estimated cost from published prices, and a cost per approved card: what the spend bought.",
        "Time saved is an estimate, and the formula is on the page. You can change the assumptions.",
        "Desk insights show whether work moves faster. Desk totals only, never a person.",
      ],
      tryHref: "/settings?demo=1#usage", tryLabel: "Open Usage and cost",
      note: "The numbers in this card are sample numbers. Time saved and the other insights sit next door in Desk insights. The demo shows sample panels too; a signed in desk shows its own.",
    },
    {
      id: "followups", kicker: "Follow ups", title: "Kind nudges for late work",
      line: "The desk drafts a follow up for every late or soon due card, quoting the notes, to the card's owner only.",
      steps: [
        "A card is late. The desk drafts a kind nudge to its owner, quoting the sentence from the notes.",
        "Pick a tone, Warm, Brief or Formal, and email or chat.",
        "Approve all lines up every waiting draft in one press. At Auto, drafts nobody is editing are approved after the hold.",
        "Sending stays your click: Copy or Open in mail. Nothing is sent by the desk.",
      ],
      tryHref: "/?demo=1#followups", tryLabel: "Open Follow ups on Today",
      note: "No draft judges or ranks a person, and sensitive cards are held back and counted.",
    },
    {
      id: "documents", kicker: "Documents", title: "Real documents from a card",
      line: "A card is offered only the documents its words fit, such as a policy, an acknowledgment or a checklist: full pages with sections and signature blocks.",
      steps: [
        "Open a card that needs a document. The desk offers only documents people read, follow or sign.",
        "Pick one and it drafts a full layout: title block, facts table, numbered sections.",
        "The AI fills only blanks copied word for word from the card. You type the core.",
        "Download it as a Word file, ready to edit and sign.",
      ],
      tryHref: "/?demo=1#documents", tryLabel: "Open Documents on Today",
      note: "Sealed or flagged cards are refused. A card that is just a message gets no document.",
    },
    {
      id: "desktop", kicker: "Sprig on your desktop", title: "Sprig floats over your other windows",
      line: "Pop Sprig out, install her as an app, or run the desktop app. She shows what needs you, and takes a note you talk or type.",
      steps: [
        "Press Pop out Sprig and she gets her own small window.",
        "Float on top keeps her over every app on your screen.",
        "She shows how many things need your yes. Counts only, never a card title.",
        "Talk or type a note to the desk. It waits in Needs your yes until someone approves it.",
      ],
      tryHref: "/sprig?demo=1", tryLabel: "Open Sprig on her own",
      note: "Pop out works in Chrome and Edge. The desktop app is unsigned for now, so your computer may ask before it opens.",
    },
    {
      id: "reminders", kicker: "Reminders and calendar", title: "A bell for what is due",
      line: "Set Remind me on a card or a project and the bell rings when it is time. Any due date can go in your own calendar.",
      steps: [
        "On a card, press Remind me: the day before, the morning of, or a time you pick.",
        "When it is time, the bell counts it, with a browser notification if you allow it.",
        "Download a calendar file for one card, a project, or all your due dates.",
      ],
      tryHref: "/?demo=1", tryLabel: "Open the bell on Today",
      note: "Reminders are kept in your browser, for you only. Notifications never show a sealed card's title. The demo sets three sample reminders.",
    },
  ] satisfies readonly Feature[],

  // Scene words. Every number below is sample data and the scene says so.
  scene: {
    dial: {
      levels: ["Suggest", "Fill in", "Auto"],
      card: "Send the updated benefits FAQ",
      owner: "Priya", due: "Fri", blank: "No owner yet",
      waiting: "Waits for your yes",
      filled: "AI filled",
      stop: "Stop",
      landed: "On the board",
      warn: "AI can make mistakes.",
      bands: [
        { name: "Low", body: "A complete card the notes state in full", at: "Lands at Auto" },
        { name: "Medium", body: "A card the desk filled", at: "Lands at Auto" },
        { name: "High", body: "One person, flagged, from another app, anything sent out", at: "Always waits" },
        { name: "Critical", body: "Sealed work", at: "Always waits" },
      ],
      sprig: ["I will propose. You decide.", "I suggested an owner from People.", "Routine and complete, so I am landing it.", "These always wait for you."],
    },
    mcp: {
      app: "Claude or ChatGPT",
      ask: "What is waiting on me this week?",
      tool: "whats_waiting_on_me",
      answer: ["Needs your yes: 2 proposals.", "Your cards others are waiting on:", "Send the updated benefits FAQ, Priya, due Fri", "From the notes: \"Priya will send the updated benefits FAQ by Friday.\""],
      sealed: "Sealed cards are never shared with connected apps.",
      ask2: "Propose cards from these notes, dry run.",
      tool2: "propose_items, dry_run",
      dry: ["Dry run, nothing saved. 2 proposals would be shared, and 1 would be sealed.", "Send the updated benefits FAQ (Priya), due Fri", "Book the enrollment kickoff room (no owner yet)"],
      waits: "2 proposals now wait for a yes in the desk. Nothing is on the board until a person approves.",
    },
    sources: {
      head: "New from your sources",
      meetings: [
        { title: "Open enrollment kickoff", from: "Granola" },
        { title: "Q1 hiring plan", from: "Tactiq" },
        { title: "Team offsite planning", from: "Granola" },
        { title: "Benefits trends webinar", from: "Tactiq" },
      ],
      fit: { hr: "HR", maybe: "Maybe", not: "Never on its own" },
      read: "Read", pick: "On your pick list",
      proposals: "3 proposals in Needs your yes",
    },
    agent: {
      ask: "What is late this week?",
      voice: "Ask by voice",
      answer: "2 cards are late: Publish the enrollment calendar (Lee) and Send the benefits FAQ (Sam).",
      speaking: "Speaking",
      job: "Get open enrollment back on track",
      steps: ["Move Publish the enrollment calendar to In progress", "Link Book the kickoff room to the calendar"],
      draftHead: "Check in drafts, for you to send", draft: "Check in to Lee about the enrollment calendar", copyDraft: "Copy draft",
      approve: "Approve", approveAll: "Approve all 2", undoAll: "Undo all 2",
      done: "Done",
    },
    followups: {
      card: "Publish the enrollment calendar", late: "Late by 2 days", to: "To Lee",
      draft: "Hi Lee, a quick check on the enrollment calendar. From Monday's notes: \"Lee will publish the enrollment calendar on Monday.\" Anything I can help with?",
      tones: ["Warm", "Brief", "Formal"], ways: ["Email", "Chat"],
      approveAll: "Approve all 2", approved: "Approved", ready: "Ready for you to send",
      copyBtn: "Copy", mail: "Open in mail",
      never: "Nothing is sent by the desk.",
    },
    room: {
      lines: [
        { who: "Dana", text: "Lee will publish the enrollment calendar on Monday." },
        { who: "Sam", text: "I will send the benefits FAQ by Friday." },
        { who: "Priya", text: "Let's book the kickoff room for Wednesday." },
      ],
      send: "Send 3 lines to the desk",
      intake: "Intake", titleLabel: "Title", title: "Benefits planning", projectLabel: "Project", project: "Benefits",
      landed: "On the board", waits: "Waits for you",
      cards: [
        { title: "Publish the enrollment calendar", meta: "Lee, Mon", lands: true },
        { title: "Send the benefits FAQ", meta: "Sam, Fri", lands: true },
        { title: "Book the kickoff room", meta: "No owner in the notes", lands: false },
      ],
    },
    brief: {
      time: "Monday, 8:00 AM",
      channel: "#people-team",
      bot: "HR Initiative Desk", app: "App", ava: "HR", at: "8:00 AM",
      head: "The Monday Brief",
      counts: ["2 overdue", "5 due this week", "3 in progress", "1 with no owner yet"],
      line: "Send the updated benefits FAQ, Priya, due Fri",
      open: "Open the desk",
      mailFrom: "HR Initiative Desk", mailSubject: "The Monday brief, December 7",
      mailBody: "5 cards due this week, 2 overdue. Built only from shared cards.",
      held: "1 shareable card was left out because it mentions something sensitive.",
      sealed: "Sealed work is never read.",
    },
    roi: {
      jobs: [
        { job: "Reading notes", model: "Sonnet", calls: "4 calls", tokens: "44K tokens", cost: "$0.14" },
        { job: "Light jobs", model: "Haiku", calls: "20 calls", tokens: "35K tokens", cost: "$0.01" },
      ],
      total: "Estimated this week", totalValue: "$0.15",
      perCard: "Cost per approved card", perCardValue: "under 1 cent",
      savedHead: "Estimated time saved", saved: "1 h 34 min",
      formula: "18 cards approved × 3 min + 4 meetings × 15 min − 4 meetings × 5 min to review",
      tiles: [
        { label: "Meeting to approved board", value: "2 min" },
        { label: "Completed on time", value: "81%" },
        { label: "Cards with an owner", value: "92%" },
      ],
      never: "Desk totals only. No person is named, ranked or scored.",
    },
    documents: {
      card: "Roll out the remote work policy", offer: "Documents for this card",
      kinds: ["Policy"],
      docTitle: "Remote Work Policy",
      facts: [{ k: "Policy", v: "Remote work" }],
      sections: ["1. Purpose", "2. Who this covers", "3. The rule", "4. Signature"],
      filled: "Filled from the card", typed: "You type this",
      page: "Page 1 of 4",
      download: "Download .docx",
    },
    desktop: {
      pop: "Pop out", float: "Float on top",
      other: "Your other apps",
      read: "3 things need your yes.",
      note: "Note to the desk",
      noteText: "Book the kickoff room for Wednesday",
      sent: "Sent. It waits in Needs your yes.",
    },
    reminders: {
      bell: "Reminders", count: "2 new",
      remind: "Remind me", options: ["Day before, 9 AM", "Morning of, 9 AM", "Pick a time"],
      items: [
        { title: "Send the updated benefits FAQ", when: "Due now" },
        { title: "Publish the enrollment calendar", when: "Due now" },
      ],
      mine: "My due dates (.ics)",
      cal: "Your calendar",
    },
  },

  // The MCP showcase below the cards: the real tools and the slash command workflows, with prompts to copy.
  mcp: {
    title: "Commands to try in Claude or ChatGPT",
    lede: "Once the desk is connected, type these in Claude or ChatGPT. Every tool returns shared cards only, and every workflow ends with a draft or proposals that wait for a person, never a send.",
    toolsHead: "Tools the desk offers",
    tools: [
      { name: "whats_waiting_on_me", body: "Proposals that need your yes, and cards that wait on yours." },
      { name: "list_my_commitments", body: "Your open cards, by overdue, this week or next two weeks." },
      { name: "search_board", body: "Find shared cards by any word in the title, owner or source quote." },
      { name: "get_item", body: "One card with its quote, what it waits on and what waits on it." },
      { name: "monday_brief", body: "The weekly status brief as plain text. Nothing is sent." },
      { name: "propose_items", body: "Read notes and suggest cards. Try dry_run first: nothing is saved. Needs a connection made with Read and propose." },
    ],
    promptsHead: "Things to say",
    prompts: [
      "What is waiting on me this week in my HR desk?",
      "What is overdue on the whole desk? Quote the notes for each card.",
      "Search my desk for anything about open enrollment.",
      "Give me the Monday brief from my desk.",
      "Read these notes and propose cards, as a dry run: Priya will send the updated benefits FAQ by Friday. Someone should book the enrollment kickoff room. Marcus asked about Ana's leave paperwork.",
    ],
    workflowsHead: "Slash commands",
    workflowsNote: "The five slash commands are listed by Claude. In Claude on the web and the desktop app, pick these from the desk's connector menu. In Claude Code, type them as /mcp__ followed by the server name and the command, for example /mcp__hrdesk__monday_email if you named the desk hrdesk.",
    workflows: [
      { name: "monday_email", body: "Drafts the weekly status email from shared cards." },
      { name: "project_status", body: "A status update for one project: done, in progress, blocked, missing an owner." },
      { name: "handoff_pack", body: "One person's open commitments, so someone else can pick them up." },
      { name: "meeting_prep", body: "An agenda from the open commitments between you and a person, team or project." },
      { name: "rehearse_hr_session", body: "Invents a made up HR meeting and dry runs it, to show what is shared and what is sealed." },
    ],
    copy: "Copy",
    copied: "Copied",
    copyLabel: (s: string) => `Copy: ${s}`,
  },

  closing: "See it all with a full desk",
  closingHint: "Opens with made up meetings, no sign in.",
  footer: "Features",
};
