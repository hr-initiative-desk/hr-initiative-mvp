// Document drafting copy. Plain, short, no dashes. Kept apart from copy.ts so parallel PRs do not collide.
import type { DocType } from "@/lib/documents/templates";

const plural = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);

export const documents = {
  title: "Documents",
  meta: (drafts: number, approved: number) => [drafts ? `${drafts} for your yes` : null, approved ? `${approved} approved` : null].filter(Boolean).join(", ") || "None yet",
  intro: "The desk drafts an offer letter or a policy acknowledgment from a card, and a weekly status report from the board. Every value shows where it came from. Anything the card does not say stays blank for you to fill. Nothing is final until you approve it.",
  empty: "No documents yet. Open a card and press Draft a document, or draft this week's status report.",
  types: { offer_letter: "Offer letter", policy_ack: "Policy acknowledgment", status_report: "Weekly status report" } as Record<DocType, string>,
  typeHint: {
    offer_letter: "From a hiring card: candidate, role, start date, manager. Pay is always typed by you.",
    policy_ack: "From a policy card: the policy name and dates. You write what changed.",
    status_report: "From the whole shareable board, in code. No AI, nothing sealed, about the work only.",
  } as Record<DocType, string>,
  draftReport: "Draft the status report",
  blanksLeft: (n: number) => (n === 1 ? "1 blank to fill" : `${n} blanks to fill`),
  draftFromCard: "Draft from a card",
  pickCard: "Card",
  pickCardNone: "Pick a card",
  pickType: "Document",
  start: "Draft it",
  open: (name: string) => `Open ${name}`,
  forCard: (title: string) => `From: ${title}`,
  fromBoard: "From the shareable board",

  drawer: {
    title: "Documents",
    offer: "Draft offer letter",
    policy: "Draft policy acknowledgment",
    none: "No documents from this card yet.",
    sealed: "Sealed cards are never used for documents.",
    sensitive: "This card's notes touch private matters, so it is not used for documents.",
  },

  status: { draft: "Draft", approved: "Approved" },
  statusHint: { draft: "Waiting for your yes. Nothing is final.", approved: "Approved by a person. Reopen it to change anything." },

  studio: {
    close: "Close document",
    fields: "Fields",
    fieldsNote: "Each value says where it came from. Hover a field to find it on the page.",
    preview: "Preview",
    writing: "Reading the card",
    by: { claude: "Filled by Claude, checked word for word", openai: "Filled by OpenAI, checked word for word", local: "Filled by the built-in reader" } as Record<string, string>,
    dropped: (n: number) => `${plural(n, "value", "values")} the AI suggested ${n === 1 ? "was" : "were"} left out because the card does not say ${n === 1 ? "it" : "them"} word for word.`,
    origin: { title: "From the card title", detail: "From the card detail", quote: "From the notes", owner: "From the card owner", due: "From the due date", project: "From the project", you: "Typed by you", blank: "Blank: not in the card" } as Record<string, string>,
    typedOnly: "Typed by you only",
    approve: "Approve",
    approveBlocked: (n: number) => `${plural(n, "required field is", "required fields are")} blank. Fill ${n === 1 ? "it" : "them"} to approve.`,
    approvedOn: (when: string) => `Approved ${when}.`,
    reopen: "Reopen as draft",
    docx: "Download .docx",
    print: "Print or save PDF",
    remove: "Delete draft",
    removeConfirm: "Press again to delete",
    refill: "Read the card again",
    legal: "Not legal advice. A person must review this letter, and the law where the person will work, before it is sent.",
    draftMark: "DRAFT",
    blank: (label: string) => `[${label}]`,
    failed: "The desk could not read the card just now. The built-in reader filled what it could.",
    refused: { sealed: "Sealed cards are never used for documents.", sensitive: "This card's notes touch private matters, so the desk will not draft from it." } as Record<string, string>,
    sentNote: "The desk never sends a document. Download or print it and send it yourself.",
  },

  report: {
    headline: "This week",
    numbers: "By the numbers",
    n: { open: "Open", inProgress: "In progress", done: "Done", late: "Past date", dueThisWeek: "Due in 7 days", noOwner: "Needs an owner", waiting: "Waiting on other work" },
    projects: "By project",
    cols: { project: "Project", open: "Open", inProgress: "In progress", done: "Done", late: "Past date" },
    late: "Past their date",
    dueThisWeek: "Due in the next 7 days",
    noOwner: "Needs an owner",
    waiting: "Waiting on other work",
    none: "None.",
    held: (n: number) => `${plural(n, "card is", "cards are")} counted above but not named, because the notes touch private matters.`,
    footer: "Built from the shareable board by the desk. Sealed work is never included. This report is about the work, not about any person.",
  },

  palette: { report: "Draft the weekly status report", reportHint: "A document built from the board", doc: "Draft a document from a card", docHint: "Offer letter or policy acknowledgment" },
} as const;
