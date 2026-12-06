// What's new: the dated highlights shown in the What's new dialog (rail chip and footer link). Hand picked from
// docs/CHANGELOG.md in plain words, newest day first. Add a line here when a change is worth a judge's eye. No dashes.
export const whatsNew = {
  open: "What's new",
  chip: "v0.1", // matches package.json 0.1.0; bump both together
  chipLabel: "v0.1, what's new in HR Initiative Desk",
  title: "What's new",
  lede: "Built in 48 hours for the hackathon. These are the highlights, newest first.",
  close: "Close",
  full: "Read the full changelog",
  days: [
    {
      date: "2026-12-06",
      label: "Sunday, December 6",
      items: [
        "Documents: only cards that need a policy, SOP, agreement, FAQ or checklist are listed, and every document prints your company name, asked once when you set up a desk.",
        "A Features page where every part of the desk plays as a card, with commands to try in Claude.",
        "Sprig at work: the stops on Today do the work for you, at the AI help level you picked.",
        "AI help levels: Suggest, Fill in and Auto, with an approval heat map so risky changes still wait for a person.",
        "Sprig, the folder buddy, with her own voice, a pop out window and a desktop app.",
        "Settings in sections, with usage and cost per AI job and a model picker (Claude Haiku and Sonnet, never Opus).",
        "Meetings: only HR meetings are read on their own; the rest wait on a shortlist.",
        "Projects get a status and a lead, and the demo desk resets in one press.",
      ],
    },
    {
      date: "2026-12-05",
      label: "Saturday, December 5",
      items: [
        "Projects with progress and gaps, and a picker that focuses every page on one project.",
        "Ask the desk: plain questions answered from the shareable board, never from sealed work.",
        "Accountability web on People, the card drawer, and the due radar.",
        "The desk as an MCP server, so Claude and ChatGPT can read and propose work.",
        "Follow up agent and Guide mode, with a hand that clicks through the flow for you.",
        "Documents: offer letters, policy acknowledgments and weekly status reports, drafted from a card.",
      ],
    },
    {
      date: "2026-12-04",
      label: "Friday, December 4",
      items: [
        "Paste meeting notes and the desk proposes work, each with the exact sentence it came from.",
        "A sealed lane that only the right people can see, checked on the server.",
        "Nothing reaches the board without an approval, and every change is kept in the card's history.",
        "A guest demo with no sign in, plus Settings, roles and a live meeting room.",
      ],
    },
  ],
} as const;
