// All UI strings live here. No em or en dashes (npm run check:dashes enforces this).
export const copy = {
  appName: "HR Initiative Desk",
  tagline: "Meeting notes in, approved action items out.",
  skipToContent: "Skip to content",
  theme: {
    toggleToDark: "Switch to dark mode",
    toggleToLight: "Switch to light mode",
    labelLight: "Light",
    labelDark: "Dark",
  },
  regions: {
    paste: {
      title: "Paste notes",
      empty: "Nothing here yet. Notes you paste will appear in this space.",
    },
    review: {
      title: "Review proposals",
      empty: "Nothing here yet. Proposed items wait here for a person to decide.",
    },
    board: {
      title: "Board",
      empty: "Nothing here yet. Approved items will land on the board.",
    },
  },
  lanes: {
    open: "Open",
    inProgress: "In progress",
    done: "Done",
    sealed: "Sealed lane",
    sealedNote: "Visible only to the creator and invited people.",
  },
  ai: {
    noAnswer: "The assistant didn't answer. Try again, or add items by hand.",
    nothingSaved: "Nothing was saved.",
    empty: "No action items found.",
    tooLong: (limit: number) => `These notes are too long to read in one go. The limit is ${limit.toLocaleString("en-US")} characters.`,
    localMode: "Reading with the built-in reader. Connect the assistant for better results.",
  },
} as const;
