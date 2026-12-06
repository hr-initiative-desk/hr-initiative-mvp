// Privacy, Terms and Feedback copy. Read only by the legal pages, so it lives apart from the main strings (D483 pattern).
// Written to match what the app really does today; if a data flow changes, change it here in the same PR.
export const REPO = "https://github.com/hr-initiative-desk/hr-initiative-mvp";
export const legal = {
  updated: "December 5, 2026",
  back: "Back to the desk",
  nav: { about: "About", privacy: "Privacy", terms: "Terms", feedback: "Feedback", label: "About this demo" },
  privacy: {
    title: "Privacy",
    lede: "HR Initiative Desk is a hackathon demo. This page says plainly where your words go. The short version: sealed work stays sealed, the demo data is fictional, and nothing here scores or ranks a person.",
    sections: [
      { h: "Please use fictional data", p: ["This is a demo built in 48 hours. Do not type real employee information into it. The sample desk, the meetings and every name in them are made up."] },
      { h: "What stays in your browser", p: ["In the guest demo, your desk (meetings, proposals, cards and history) lives in your browser's local storage on your own device. Pressing Reset demo clears it. We run no database for guests."] },
      { h: "What leaves your browser, and where it goes", ul: [
        "Notes you press Read the notes on go to our server, then to the AI reader: OpenAI on the live site (or Claude, if switched on), or the free built-in reader that never leaves our server.",
        "The Desk agent sends the shareable cards on your board (title, owner, due date, project) to the same AI reader. Sealed cards are never sent, and anything that trips the sensitivity check is dropped on the server too.",
        "When the desk speaks, the text of an answer or the Monday brief goes to ElevenLabs to be turned into audio. Only shareable work is ever read aloud. Without a voice key, your browser's own voice speaks and nothing is sent.",
        "When you ask by voice, your browser's speech service listens. In Chrome that is Google's service. Your audio does not pass through our server.",
        "Signed in, your desk is stored in Convex and sign-in is handled by Clerk. The live room uses LiveKit for audio between teammates.",
        "If a desk owner turns on the Monday brief email in Settings, the brief (shareable cards only, never sealed work) goes every Monday through Resend, our email service, to the one address that owner typed. The email has a link that turns it off.",
        "If a desk owner connects Slack in Settings, the same brief is posted every Monday to the one channel whose webhook link they pasted. The link stays on our server and is never shown again.",
        "Hosting is on Vercel, which keeps ordinary request logs.",
      ] },
      { h: "The sealed lane", p: ["Anything about one employee's pay, leave, health, discipline or an investigation is sealed. Sealed items are readable only by their creator and the people they invite. They are kept out of the board, the Monday brief, Ask the desk, the agent, the AI summaries and the desk's voice. The check happens where the data is read, not just on screen. A keyword check is a safety net, not a guarantee, so a person approves every sealed proposal and every proposal about one person before it reaches the board."] },
      { h: "What this app never does", ul: ["It never gives a person a score, a rating or a rank.", "It never recommends action on an individual employee.", "It never sends a message or changes a card without a person's yes. The only things it sends on a schedule are the Monday brief email and Slack post, and only after a desk owner turns them on.", "It never sells your data or shows ads."] },
      { h: "Cookies and tracking", p: ["We set no advertising or analytics cookies. Clerk sets the cookies it needs to keep you signed in. The theme and tour choices are saved in local storage."] },
      { h: "Keeping and deleting", p: ["Guests: Reset demo clears everything on your device. Signed in: an owner can press Reset demo in Settings, which archives the old desk and opens a fresh one. To have a signed-in desk fully removed after the hackathon, open an issue on the project's GitHub page or contact the team."] },
    ],
  },
  terms: {
    title: "Terms",
    lede: "Plain terms for a hackathon demo. By using it you agree to these.",
    sections: [
      { h: "A demo, not a product", p: ["HR Initiative Desk was built for a hackathon. It is provided as is, with no promise that it is always on, accurate or free of bugs, and it may change or disappear without notice."] },
      { h: "Not legal or HR advice", p: ["The desk reads notes and proposes action items. Those are suggestions for a person to review, not advice. You are responsible for what you approve, send or decide. For employment decisions, use your own judgment and qualified counsel."] },
      { h: "Your content", p: ["Keep notes fictional. You are responsible for anything you enter. You keep ownership of your content, and you let the demo process it only to run the features described in the Privacy page."] },
      { h: "Fair use", p: ["Do not try to break the demo, read other people's desks, overload the AI or voice features, or use it to harass anyone. Features have rate limits to protect the project's spending."] },
      { h: "Open source", p: ["The code is open source under the MIT license. See the repository for the license text and the full source."] },
      { h: "Questions", p: ["Open an issue on the project's GitHub page, or use the Feedback link at the bottom of any page."] },
    ],
  },
  feedback: {
    title: "Feedback",
    lede: "Found a bug, or have an idea that would make this better? Tell us. This opens a pre-filled note on the project's public GitHub page, so please do not include anything private or sealed.",
    types: { bug: "Something is broken", idea: "An idea", other: "Something else" },
    typeLabel: "What kind of feedback",
    subject: "Title",
    subjectHint: "One line",
    detail: "What happened, or what you would like",
    detailHint: "What you did, what you expected, what you saw",
    submit: "Open on GitHub",
    needBoth: "Add a title and a few words about it first.",
    publicNote: "GitHub issues are public. Use fictional examples only.",
    opened: "Opened in a new tab. Thank you.",
    close: "Close feedback",
  },
} as const;
