// Error, not found and loading copy. Calm and specific: say what happened, that nothing was lost, and the next step.
export const errors = {
  notFound: {
    title: "Nothing here",
    body: "This page does not exist, or the link is old. Your desk is fine.",
    home: "Go to Today",
    search: "Search the desk",
    asked: "You asked for",
  },
  crash: {
    title: "This page hit a snag",
    body: "Something went wrong while showing this page. Nothing on your board was changed, and every saved card is still there.",
    retry: "Try again",
    home: "Go to Today",
    ref: (digest: string) => `Reference for the team: ${digest}`,
  },
  fatal: {
    title: "HR Initiative Desk could not load",
    body: "Something went wrong before the desk could start. Nothing on your board was changed. Reload to try again.",
    retry: "Reload",
  },
  loading: "Loading the desk",
};
