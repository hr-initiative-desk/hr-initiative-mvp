// The document types the desk can draft, as data. Generic and fictional: no client names, brands or clauses tied to anyone.
// A template is a list of blocks; each block's text holds {{field}} slots. The preview, the print sheet and the .docx all render
// the same blocks, so what a person approves is exactly what downloads.
// The full documents (policy, SOP, agreement, FAQ, checklist, the offer letter and the acknowledgment) live in ./full.ts with
// their topic packs in ./topics.ts: fixed template text written by people, never by a model. The AI only fills blanks.
import { ACK, AGREEMENT, CHECKLIST, FAQ, OFFER, POLICY_FULL, SOP } from "./full";

export type DocType =
  | "policy" | "sop" | "agreement" | "faq" | "checklist" | "offer_letter" | "policy_ack"
  | "policy_update" | "announcement" | "work_brief" | "status_report";
export const DOC_TYPES: DocType[] = ["policy", "sop", "agreement", "faq", "checklist", "offer_letter", "policy_ack", "policy_update", "announcement", "work_brief", "status_report"];
/** Types drafted from one card (the status report is drafted from the whole shareable board). Which ones fit a card: ./suggest.ts. */
export const CARD_TYPES = ["policy", "sop", "agreement", "faq", "checklist", "offer_letter", "policy_ack", "policy_update", "announcement", "work_brief"] as const;
export type CardDocType = (typeof CARD_TYPES)[number];
/** The documents a card is ever offered: things people read, follow or sign. A memo, an announcement or a brief is a message, so
 *  those three are no longer offered (Mo, Dec 6); drafts already kept in a browser still open, print and download. */
export const OFFERED = ["policy", "sop", "agreement", "faq", "checklist", "offer_letter", "policy_ack"] as const satisfies readonly CardDocType[];
export type OfferedDoc = (typeof OFFERED)[number];

/** Where a value may come from. "you" is typed by a person; the rest are the card's own fields. */
export type SourceKey = "title" | "detail" | "quote" | "owner" | "due" | "project";
export const SOURCE_KEYS: SourceKey[] = ["title", "detail", "quote", "owner", "due", "project"];

export type FieldDef = {
  key: string;
  label: string;
  /** Approve stays off until every required field has a value. */
  required: boolean;
  /** Sources the AI (or the built-in filler) may cite for this field. Empty: a person always types it, the AI never fills it. */
  from: SourceKey[];
  /** Shown under the field. */
  hint?: string;
  /** "date": a value cited from the card's due date is shown as a long date. */
  kind?: "text" | "date" | "long";
  /** Remembered in this browser after a person types it once (the company name). */
  remember?: boolean;
  /** A word that must appear just before the value in the card (within 40 characters), so a date or name is only taken when the
   *  card says what it is: "by Dec 11" alone is when the work is due, not when a candidate must reply. */
  cue?: RegExp;
  /** Required only when no topic pack fits the card (the generic sections print it); hidden when one does. */
  core?: boolean;
};

/** Optional fields drop their block when blank (a "when" block), and a plain block takes its place (an "unless" block), so an
 *  approved document never prints a placeholder for something optional. Required fields always show their slot. */
export type Cond = { when?: string; unless?: string };
export type Block =
  | ({ kind: "title" | "subtitle" | "meta" | "note"; text: string } & Cond)
  /** A section heading; num numbers it (1, 2, 3) in reading order. */
  | ({ kind: "h"; text: string; num?: boolean } & Cond)
  /** A paragraph; a lead makes it a numbered clause inside a numbered section ("2.3  Receipts. text"). */
  | ({ kind: "p"; text: string; lead?: string } & Cond)
  | ({ kind: "ul"; items: string[]; ordered?: boolean } & Cond)
  /** Boxes to tick on paper. */
  | ({ kind: "checks"; items: string[] } & Cond)
  /** The label and value table under the title (document number, owner, effective date). */
  | ({ kind: "facts"; rows: ({ label: string; text: string } & Cond)[] } & Cond)
  | ({ kind: "grid"; head: string[]; rows: string[][] } & Cond)
  | ({ kind: "notice"; title: string; text: string } & Cond)
  | ({ kind: "qa"; q: string; a: string } & Cond)
  /** One numbered step, or one box to tick, per line a person typed into a long field. */
  | { kind: "lines"; field: string; check?: boolean }
  /** Ruled lines to write on. */
  | { kind: "rule"; count: number }
  /** A new page in print and in the .docx, a page line on screen. */
  | { kind: "break" }
  /** Where the topic pack's sections go (./topics.ts), or the template's own generic ones when no topic fits the card. */
  | { kind: "topic"; slot: string }
  | { kind: "sign"; lines: string[] }
  | { kind: "sign2"; cols: { head: string; lines: string[] }[] };

/** vars are words the text uses as {{@name}}: a topic pack sets them ("travel and business expenses"), else these defaults. */
export type Template = {
  type: DocType; name: string; fields: FieldDef[]; blocks: Block[]; legal: boolean;
  vars?: Record<string, string>; generic?: Record<string, Block[]>;
};

// The three below copy one phrase of the card's own detail or notes into "what changes" / "the details" / "background", word for
// word (the grounding check holds it to that, like every other value). The desk never summarizes or rewrites the work.
const COPIED = "Copied word for word from the card's detail or notes. Edit it into your own words before you approve.";
const AUDIENCE: FieldDef = { key: "audience", label: "Who it is for", required: false, from: ["quote", "detail", "title"], hint: "For example all managers." };

