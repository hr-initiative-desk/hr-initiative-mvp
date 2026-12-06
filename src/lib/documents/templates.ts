// The document types the desk can draft, as data. Generic and fictional: no client names, brands or clauses tied to anyone.
// A template is a list of blocks; each block's text holds {{field}} slots. The preview, the print sheet and the .docx all render
// the same blocks, so what a person approves is exactly what downloads.

export type DocType = "offer_letter" | "policy_ack" | "policy_update" | "announcement" | "work_brief" | "status_report";
export const DOC_TYPES: DocType[] = ["offer_letter", "policy_ack", "policy_update", "announcement", "work_brief", "status_report"];
/** Types drafted from one card. The status report is drafted from the whole shareable board. Which ones fit a card: ./suggest.ts. */
export const CARD_TYPES = ["offer_letter", "policy_ack", "policy_update", "announcement", "work_brief"] as const;
export type CardDocType = (typeof CARD_TYPES)[number];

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
};

export type Block =
  | { kind: "title"; text: string }
  | { kind: "meta"; text: string }
  | { kind: "p"; text: string; when?: string; unless?: string }
  | { kind: "h"; text: string }
  | { kind: "sign"; lines: string[] }
  | { kind: "note"; text: string };

/** Optional fields drop their sentence when blank (a "when" block), and a plain sentence takes its place (an "unless" block),
 *  so an approved letter never prints a placeholder for something optional. Required fields always show their slot. */
export type Template = { type: DocType; name: string; fields: FieldDef[]; blocks: Block[]; legal: boolean };

const OFFER: Template = {
  type: "offer_letter",
  name: "Offer letter",
  legal: true,
  fields: [
    { key: "candidate", label: "Candidate name", required: true, from: ["title", "quote", "detail"] },
    { key: "role", label: "Role title", required: true, from: ["title", "quote", "detail"] },
    { key: "start_date", label: "Start date", required: true, from: ["quote", "detail", "title"], kind: "date", cue: /\b(start|first day|begin|join)/i },
    { key: "manager", label: "Reports to", required: true, from: ["quote", "detail", "title"], cue: /\b(report|manager|managed by|under)/i },
    { key: "location", label: "Work location", required: false, from: ["quote", "detail", "title"] },
    { key: "employment_type", label: "Employment type", required: false, from: ["quote", "detail", "title"], hint: "For example full time or part time." },
    { key: "pay", label: "Pay", required: true, from: [], hint: "Always typed by you. The desk never reads pay from the board, and sealed cards are never used." },
    { key: "respond_by", label: "Reply by", required: false, from: ["quote", "detail"], kind: "date", cue: /\b(respond|reply|accept|answer|return|decide|decision)/i },
    { key: "company", label: "Company name", required: true, from: [], remember: true, hint: "Typed once, then remembered in this browser." },
    { key: "sender", label: "Signed by", required: true, from: ["owner", "quote"] },
  ],
  blocks: [
    { kind: "meta", text: "{{today}}" },
    { kind: "title", text: "Offer of employment" },
    { kind: "p", text: "Dear {{candidate}}," },
    { kind: "p", text: "We are pleased to offer you the role of {{role}} at {{company}}. You will report to {{manager}}, and your first day will be {{start_date}}." },
    { kind: "h", text: "The details" },
    { kind: "p", text: "Pay: {{pay}}." },
    { kind: "p", text: "Employment type: {{employment_type}}.", when: "employment_type" },
    { kind: "p", text: "Work location: {{location}}.", when: "location" },
    { kind: "p", text: "This offer depends on the standard checks for this role, completed as the law allows. Nothing in this letter promises employment for a fixed term." },
    { kind: "p", text: "To accept, please sign below and return this letter by {{respond_by}}. We look forward to working with you.", when: "respond_by" },
    { kind: "p", text: "To accept, please sign below and return this letter. We look forward to working with you.", unless: "respond_by" },
    { kind: "p", text: "Sincerely,\n{{sender}}\nfor {{company}}" },
    { kind: "sign", lines: ["Accepted by", "Signature", "Date"] },
  ],
};

const POLICY: Template = {
  type: "policy_ack",
  name: "Policy acknowledgment",
  legal: false,
  fields: [
    { key: "policy", label: "Policy name", required: true, from: ["title", "quote", "detail", "project"] },
    { key: "effective_date", label: "Effective date", required: false, from: ["quote", "detail"], kind: "date", cue: /\b(effective|takes effect|starts? applying|in force)/i },
    { key: "ack_by", label: "Sign by", required: false, from: ["quote", "detail"], kind: "date", cue: /\b(acknowledg|sign)/i },
    { key: "contact", label: "Questions go to", required: false, from: ["quote", "detail"], cue: /\b(question|contact|ask)/i },
    { key: "summary", label: "What changed, in your words", required: true, from: [], kind: "long", hint: "Typed by you. The desk does not summarize a policy it has not read." },
    { key: "company", label: "Company name", required: true, from: [], remember: true, hint: "Typed once, then remembered in this browser." },
  ],
  blocks: [
    { kind: "meta", text: "{{company}}  |  {{today}}" },
    { kind: "title", text: "Acknowledgment: {{policy}}" },
    { kind: "p", text: "Effective date: {{effective_date}}.", when: "effective_date" },
    { kind: "p", text: "Please read the {{policy}} and sign below by {{ack_by}}.", when: "ack_by" },
    { kind: "p", text: "Please read the {{policy}} and sign below.", unless: "ack_by" },
    { kind: "h", text: "What changed" },
    { kind: "p", text: "{{summary}}" },
    { kind: "h", text: "Acknowledgment" },
    { kind: "p", text: "I confirm that I received the {{policy}}, that I have read it, and that I know where to find it." },
    { kind: "p", text: "If I have questions, I will ask {{contact}}.", when: "contact" },
    { kind: "sign", lines: ["Employee name", "Signature", "Date"] },
  ],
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
  offer_letter: OFFER, policy_ack: POLICY, policy_update: UPDATE, announcement: ANNOUNCE, work_brief: BRIEF, status_report: REPORT,
};
export const LEGAL_NOTE = "Not legal advice. A person must review this letter, and the law where the person will work, before it is sent.";

/** Fields the AI is allowed to fill for a type (a field with no sources is always typed by a person). */
export const aiFields = (t: DocType) => TEMPLATES[t].fields.filter((f) => f.from.length > 0);

const SLOT = /\{\{(\w+)\}\}/g;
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
