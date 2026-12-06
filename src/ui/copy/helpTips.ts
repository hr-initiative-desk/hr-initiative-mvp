// In-app helper tips: the small "?" beside a complex control that opens a short how-to with steps and a link to its
// full guide on /guides. Kept apart from copy.ts so parallel PRs do not collide on one file.
// Every `guide` is an article id in src/ui/copy/guides.ts (a unit test checks they exist).

export type TipKey = "aiHelp" | "sprigDaily" | "sprigApp" | "sealed" | "resetDemo" | "models" | "needsYes" | "followups" | "documents" | "clearSourced";
export type Tip = { title: string; body: string; steps: readonly string[]; guide: string };

export const helpTips = {
  open: (title: string) => `How it works: ${title}`,
  readGuide: "Read the full guide",
  stepsLabel: "Steps",
  tips: {
    aiHelp: {
      title: "AI help",
      body: "Sets how much the desk does before you look. Risky work waits for you at every level.",
      steps: [
        "Suggest: the desk suggests owners. You press every yes.",
        "Fill in: blank owners and dates get filled, marked AI filled, each with Undo.",
        "Auto: complete, safe cards land after an 8 second hold you can Stop, with the owners and dates it filled.",
        "Sealed, one-person, flagged and other-app cards always wait, even at Auto.",
      ],
      guide: "ai-help-levels",
    },
    sprigDaily: {
      title: "Sprig daily",
      body: "Sprig walks you through today's top tasks, one at a time, and talks you through each.",
      steps: [
        "Turn the switch on. The chip says On, Talking or Paused.",
        "Press Today's list to see what she found.",
        "She points at each step. Press it yourself, or let her at Auto.",
        "Sealed cards are pointed at, never opened or read aloud.",
      ],
      guide: "sprig-daily",
    },
    sprigApp: {
      title: "Sprig as an app",
      body: "Keep Sprig over your other windows, with counts only, never card words.",
      steps: [
        "Pop out Sprig (Chrome or Edge) floats her in a small window on top.",
        "Open as an app goes to /sprig. Use your browser's Install button to keep her in the dock.",
        "Click Sprig for today's counts, or drop in notes for the desk to read.",
        "Anything she reads still goes through Intake and your AI help level.",
      ],
      guide: "sprig-app",
    },
    sealed: {
      title: "The sealed lane",
      body: "Work about one person's pay, leave, health, discipline or an investigation lands here, sealed.",
      steps: [
        "The safety net seals sensitive notes as they are read. You can also press Seal.",
        "Only the creator, and people they share with, can open a sealed card.",
        "Sealed cards never go into an AI summary, a spoken line, an email or Slack.",
        "Every sealed proposal waits for a person, one at a time, at every AI help level.",
      ],
      guide: "sealed-lane",
    },
    resetDemo: {
      title: "Reset demo",
      body: "Brings back the fresh demo desk: 4 projects, 13 cards and 4 proposals waiting, dated from today.",
      steps: [
        "Press Reset demo. The desk you were trying is cleared in this browser.",
        "The four demo proposals wait in Needs your yes at every AI help level.",
        "Everyone in it is fictional, so try anything: approve, seal, move, undo.",
      ],
      guide: "demo-reset",
    },
    models: {
      title: "AI models",
      body: "Pick which Claude model does each AI job. Picks stay in this browser.",
      steps: [
        "Each row is one job: reading notes, the desk agent, follow-ups, documents, tidying dictation.",
        "Choose a model. The line below shows about what one call costs.",
        "Back to defaults puts every job on the recommended model again.",
        "Guests see the picker but cannot change it.",
      ],
      guide: "ai-models",
    },
    needsYes: {
      title: "Needs your yes",
      body: "Every to-do the desk read from your notes waits here before it reaches the board.",
      steps: [
        "Check the owner, the date and the quote from the notes.",
        "Change anything that is wrong, then press Approve.",
        "Ready cards can go together with Approve all. Sealed ones go one at a time.",
        "Approved cards land on Work. Undo is in each card's history.",
      ],
      guide: "intake",
    },
    followups: {
      title: "Follow-ups",
      body: "Kind nudges for late or soon-due work, drafted from the notes. Nothing sends by itself.",
      steps: [
        "Pick a tone (Warm, Brief or Formal) and Email or Chat.",
        "Read the draft. It quotes the notes and goes to the card owner only.",
        "Approve it, or Approve all. Then Copy or Open in mail yourself.",
      ],
      guide: "followups",
    },
    documents: {
      title: "Documents",
      body: "Drafts a full document from a card that really needs one: a policy, an SOP, an agreement, an FAQ, a checklist or an offer letter.",
      steps: [
        "In Documents on Today, pick a card. Only cards whose work is a document are listed, grouped by type.",
        "Pick from the types that fit this card, best first.",
        "The AI fills only blanks it can quote from the card. Pay and the other party are typed by you.",
        "Fill what is left, then approve it. Nothing is final until you do.",
      ],
      guide: "documents",
    },
    clearSourced: {
      title: "Reject proposals from meetings",
      body: "Rejects every open proposal your meeting sources brought in, in one go. Nothing is deleted.",
      steps: [
        "A proposal is a to-do the desk read from a synced meeting. It waits in Needs your yes.",
        "Press the button, then Yes, reject them. Approved cards on the board stay.",
        "Changed your mind? Press Undo right away on the note that follows and they come back.",
        "To set meetings aside before they are read, tick them and press Not now instead.",
      ],
      guide: "meeting-sources",
    },
  } satisfies Record<TipKey, Tip>,
} as const;
