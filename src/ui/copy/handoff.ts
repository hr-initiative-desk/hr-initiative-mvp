// From the live room to Intake, and new arrivals in Needs your yes. Kept apart from copy.ts so parallel PRs do not collide.
import type { ProjectWhy } from "@/lib/handoff/suggest";

export const handoff = {
  // Suggestions in Sources
  suggestTitle: "Suggested for this meeting",
  filledTitle: "AI filled",
  filledNote: "From the notes. Change or undo either one before you read.",
  filledUsed: "From the notes, and used for this read.",
  project: "Project",
  title: "Title",
  existing: "Existing project",
  newProject: "New project",
  projectWhy: (w: ProjectWhy) => w.kind === "name" ? `the notes say "${w.word}" ${w.times === 1 ? "once" : `${w.times} times`}, like this project's name`
    : w.kind === "topic" ? `the notes are about ${w.topic}, like this project`
    : `no project fits yet, and the notes are mostly about ${w.topic}`,
  titleWhy: (topic: string | null) => (topic ? `the talk was mostly about ${topic}` : "no single topic stood out, so a plain title"),
  use: "Use",
  useProject: (name: string) => `Use ${name} as the project`,
  useTitle: (t: string) => `Use ${t} as the title`,
  undo: "Undo",
  undoProject: "Undo: clear the filled project",
  undoTitle: "Undo: put back the old title",
  dismiss: "Not now",
  privacy: "New project names are generic on purpose: everyone on the desk sees project names.",

  // The Line up run
  runTitle: "Lining up your meeting",
  runDone: (n: number) => (n === 1 ? "1 card is waiting in Needs your yes, marked New." : `${n} cards are waiting in Needs your yes, marked New.`),
  runNone: "The desk read the notes and found nothing to add.",
  runFailed: "The desk could not read the notes. They are still here. Try Read the notes again.",
  steps: ["Notes in from the room", "Project and title picked", "Reading the notes", "Added to Needs your yes"] as const,
  stepOf: (k: number, n: number) => `Step ${k} of ${n}`,
  elapsed: (s: number) => `${s} s`,
  progressLabel: "Lining up the meeting",
  reading: "Reading the notes…",
  showThem: "Show them",
  close: "Close",
  stillApprove: "You still approve every card.",

  // Room hint beside Send
  roomHint: { suggest: "The desk opens Intake on your notes.", fill: "The desk opens Intake on your notes and fills a project and title.", lineup: "Line up is on: the desk opens Intake, reads the notes and lines up the cards for your yes." },

  // Needs your yes
  newTag: "New",
  newTagHint: "Added just now. Stays marked until you leave Intake or decide on it.",
  jump: (n: number) => (n === 1 ? "1 new" : `${n} new`),
  jumpLabel: (n: number) => (n === 1 ? "Jump to the new card" : `Jump to the ${n} new cards`),
  sorted: (lineup: boolean, anyNew: boolean) =>
    `Sorted: ${anyNew ? "new first, then " : ""}${lineup ? "Ready, then " : ""}in the order the notes gave them, oldest meeting first.`,
} as const;