const UPDATE: Template = {
  type: "policy_update",
  name: "Policy update memo",
  legal: false,
  fields: [
    { key: "section", label: "Section or policy", required: true, from: ["title", "quote", "detail", "project"] },
    { key: "change", label: "What changes", required: true, from: ["detail", "quote"], kind: "long", hint: COPIED },
    AUDIENCE,
    { key: "effective_date", label: "Effective date", required: false, from: ["quote", "detail"], kind: "date", cue: /\b(effective|takes effect|starts? applying|in force)/i },
    { key: "target", label: "Update finished by", required: false, from: ["due"], kind: "date", hint: "The card's due date." },
    { key: "owner", label: "From", required: true, from: ["owner"] },
    { key: "company", label: "Company name", required: true, from: [], remember: true, hint: "Typed once, then remembered in this browser." },
  ],
  blocks: [
    { kind: "meta", text: "{{company}}  |  {{today}}" },
    { kind: "title", text: "Update: {{section}}" },
    { kind: "p", text: "To: {{audience}}", when: "audience" },
    { kind: "p", text: "From: {{owner}}" },
    { kind: "h", text: "What changes" },
    { kind: "p", text: "{{change}}" },
    { kind: "p", text: "Effective date: {{effective_date}}.", when: "effective_date" },
    { kind: "p", text: "The updated section will be ready by {{target}}.", when: "target" },
    { kind: "h", text: "What to do" },
    { kind: "p", text: "Read the updated {{section}} when it is shared. If anything is unclear, ask {{owner}}." },
  ],
};

const ANNOUNCE: Template = {
  type: "announcement",
  name: "Team announcement",
  legal: false,
  fields: [
    { key: "headline", label: "Headline", required: true, from: ["title"] },
    { key: "what", label: "The details", required: true, from: ["detail", "quote"], kind: "long", hint: COPIED },
    AUDIENCE,
    { key: "act_by", label: "Act by", required: false, from: ["quote", "detail"], kind: "date", cue: /\b(by|before|deadline|until|closes?)\s*$/i },
    { key: "contact", label: "Questions go to", required: true, from: ["owner"] },
    { key: "company", label: "Company name", required: true, from: [], remember: true, hint: "Typed once, then remembered in this browser." },
  ],
  blocks: [
    { kind: "meta", text: "{{company}}  |  {{today}}" },
    { kind: "title", text: "{{headline}}" },
    { kind: "p", text: "To: {{audience}}", when: "audience" },
    { kind: "h", text: "What you need to know" },
    { kind: "p", text: "{{what}}" },
    { kind: "p", text: "Please act by {{act_by}}.", when: "act_by" },
    { kind: "p", text: "Questions go to {{contact}}." },
  ],
};

const BRIEF: Template = {
  type: "work_brief",
  name: "One page brief",
  legal: false,
  fields: [
    { key: "work", label: "The work", required: true, from: ["title"] },
    { key: "project", label: "Project", required: false, from: ["project"] },
    { key: "owner", label: "Owner", required: true, from: ["owner"] },
    { key: "due", label: "Due date", required: false, from: ["due"], kind: "date" },
    { key: "context", label: "Background", required: true, from: ["detail", "quote"], kind: "long", hint: COPIED },
    { key: "next", label: "Next step", required: false, from: [], kind: "long", hint: "Typed by you." },
  ],
  blocks: [
    { kind: "meta", text: "{{today}}" },
    { kind: "title", text: "Brief: {{work}}" },
    { kind: "p", text: "Project: {{project}}.", when: "project" },
    { kind: "p", text: "Owner: {{owner}}." },
    { kind: "p", text: "Due: {{due}}.", when: "due" },
    { kind: "h", text: "Background" },
    { kind: "p", text: "{{context}}" },
    { kind: "h", text: "Next step" },
    { kind: "p", text: "{{next}}", when: "next" },
    { kind: "p", text: "To be agreed with {{owner}}.", unless: "next" },
    { kind: "note", text: "Drafted from one card on the shared board. It is about the work, not about any person." },
  ],
};

const REPORT: Template = {
  type: "status_report",
  name: "Weekly status report",
  legal: false,
  fields: [
    { key: "prepared_by", label: "Prepared by", required: false, from: [] },
    { key: "company", label: "Company name", required: false, from: [], remember: true },
  ],
  // The report body is built from the board (see report.ts); these blocks frame it.
  blocks: [
    { kind: "meta", text: "{{company}}  |  Week of {{today}}  |  Prepared by {{prepared_by}}" },
    { kind: "title", text: "Weekly status report" },
  ],
};

export const TEMPLATES: Record<DocType, Template> = {
  policy: POLICY_FULL, sop: SOP, agreement: AGREEMENT, faq: FAQ, checklist: CHECKLIST, offer_letter: OFFER, policy_ack: ACK,
  policy_update: UPDATE, announcement: ANNOUNCE, work_brief: BRIEF, status_report: REPORT,
};
export const LEGAL_NOTE = "Not legal advice. A person must review this letter, and the law where the person will work, before it is sent.";

/** Fields the AI is allowed to fill for a type (a field with no sources is always typed by a person). */
export const aiFields = (t: DocType) => TEMPLATES[t].fields.filter((f) => f.from.length > 0);

const SLOT = /\{\{(@?\w+)\}\}/g;
export type Piece = { text: string } | { field: string };
/** Splits block text into plain text and field slots, for any renderer. */
export function pieces(text: string): Piece[] {
  const out: Piece[] = [];
  let at = 0;
  for (const m of text.matchAll(SLOT)) {
    if (m.index! > at) out.push({ text: text.slice(at, m.index) });
    out.push({ field: m[1] });
    at = m.index! + m[0].length;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}
