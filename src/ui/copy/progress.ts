// Words for the shared progress card (src/ui/kit/RunProgress.tsx). Kept apart from copy.ts so parallel PRs do not collide. No dashes.
export const progress = {
  stepOf: (n: number, of: number) => `Step ${n} of ${of}`,
  elapsed: (s: number) => (s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")} s`),
  usually: (s: number) => (s < 60 ? `Usually about ${s} s` : `Usually about ${Math.round(s / 60)} min`),
  slow: "Taking longer than usual. Still working.",
  cancel: "Cancel",
  cancelling: "Stopping",
  done: "Done",
  doneIn: (s: number) => (s < 1 ? "Done" : s < 60 ? `Done in ${s} s` : `Done in ${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")} s`),
  failed: "That did not finish",
  cancelled: "Stopped. Nothing was saved from this run.",
  retry: "Try again",
  dismiss: "Dismiss",
  stepsLabel: (label: string) => `${label}: steps`,
  valueText: (label: string, step: string | null, n: number, of: number, secs: number) =>
    `${label}${of > 0 ? `, step ${n} of ${of}` : ""}${step ? `, ${step}` : ""}, ${secs} seconds so far`,
  stepDone: "done",
  stepNow: "in progress",
  stepNext: "not started",
  stepFailed: "stopped here",
} as const;

/** The named runs across the app: what each card says and its steps. One place, so every run reads the same way. */
export const runs = {
  read: {
    label: "Reading the notes",
    steps: ["Pulling out action items", "Saving the meeting", "Adding to Needs your eyes"],
    note: "Each item it drafts is checked against your words before you see it.",
    noteLocal: "The built in reader pulls out action items and quotes each one.",
    cancelled: "Stopped before anything was saved. Your notes are still here.",
  },
  demo: {
    label: "Loading the demo desk",
    steps: ["Meetings and cards", "People and goal dates"],
    meeting: (n: number, of: number) => `Meeting ${n} of ${of}`,
  },
  sync: { label: (src: string) => `Checking ${src} for new meetings` },
  draftDoc: { label: (doc: string) => `Drafting the ${doc}`, steps: ["Reading the shareable board", "Writing the draft", "Checking it against the board"] },
  agent: { label: "The desk is working on it", steps: ["Reading the board", "Planning the steps"] },
  rewrite: { label: "Writing a warmer follow up" },
  emailNow: { label: "Sending the brief email" },
  slackNow: { label: "Posting the brief to Slack" },
  invite: { label: "Sending the invite", steps: ["Saving the invite", "Asking the sign in service to email it"] },
  mcpTest: { label: "Testing the connection" },
  insights: { label: "Reading the board for insights" },
  name: { label: "Saving your name" },
  title: { label: "Saving the title" },
} as const;
