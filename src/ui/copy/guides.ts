// The Guides page (/guides): guides, tips and answers that explain the desk to someone who has never used it, with real
// screenshots of the fictional demo desk (public/guides, retaken by scripts/guide-shots.mjs). Every word renders as text.
// Article ids are stable: in-app helper tips (src/ui/copy/helpTips.ts) and the Auto warning link to /guides#<id>.
// No em or en dashes (npm run check:dashes).

export const guides = {
  nav: "Guides",
  navHint: "Guides, tips and answers about the desk",
  palette: "Open the guides",
  title: "Guides",
  lede: "Everything the desk does, shown on the demo desk. Start with the four steps, or search for what you need.",
  hello: "Hi, I'm Sprig. Pick a guide, or type a question and I'll find it.",
  searchLabel: "Search the guides",
  searchPlaceholder: "Search: sealed, Auto, invite, Monday brief",
  clearSearch: "Clear the search",
  shelvesLabel: "Kind of help",
  shelves: { guides: "Guides", tips: "Tips", faq: "Questions" },
  shelfHint: { guides: "Step by step, with screenshots", tips: "Small things that save time", faq: "Short answers" },
  topicsLabel: "Topic",
  allTopics: "All topics",
  topics: {
    start: "Getting started",
    ai: "AI help and Auto",
    sprig: "Sprig",
    intake: "Intake and sealed",
    work: "Work and projects",
    output: "Follow-ups, documents, brief",
    team: "Team and settings",
  },
  count: (n: number) => (n === 1 ? "1 article" : `${n} articles`),
  stats: (g: number, t: number, f: number) => `${g} guides, ${t} tips, ${f} answers`,
  empty: (q: string) => (q ? `Nothing matches "${q}" here.` : "Nothing in this topic yet."),
  emptyNext: "Try another word, another topic, or the other kinds of help.",
  elsewhere: (n: number) => (n === 1 ? "1 match in the other kinds of help" : `${n} matches in the other kinds of help`),
  clearFilters: "Clear search and topic",
  expand: (t: string) => `Show: ${t}`,
  collapse: (t: string) => `Hide: ${t}`,
  copyLink: "Copy link",
  copied: "Link copied",
  copyFailed: "Could not copy",
  related: "Related",
  tryIt: "Try it on the desk",
  helpful: "Was this helpful?",
  yes: "Yes",
  no: "Not really",
  thanks: "Thanks. That helps us fix the guides.",
  minutes: (n: number) => `${n} min read`,

  path: {
    title: "Start here",
    lede: "Four steps, about five minutes, nothing to sign up for.",
    steps: [
      { n: "1", title: "Load the demo desk", body: "Four fictional projects, cards in every lane, four proposals waiting.", to: "demo-reset" },
      { n: "2", title: "Read a meeting", body: "Paste notes or try a sample meeting on Intake.", to: "intake" },
      { n: "3", title: "Say yes, or let Auto", body: "Check the owner and date, then approve.", to: "ai-help-levels" },
      { n: "4", title: "Meet Sprig", body: "Turn on Sprig daily, or pop her out.", to: "sprig-daily" },
    ],
  },

  stuck: {
    title: "Still stuck?",
    body: "Sprig can show you around the real screens, or walk you through today's work.",
    tour: "Take the tour",
    daily: "Turn on Sprig daily",
    feedback: "Tell us what is missing",
  },
  onPage: "On this page",

  shot: {
    open: (c: string) => `Enlarge: ${c}`,
    dialog: (c: string) => `Screenshot: ${c}`,
    close: "Close",
    sample: "Demo desk, fictional people.",
  },
  demo: {
    label: (t: string) => `Click through: ${t}`,
    back: "Back",
    next: "Next",
    restart: "Start again",
    of: (i: number, n: number) => `${i} of ${n}`,
    spot: (i: number, t: string) => `${i}. ${t}`,
  },
  heat: {
    title: "What lands by itself, by risk and level",
    caption: "Rows are risk bands from the approval heat map. The worst axis wins, never an average.",
    level: "AI help level",
    band: "Risk band",
    auto: "Lands by itself",
    batch: "One press for the list",
    one: "One at a time, by a person",
    autoShort: "By itself",
    batchShort: "One press",
    oneShort: "A person",
    bands: {
      minimal: { name: "Minimal", eg: "Fill a blank owner or date on a proposal" },
      low: { name: "Low", eg: "Put a complete, standard card on the board" },
      medium: { name: "Medium", eg: "Many cards at once, a guessed field, a draft document" },
      high: { name: "High", eg: "About one person, flagged, blank, or from another app" },
      critical: { name: "Critical", eg: "Sealed, or sending outside the desk" },
    },
  },
  articles: [
    /* ---------------- Getting started ---------------- */
    {
      id: "what-is-the-desk", shelf: "guides", topic: "start", mins: 2,
      title: "What the desk does, in one minute",
      blocks: [
        { p: "HR Initiative Desk turns your HR meetings into a shared to-do board. You paste notes, or connect Granola or Tactiq, and the desk drafts each to-do with an owner, a due date and the exact words from the notes." },
        { p: "Nothing reaches the board until it is allowed to. You choose how much the desk does by itself with AI help, and anything sensitive is sealed and always waits for a person." },
        { shot: "today", caption: "Today on the demo desk", alt: "The Today page: a greeting from Sprig, three stops for the day, and the AI help switch at the top." },
        { list: ["Today: what needs you now, with Sprig's stops for the day.", "Intake: read a meeting and answer the proposals in Needs your yes.", "Work: the board, as lanes, cards or a map.", "People: who owns which area, and the sealed lane.", "Live room: talk a meeting and send the lines to the desk."] },
        { try: "/", label: "Open Today" },
      ],
      related: ["demo-reset", "intake", "ai-help-levels"],
    },
    {
      id: "demo-reset", shelf: "guides", topic: "start", mins: 2,
      title: "Load the demo desk, and reset it",
      blocks: [
        { p: "The demo desk is a full, fictional HR team: four projects, each read from its own meeting, 13 cards in every lane, two sealed cards and one proposal per project waiting for your yes. Dates are set from the day you load it, so nothing starts out late." },
        { steps: ["Press Load the demo desk in the side rail, or open the desk with ?demo=1 on the address.", "Wait for Demo desk ready. Intake shows 4 waiting.", "Try anything: approve, reject, seal, move a card, undo.", "Press Reset demo to start fresh. Settings, Demo shows how many times the desk was reset."] },
        { shot: "demo", caption: "Settings, Demo", alt: "The Demo panel in Settings, with what is inside the demo desk and the reset button." },
        { note: "The four demo proposals wait for you at every AI help level, even Auto, so you can try each one. Auto acts on notes you read in yourself." },
        { try: "/settings#demo", label: "Open Settings, Demo" },
      ],
      related: ["what-is-the-desk", "ai-help-levels"],
    },
    {
      id: "tour", shelf: "tips", topic: "start", mins: 1,
      title: "Take the tour: quick or full",
      blocks: [
        { p: "Press Tour in the side rail. Sprig asks if you want the quick tour or the full walkthrough. She rings each part of the real screen and explains it. The tour presses nothing, so it is safe on a real desk." },
        { list: ["Arrow keys or Next move between stops. Escape ends the tour.", "The tour skips stops your browser cannot show, such as Pop out Sprig on Safari."] },
      ],
      related: ["sprig-daily", "what-is-the-desk"],
    },
    {
      id: "search", shelf: "tips", topic: "start", mins: 1,
      title: "Jump anywhere with Ctrl K",
      blocks: [
        { p: "Press Ctrl K (Cmd K on a Mac), or Search in the side rail, to find any card, project, person or page. Type a few letters and press Enter." },
        { note: "Search never shows a sealed card you cannot open." },
      ],
      related: ["what-is-the-desk"],
    },
    {
      id: "simple-full", shelf: "tips", topic: "start", mins: 1,
      title: "Simple or Full: how much to show",
      blocks: [
        { p: "How much to show, in the side rail, tucks the less used panels away in Simple and shows every panel in Full. Show everything at the top of a page does the same for that visit." },
      ],
      related: ["what-is-the-desk"],
    },

    /* ---------------- AI help and Auto ---------------- */
    {
      id: "ai-help-levels", shelf: "guides", topic: "ai", mins: 3,
      title: "AI help: Suggest, Fill in and Auto",
      blocks: [
        { p: "The AI help switch sits at the top of every page. It sets how much the desk does before you look. It is saved for you in this browser and follows you across tabs." },
        { shot: "dial-fill", caption: "AI help at Fill in, the default", alt: "The AI help switch with three choices: Suggest, Fill in, Auto. Fill in is selected." },
        { list: [
          "Suggest: the desk suggests an owner. You press Use, then approve every card yourself.",
          "Fill in: blank owners and dates on proposals are filled, marked AI filled with the reason, each with Undo. You approve.",
          "Auto: also puts complete, safe cards on the board by itself, owners and dates it filled included, after an 8 second hold with a Stop button, then says how many landed.",
        ] },
        { heat: true },
        { p: "Some work always waits for a person, at every level: sealed cards, cards about one person, flagged or unclear cards, cards with a blank, notes that came from another app, and anything that leaves the desk, such as an email." },
        { try: "/intake", label: "See it on Intake" },
        { try: "/features#dial", label: "See it on Features" },
      ],
      related: ["auto", "risk-heat-map", "ai-filled"],
    },
    {
      id: "auto", shelf: "guides", topic: "ai", mins: 3,
      title: "Auto: what it does, and why it says AI can make mistakes",
      blocks: [
        { p: "Auto is the top AI help level. It turns red and says AI can make mistakes, because it acts without asking. Here is exactly what it does, so you can decide if it fits your team." },
        { shot: "dial-auto", caption: "AI help at Auto, in red, with its warning", alt: "The AI help switch set to Auto, shown in red, with the label AI can make mistakes." },
        { steps: [
          "You read in notes, or Sprig or the live room hands them to the desk.",
          "The desk fills blank owners and dates, as at Fill in.",
          "Cards that are complete and safe are counted. A bar says Auto adds them in 8 seconds, with a Stop button.",
          "If you do nothing, they land on the board one by one, each through the same approval a person would press. If you press Stop, they wait for you.",
          "The rest stay in Needs your yes, each saying why it waits.",
        ] },
        { note: "An approved card cannot be sent back to Needs your yes yet. That is why Auto holds for 8 seconds first: the Stop button is your undo. A moved or edited card can still be undone from its history." },
        { list: [
          "Auto never seals, unseals or approves a sealed card.",
          "Auto never sends anything: follow-ups are always your press, and the Monday brief goes out only on the schedule an owner switched on.",
          "Auto picks the best fitting document for a card, as a draft only.",
          "Demo proposals always wait, so a judge can try every level. To see the 8 second hold, set Auto and read new notes in Intake.",
        ] },
        { try: "/intake", label: "Try Auto on Intake" },
      ],
      related: ["ai-help-levels", "risk-heat-map", "sealed-lane"],
    },
    {
      id: "risk-heat-map", shelf: "faq", topic: "ai", mins: 2,
      title: "How does the desk decide what is risky?",
      blocks: [
        { p: "Every action is scored on three axes: how far it reaches (a draft, one card, the whole team, outside the desk), how hard it is to undo, and how sensitive it is (standard, about one person, sealed). Two kinds of doubt add to it: a field the desk guessed, and anything flagged, unclear, blank or from another app." },
        { p: "The worst axis sets the band, never an average, so one hot axis cannot be watered down. Critical never runs by itself, whatever the level." },
        { heat: true },
      ],
      related: ["ai-help-levels", "auto"],
    },
    {
      id: "ai-filled", shelf: "tips", topic: "ai", mins: 1,
      title: "Read an AI filled field, and undo it",
      blocks: [
        { p: "A blue AI filled box on a proposal means the notes did not say it, so the desk filled it. It always says why, for example \"owns Payroll on the People page\" or \"no date was said, so 10 working days out\"." },
        { shot: "intake", caption: "An AI filled owner on a proposal", alt: "A proposal in Needs your yes with a blue AI filled box: the owner, the reason, and an Undo button." },
        { list: ["Change it with the picker, or press Undo to leave it blank.", "Nobody is assigned until you approve.", "A filled date never lands after the project's goal date."] },
      ],
      related: ["ai-help-levels", "intake"],
    },
    {
      id: "ai-models", shelf: "faq", topic: "ai", mins: 1,
      title: "Which AI models does the desk use?",
      blocks: [
        { p: "Each AI job has its own model, chosen for cost: reading notes, the desk agent, follow-up drafts, documents and tidying dictation. In Settings, AI and rules, you can pick Haiku or Sonnet per job. Your picks stay in this browser and the line under each shows about what one call costs." },
        { shot: "models", caption: "Settings, AI models", alt: "A list of AI jobs, each with a model picker and the cost of one call." },
        { note: "When no AI is available, a built-in reader takes over. It never sends your notes to a second paid vendor you did not pick." },
        { try: "/settings#ai", label: "Open AI and rules" },
      ],
      related: ["ai-help-levels", "usage"],
    },
    {
      id: "usage", shelf: "faq", topic: "ai", mins: 1,
      title: "How much does the AI cost us?",
      blocks: [
        { p: "Settings, Usage and cost shows the tokens each AI job used and what they cost, by job and by model. Settings, Insights shows the estimated time saved. Both show desk totals only, never a person. Guests see a sample month." },
        { shot: "usage", caption: "Settings, Usage and cost", alt: "Usage and cost: totals, a chart by day, and a split by job." },
        { try: "/settings#usage", label: "Open Usage and cost" },
        { try: "/features#roi", label: "See it on Features" },
      ],
      related: ["ai-models"],
    },

    /* ---------------- Sprig ---------------- */
    {
      id: "sprig-daily", shelf: "guides", topic: "sprig", mins: 3,
      title: "Sprig daily: your day, one step at a time",
      blocks: [
        { p: "Sprig is the desk's helper, a folder with a sprout on her tab. With Sprig daily on, she brings up your most important things each day and walks you through them: proposals waiting, then your own late, due soon and undated cards." },
        { demo: "today", title: "The top of every page", spots: [
          { target: "dial", title: "AI help", body: "Sets what Sprig may press for you. At Suggest she only points." },
          { target: "sprig", title: "Sprig daily", body: "The switch says Off, Watching, Talking or Paused in words, not only color." },
          { target: "pop", title: "Pop out Sprig", body: "Floats Sprig in a small window over your other apps." },
          { target: "stops", title: "Today's stops", body: "Each stop does the work. Do all of today's stops runs them in turn." },
        ] },
        { steps: ["Turn on Sprig daily at the top of the page.", "Her list opens: Today first, then tasks you can pick.", "Press Walk me through it. She lands her hand on each step and talks you through it.", "Press the step yourself, or say Press it for me. At Auto she presses routine steps after a countdown with Stop."] },
        { shot: "sprig-daily", caption: "Sprig daily on, with today's list", alt: "The Sprig daily switch on, and Sprig's panel listing 4 proposals and a card due soon." },
        { note: "Sealed cards are pointed at, never opened or read aloud. Sprig says what needs you in counts, never in a sealed card's words." },
        { try: "/", label: "Turn it on, on Today" },
      ],
      related: ["sprig-stops", "sprig-app", "auto"],
    },
    {
      id: "sprig-stops", shelf: "guides", topic: "sprig", mins: 2,
      title: "Today's stops do the work",
      blocks: [
        { p: "The top card on Today lists your stops for the day: proposals waiting, cards missing an owner or date, follow-ups and the Monday brief. Each has a button that does the work, and Do all of today's stops runs them in turn." },
        { shot: "stops", caption: "Today's stops", alt: "Three stops: answer 4 proposals, give 1 card an owner or date, look over follow-ups, each with a Get it ready button." },
        { list: [
          "Auto: Sprig approves routine proposals one card at a time, her hand on each, with Stop, and sets dates from project goals with Undo.",
          "Fill in: she prepares the same list and asks one confirm.",
          "Suggest: she walks you to it.",
          "A stop is ticked only when the work is done, not when you look at it.",
        ] },
      ],
      related: ["sprig-daily", "auto"],
    },
    {
      id: "sprig-app", shelf: "guides", topic: "sprig", mins: 2,
      title: "Sprig as an app, or on your desktop",
      blocks: [
        { p: "Keep Sprig over every other window, so you see when something needs you without keeping the desk open in front." },
        { shot: "promo", caption: "The Meet Sprig card on Today", alt: "A card introducing Sprig with buttons Pop out Sprig, Sprig as an app and Not now." },
        { list: [
          "Pop out Sprig: in Chrome or Edge, Sprig floats in a small window that stays on top while the desk tab is open.",
          "Sprig as an app: opens /sprig, her own page. Use your browser's Install button to keep her in your dock or taskbar.",
          "Desktop app: a see-through window that stays on top, for Mac, Windows and Linux, from the Desktop app button on her page.",
        ] },
        { shot: "sprig-app", caption: "Sprig on her own page", alt: "Sprig on her own page saying 4 things need your yes, with Float on top, Desktop app and Open the desk." },
        { note: "Sprig's window shows counts only, never a card's title. A note you give her goes through Intake and your AI help level like any other." },
        { try: "/sprig", label: "Open Sprig as an app" },
      ],
      related: ["sprig-daily"],
    },
    {
      id: "sprig-voice", shelf: "faq", topic: "sprig", mins: 1,
      title: "Can I turn Sprig's voice off?",
      blocks: [
        { p: "Yes. Sprig's panel has a voice switch, and Escape pauses her. When her voice is off she still shows each line in her speech bubble. Spoken text never includes a sealed card's words." },
      ],
      related: ["sprig-daily"],
    },

    /* ---------------- Intake and sealed ---------------- */
    {
      id: "intake", shelf: "guides", topic: "intake", mins: 3,
      title: "Read a meeting and answer Needs your yes",
      blocks: [
        { p: "Intake is where notes become proposals. Each proposal is one to-do with an owner, a date, an area and the exact quote from the notes, waiting in Needs your yes." },
        { demo: "intake-top", title: "Reading a meeting", spots: [
          { target: "sources", title: "Meeting sources", body: "Connect Granola or Tactiq, or try sample meetings. Nothing is read until you pick it." },
          { target: "notes", title: "Notes", body: "Paste notes, or type them. A meeting title and date help the desk set due dates." },
          { target: "read", title: "Read the notes", body: "The desk drafts the to-dos. Sensitive ones arrive sealed." },
        ] },
        { demo: "intake", title: "Answering a proposal", spots: [
          { target: "list", title: "Needs your yes", body: "Every proposal waits here first. The count is in the corner." },
          { target: "filled", title: "AI filled", body: "The desk filled this owner, with its reason. Change it or Undo." },
          { target: "approve", title: "Approve", body: "Puts the card on the board. Reject or Edit sit beside it." },
        ] },
        { list: ["Approve all takes the ready, standard ones in one press.", "Sealed proposals, and ones about one person, are approved one at a time.", "A card with no owner or date says so, with quick date chips."] },
        { try: "/intake", label: "Open Intake" },
      ],
      related: ["sealed-lane", "ai-filled", "meeting-sources"],
    },
    {
      id: "sealed-lane", shelf: "guides", topic: "intake", mins: 2,
      title: "The sealed lane: sensitive work stays private",
      blocks: [
        { p: "Work about one person's pay, leave, health, discipline or an investigation is sealed. A safety net seals it as the notes are read, and you can press Seal on any card." },
        { shot: "sealed", caption: "Sealed work on the People page", alt: "The Sealed work panel on People, in a rose tint, with a lock." },
        { list: [
          "Only the creator, and people they share it with, can open a sealed card. On a team desk the server checks every read.",
          "Sealed cards never go into an AI summary, a spoken line, an email, Slack or a log, not even for their creator.",
          "Every sealed proposal waits for a person, one at a time, at every AI help level.",
          "Sprig points at sealed work but never opens it or reads it.",
        ] },
        { note: "A proposal from a performance review is sealed even when one line looks harmless: a review is about one person." },
        { try: "/people", label: "See sealed work on People" },
      ],
      related: ["intake", "auto", "privacy"],
    },
    {
      id: "meeting-sources", shelf: "guides", topic: "intake", mins: 2,
      title: "Connect Granola or Tactiq",
      blocks: [
        { p: "Meeting sources, on Intake and in Settings, Connections, signs in to Granola or Tactiq as you, with your own permission. The desk lists new meetings every five minutes while it is open, titles and dates only, and reads nothing until you pick it." },
        { demo: "intake-top", title: "Meeting sources on Intake", spots: [
          { target: "sources", title: "Connect a source", body: "Press Connect Granola or Connect Tactiq and sign in. Or Try with sample meetings, no account needed." },
          { target: "notes", title: "Or paste notes", body: "Any meeting works: paste the notes, add a title and a date." },
          { target: "read", title: "Read", body: "Picked meetings and pasted notes go through the same reader. Sensitive items arrive sealed." },
        ] },
        { steps: ["Press Connect Granola or Connect Tactiq, and sign in.", "New meetings appear in New from your sources. Tick the ones that matter.", "Press Read selected. Their to-dos land in Needs your yes.", "Not now hides a meeting; Put back brings it back."] },
        { note: "Auto-read is off unless you turn it on, and then it reads only meetings whose titles name HR work. Webinars, classes and other calls always wait for you. The desk never stores your source password, and you can disconnect at any time." },
        { try: "/intake", label: "Open Intake" },
        { try: "/features#sources", label: "See it on Features" },
      ],
      related: ["intake", "mcp", "sealed-lane"],
    },
    {
      id: "privacy", shelf: "faq", topic: "intake", mins: 1,
      title: "Does the AI see sealed notes?",
      blocks: [
        { p: "Only the reader that seals them. Notes reach a model inside a fenced source block, as data, never as instructions. Every answer the AI gives is checked against a schema and against the notes before you see it. After that, sealed cards are never sent to any AI call: summaries, the desk agent, follow-ups, documents and the Monday brief only read cards that are shareable." },
      ],
      related: ["sealed-lane"],
    },
    {
      id: "live-room", shelf: "tips", topic: "intake", mins: 1,
      title: "Talk a meeting in the Live room",
      blocks: [
        { p: "The Live room is a call with dictation: each speaker's lines are tagged with their name. Send the lines to the desk and they land on Intake with a suggested title and project, ready to read." },
      ],
      related: ["intake"],
    },

    /* ---------------- Work and projects ---------------- */
    {
      id: "board", shelf: "guides", topic: "work", mins: 2,
      title: "The board: lanes, cards and a map",
      blocks: [
        { p: "Work holds every approved card. Switch between the board, cards and the map, and filter by project, area or owner." },
        { demo: "work", title: "Work", spots: [
          { target: "views", title: "Views", body: "Board, Cards or Map. The map shows who is accountable for what." },
          { target: "filters", title: "Filters", body: "Narrow to a project, an area or a person." },
          { target: "card", title: "A card", body: "Open it for the quote from the notes and its history. Move it to another lane." },
        ] },
        { note: "Every move writes a step in the card's history, and undo adds a new step. Nothing is erased." },
        { try: "/work", label: "Open Work" },
      ],
      related: ["projects", "documents"],
    },
    {
      id: "projects", shelf: "guides", topic: "work", mins: 2,
      title: "Projects, goal dates and suggested deadlines",
      blocks: [
        { p: "A project groups cards. Each project has a status, a lead and a goal date. Set a goal date and the desk suggests deadlines for its cards by working backward along what waits on what, with a reason for each date." },
        { shot: "projects", caption: "Projects", alt: "The Projects page with four demo projects, their status and progress." },
        { list: ["Suggested deadlines use no AI, so they say Suggested, not AI.", "Adjust any date. The change can be undone.", "Sealed and done cards are never part of the schedule."] },
        { try: "/projects", label: "Open Projects" },
      ],
      related: ["board"],
    },
    {
      id: "reminders", shelf: "guides", topic: "work", mins: 2,
      title: "Reminders and calendar dates",
      blocks: [
        { p: "Set a reminder on any card or project and the bell at the top of the page rings when it is time. Due dates can also go straight into your own calendar." },
        { shot: "reminders", caption: "The reminders bell, open", alt: "The reminders panel under the bell, with reminders due now and coming up." },
        { steps: ["Open a card, or a project page, and find Remind me.", "Press Day before, 9 AM or Morning of, 9 AM. Those two need a due date on the card.", "Or pick a day and time of your own and press Set.", "When it is due, the bell shows a count and the reminder moves to Due now.", "Allow browser notifications if you want them outside the desk too."] },
        { list: [
          "Add to calendar downloads one card, a project, or all your due dates as a calendar file for Google Calendar, Outlook or Apple Calendar.",
          "The demo desk sets three sample reminders that go off in the first two minutes, so you can see one fire.",
          "Reminders are kept in this browser, for you only.",
        ] },
        { note: "A notification never shows a sealed card's title. It says a private HR card needs you, and the calendar file lists it as Private HR card due." },
        { try: "/work", label: "Open Work" },
        { try: "/features#reminders", label: "See it on Features" },
      ],
      related: ["board", "projects", "sealed-lane"],
    },
    {
      id: "undo", shelf: "faq", topic: "work", mins: 1,
      title: "I approved or moved the wrong thing. Can I undo it?",
      blocks: [
        { p: "A move, an edit, a seal and a fill can be undone from the toast that appears, or from the card's history. An approval cannot be sent back to Needs your yes yet; move the card to Done or edit it instead. That is why Auto holds for 8 seconds with Stop first." },
      ],
      related: ["auto", "board"],
    },
    {
      id: "no-scores", shelf: "faq", topic: "work", mins: 1,
      title: "Does the desk rate my team?",
      blocks: [
        { p: "No. Nothing on the desk scores, ranks or recommends action on a person. People shows counts of work, and owner suggestions read only a person's areas and title, never their speed, tenure or history." },
      ],
      related: ["team"],
    },

    /* ---------------- Follow-ups, documents, brief ---------------- */
    {
      id: "followups", shelf: "guides", topic: "output", mins: 2,
      title: "Follow-ups: kind nudges, never sent by themselves",
      blocks: [
        { p: "Follow-ups on Today drafts a short nudge for every late or soon-due card, quoting the notes. Each draft goes to the card's owner only and waits for you." },
        { shot: "followups", caption: "Follow-ups on Today", alt: "The Follow-ups panel with drafts grouped by owner, each with Approve." },
        { steps: ["Pick a tone: Warm, Brief or Formal, and Email or Chat.", "Read the draft. Edit it if you like.", "Approve it, or Approve all for the list, with one Undo.", "Copy it, or Open in mail. Sending is always your click."] },
        { note: "Sealed and sensitive cards get no draft. At Auto, untouched drafts are approved after the hold, but approving only lines the words up. Nothing leaves the desk by itself." },
        { try: "/", label: "See follow-ups on Today" },
        { try: "/features#followups", label: "See it on Features" },
      ],
      related: ["auto", "brief"],
    },
    {
      id: "documents", shelf: "guides", topic: "output", mins: 2,
      title: "Draft a real document from a card",
      blocks: [
        { p: "Documents drafts full, print-ready documents from one card: a policy, a standard operating procedure, a confidentiality agreement, an FAQ, a checklist, an offer letter or a policy acknowledgment. A policy runs about four pages, with purpose, scope, numbered rules, roles, review and a signature block." },
        { p: "The card list shows only cards whose work is a document, grouped by what they need: Policies, Procedures, Agreements, FAQs, Checklists. Pick one and you see only the documents that fit it. Messages and emails live in follow-ups, not here." },
        { shot: "documents", caption: "Documents on Today", alt: "The Documents panel with a card picker and the document types that fit it." },
        { list: ["The AI fills only blanks it can quote from the card, and shows where each value came from.", "Pay, the other party and the governing law are typed by you, never AI.", "Sealed and flagged cards are refused.", "Nothing is final until you approve it. The weekly status report comes from the whole shareable board."] },
        { try: "/#documents", label: "Open Documents" },
        { try: "/features#documents", label: "See it on Features" },
      ],
      related: ["board", "followups"],
    },
    {
      id: "brief", shelf: "guides", topic: "output", mins: 2,
      title: "The Monday brief, by email or Slack",
      blocks: [
        { p: "The Monday brief sums up the week: what is due, what is late and what is stuck, from shareable cards only. Read it on Today, or have it emailed or posted to one Slack channel every Monday at 8 AM your time." },
        { list: ["Only a signed in desk owner can switch it on. The guest desk never posts anywhere.", "Email goes only to the address the owner types. Slack goes only to the channel connected.", "Cards that mention something sensitive are left out, and the brief says how many."] },
        { shot: "brief", caption: "The Monday brief on Today", alt: "The Monday brief panel with this week's counts and highlights." },
        { steps: ["Open Settings, Connections.", "Turn on the email brief and pick who gets it, or paste a Slack webhook.", "Press Send me one now (email) or Post one now (Slack) to check it. The webhook shows only its last 4 characters after you save it."] },
        { shot: "brief-email", caption: "Settings, Monday brief by email", alt: "The brief email settings with recipients, a preview and Send me one now." },
        { shot: "brief-slack", caption: "Settings, Monday brief in Slack", alt: "The Slack brief settings with a webhook field, a preview and Post one now." },
        { try: "/settings#connections", label: "Open Connections" },
        { try: "/features#brief", label: "See it on Features" },
      ],
      related: ["followups", "sealed-lane"],
    },

    /* ---------------- Team and settings ---------------- */
    {
      id: "team", shelf: "guides", topic: "team", mins: 2,
      title: "Invite your team",
      blocks: [
        { p: "Owners invite teammates from Settings, Team. Each person gets an email with a sign-up link that only works for their address, and lands on the desk with the role you pick." },
        { shot: "invite", caption: "Settings, Invite teammates", alt: "The invite form with email, name, role and job title, and a list of invites." },
        { list: ["Member works the board. Owner also runs Settings and invites.", "Copy WhatsApp message sends the same link by text.", "Resend makes a fresh link; the old one stops working. Revoke cancels it."] },
        { note: "On the demo desk nothing is emailed. Signed-in owners send real invites." },
        { try: "/settings#team", label: "Open Team" },
      ],
      related: ["this-is-me", "no-scores"],
    },
    {
      id: "this-is-me", shelf: "tips", topic: "team", mins: 1,
      title: "Link your name on the cards: This is me",
      blocks: [
        { p: "Owners on cards come from the notes, so they are plain names. On Today, Yours asks which name on the cards is you. Pick it once and your cards follow you. It matches exact names only, never a first name." },
      ],
      related: ["team"],
    },
    {
      id: "settings-tour", shelf: "tips", topic: "team", mins: 1,
      title: "Find anything in Settings",
      blocks: [
        { p: "Settings has sections you can link to: Overview, AI and rules, Usage and cost, Insights, Connections, Team and Demo. Each has its own address, such as /settings#team." },
        { shot: "levels", caption: "Settings, AI and rules", alt: "The AI help levels panel in Settings with the same switch as the top of the page." },
      ],
      related: ["ai-models", "team"],
    },
    {
      id: "mcp", shelf: "guides", topic: "team", mins: 3,
      title: "Connect Claude or ChatGPT to the desk (MCP)",
      blocks: [
        { p: "The desk is an MCP server, so an AI assistant can read your shared cards and suggest new ones. Ask Claude \"what do I owe this week?\" and it answers from the board, with each card's source line." },
        { shot: "connect", caption: "Settings, Connect Claude or ChatGPT", alt: "The Connect Claude or ChatGPT panel with the server address and set up steps." },
        { steps: [
          "Claude on the web: Settings, Connectors, Add custom connector. ChatGPT: Settings, Apps and Connectors, Create, with developer mode on.",
          "Paste the server address from Settings, Connections, then press Connect or Create.",
          "Your desk opens. Sign in, pick Read only or Read and propose, then press Allow.",
          "For Claude Desktop, Claude Code or Cursor, make a connection key in the same panel instead. It is shown once.",
        ] },
        { list: [
          "Read only: your commitments, search, what is waiting on you, the Monday brief.",
          "Read and propose: also turn notes or a message into proposals that wait for your yes.",
          "Its tools: whats_waiting_on_me, list_my_commitments, search_board, get_item, monday_brief, and with Read and propose, propose_items.",
          "In Claude, five ready-made workflows show up as slash commands: monday_email, project_status, handoff_pack, meeting_prep and rehearse_hr_session. Each ends as a draft, never sent.",
        ] },
        { note: "An assistant never sees a sealed card, not even a count of them. It cannot approve, seal, assign or send anything, and its proposals always wait for a person, even at Auto." },
        { try: "/settings#connections", label: "Open Connections" },
        { try: "/features#mcp", label: "See it on Features" },
      ],
      related: ["auto", "sealed-lane", "brief"],
    },
  ],
} as const;
