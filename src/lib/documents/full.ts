// The full documents a card can be drafted into: a policy, an SOP, a confidentiality agreement, an FAQ, a checklist, an offer letter
// and a policy acknowledgment. One to nine pages each, laid out like documents people sign and keep: a title block, a facts table,
// numbered sections and clauses, roles, a revision history and signature blocks.
// Every sentence here is fixed template text written by people. The AI never writes a sentence: it only finds values for the
// {{slots}}, copied word for word from the card (./fill.ts). Topic packs (./topics.ts) swap in sections written for one subject.
// Structure follows common HR document practice (purpose, scope, definitions, numbered rules, roles, exceptions, review cadence,
// revision history, acknowledgment). Generic and fictional: no client names, brands or clauses tied to anyone.
import type { Block, FieldDef, Template } from "./templates";

const COPIED = "Copied word for word from the card's detail or notes. Edit it into your own words before you approve.";
const DATE_CUE = /\b(effective|takes effect|starts? applying|in force)/i;
const COMPANY: FieldDef = { key: "company", label: "Company name", required: true, from: [], remember: true, hint: "Comes from Settings, where a desk owner sets it once." };
const DOC_NO: FieldDef = { key: "doc_no", label: "Document number", required: false, from: [], hint: "Your own numbering, for example HR-POL-014. Typed by you." };
const APPROVER: FieldDef = { key: "approver", label: "Approved by", required: false, from: [], hint: "The person who signs it off. Typed by you." };
const EFFECTIVE: FieldDef = { key: "effective_date", label: "Effective date", required: false, from: ["quote", "detail"], kind: "date", cue: DATE_CUE };
const APPLIES: FieldDef = { key: "audience", label: "Applies to", required: false, from: ["quote", "detail", "title"], hint: "For example all managers." };
const CONTEXT: FieldDef = { key: "context", label: "Background", required: false, from: ["detail", "quote"], kind: "long", hint: COPIED };

/** The facts table rows most documents share, after their own first rows. */
const factsTail = (ownerLabel: string): ({ label: string; text: string; when?: string; unless?: string })[] => [
  { label: "Document number", text: "{{doc_no}}", when: "doc_no" },
  { label: "Version", text: "1.0" },
  { label: "Effective date", text: "{{effective_date}}", when: "effective_date" },
  { label: "Effective date", text: "The date it is approved", unless: "effective_date" },
  { label: ownerLabel, text: "{{owner}}" },
  { label: "Approved by", text: "{{approver}}", when: "approver" },
  { label: "Review", text: "Every 12 months, or sooner when the law or the work changes" },
];

const history: Block[] = [
  { kind: "h", text: "Revision history" },
  { kind: "grid", head: ["Version", "Date", "What changed", "By"], rows: [["1.0", "{{today}}", "First issue", "{{owner}}"]] },
];

/* ---------- Policy ---------- */
export const POLICY_FULL: Template = {
  type: "policy",
  name: "Policy",
  legal: true,
  vars: { subject: "{{policy}}" },
  fields: [
    { key: "policy", label: "Policy name", required: true, from: ["title", "quote", "detail", "project"] },
    APPLIES,
    EFFECTIVE,
    { key: "owner", label: "Policy owner", required: true, from: ["owner"] },
    APPROVER,
    DOC_NO,
    CONTEXT,
    { key: "rule", label: "The rule, in your words", required: true, from: [], kind: "long", core: true, hint: "What people must do, by when, and what they must not do. Typed by you; the desk does not write a policy it has not read." },
    COMPANY,
  ],
  generic: {
    terms: [],
    rules: [
      { kind: "p", lead: "The standard", text: "{{rule}}" },
      { kind: "p", lead: "Asking first", text: "When it is not clear whether something is allowed under this policy, ask before acting, not after. A quick question to a manager or to {{owner}} is always the right first step." },
      { kind: "p", lead: "Applying it fairly", text: "Managers apply this policy the same way for everyone in the same situation, and write down the reason for any decision that departs from the usual answer." },
    ],
    related: [{ kind: "ul", items: ["The employee handbook", "Any procedure (SOP) that puts this policy into practice", "The acknowledgment form for this policy"] }],
  },
  blocks: [
    { kind: "title", text: "{{policy}}" },
    { kind: "subtitle", text: "Policy" },
    { kind: "facts", rows: [{ label: "Company", text: "{{company}}" }, ...factsTail("Policy owner"), { label: "Applies to", text: "{{audience}}", when: "audience" }] },

    { kind: "h", num: true, text: "Purpose" },
    { kind: "p", text: "This policy sets out how {{company}} handles {{@subject}}. It gives everyone the same rules, says who decides what, and explains where to take a question. It is written to be read in one sitting and kept as the single source of truth on the subject." },
    { kind: "p", text: "Background from the work: {{context}}.", when: "context" },

    { kind: "h", num: true, text: "Scope" },
    { kind: "p", text: "This policy applies to {{audience}} at {{company}}.", when: "audience" },
    { kind: "p", text: "This policy applies to every employee of {{company}}, full time, part time and temporary, and to contractors where their agreement says so.", unless: "audience" },
    { kind: "p", text: "It does not replace an employment contract, a collective agreement or the law. Where one of those gives a person more, that wins, and {{owner}} updates this policy to match." },

    { kind: "h", num: true, text: "Definitions" },
    { kind: "ul", items: [
      "Employee: anyone employed by {{company}}, whatever their schedule.",
      "Manager: the person an employee reports to day to day.",
      "Policy owner: {{owner}}, who keeps this policy current and answers questions about it.",
      "People team: the team that runs HR and people operations at {{company}}.",
    ] },
    { kind: "topic", slot: "terms" },

    { kind: "h", num: true, text: "Policy" },
    { kind: "topic", slot: "rules" },

    { kind: "h", num: true, text: "Roles and responsibilities" },
    { kind: "grid", head: ["Who", "What they do"], rows: [
      ["Employees", "Read this policy, follow it, and ask when something is unclear."],
      ["Managers", "Explain the policy to their team, approve what it asks them to approve, and apply it consistently."],
      ["Policy owner ({{owner}})", "Keeps the policy current, answers questions, and decides on exceptions with the approver."],
      ["People team", "Publishes the policy, collects acknowledgments, and keeps the records."],
    ] },

    { kind: "h", num: true, text: "Exceptions" },
    { kind: "p", text: "An exception is a decision to do something this policy does not allow, for a good reason, once. Ask for it in writing before the fact, with the reason and how long it should last. {{owner}} decides, with the approver where the exception carries cost or risk, and the answer is kept with the request." },
    { kind: "p", text: "An exception granted to one person is not a change to the policy. If the same exception keeps coming up, the policy owner proposes a change instead." },

    { kind: "h", num: true, text: "Following this policy" },
    { kind: "p", text: "Most mistakes under a policy like this are honest ones and are fixed with a conversation. Repeated or deliberate breaches are handled under {{company}}'s usual conduct process, fairly and in proportion to what happened." },
    { kind: "p", text: "Nobody will be treated worse for asking a question about this policy, for raising a concern in good faith, or for reporting a possible breach." },

    { kind: "h", num: true, text: "Records and privacy" },
    { kind: "p", text: "Records made under this policy are kept only as long as they are needed for the purpose they were made for, and only the people who need them can see them. Personal details are never shared in group channels or on shared boards." },

    { kind: "h", num: true, text: "Questions and review" },
    { kind: "p", text: "Questions go to {{owner}}. This policy is reviewed every 12 months, and sooner when the law, the business or the way the work is done changes. Each change is recorded in the revision history and announced before it takes effect." },

    { kind: "break" },
    ...history,
    { kind: "h", text: "Related documents" },
    { kind: "topic", slot: "related" },
    { kind: "h", text: "Acknowledgment" },
    { kind: "p", text: "I confirm that I have received and read the {{policy}} policy, that I understand it, and that I know where to find it and who to ask." },
    { kind: "sign2", cols: [{ head: "Employee", lines: ["Signature", "Printed name", "Date"] }, { head: "For the company", lines: ["Signature", "Printed name", "Date"] }] },
  ],
};

/* ---------- Standard operating procedure ---------- */
export const SOP: Template = {
  type: "sop",
  name: "Standard operating procedure",
  legal: true,
  vars: { subject: "{{process}}", scope: "the work from the first request to the last record" },
  fields: [
    { key: "process", label: "Procedure name", required: true, from: ["title", "quote", "detail", "project"] },
    { key: "owner", label: "Process owner", required: true, from: ["owner"] },
    { ...APPLIES, label: "Used by" },
    EFFECTIVE,
    APPROVER,
    DOC_NO,
    CONTEXT,
    { key: "steps", label: "The steps, one per line", required: true, from: [], kind: "long", core: true, hint: "Typed by you. Each line becomes a numbered step." },
    COMPANY,
  ],
  generic: {
    roles: [{ kind: "grid", head: ["Role", "Responsible for"], rows: [
      ["Process owner ({{owner}})", "Keeps this procedure current, trains new people on it, and decides when a step can be skipped."],
      ["The person doing the work", "Follows the steps in order, records each one, and raises problems the same day."],
      ["Manager", "Makes sure the work has an owner and the time to do it properly."],
    ] }],
    inputs: [{ kind: "ul", items: ["The request, with who asked and by when", "Access to the systems the steps name", "The templates and forms listed under Related documents"] }],
    steps: [{ kind: "lines", field: "steps" }],
    checks: [{ kind: "checks", items: ["Every step is done in order, or the reason for skipping it is written down", "Dates promised to anyone outside the team are met", "The record of the work is saved where the team can find it", "The person who asked has been told it is done"] }],
    issues: [{ kind: "grid", head: ["If", "Then"], rows: [
      ["A step cannot be finished on time", "Tell {{owner}} the same day, with the new date."],
      ["Something does not fit these steps", "Stop, ask {{owner}}, and note the answer so the next version covers it."],
      ["A mistake has reached someone outside the team", "Tell {{owner}} at once. Fix it first, then write down what changed."],
    ] }],
    related: [{ kind: "ul", items: ["The policy this procedure puts into practice", "Templates and forms used in the steps"] }],
  },
  blocks: [
    { kind: "title", text: "{{process}}" },
    { kind: "subtitle", text: "Standard operating procedure" },
    { kind: "facts", rows: [{ label: "Company", text: "{{company}}" }, ...factsTail("Process owner"), { label: "Used by", text: "{{audience}}", when: "audience" }] },
    { kind: "notice", title: "Before you start", text: "Read the whole procedure once before the first run. Do the steps in order. If a step cannot be done, stop and tell {{owner}} the same day rather than skipping it." },

    { kind: "h", num: true, text: "Purpose" },
    { kind: "p", text: "This procedure explains, step by step, how {{company}} runs {{@subject}}, so the work is done the same way every time, by anyone who picks it up, and nothing depends on one person's memory." },
    { kind: "p", text: "Background from the work: {{context}}.", when: "context" },

    { kind: "h", num: true, text: "Scope" },
    { kind: "p", text: "It covers {{@scope}}. It is used by {{audience}}.", when: "audience" },
    { kind: "p", text: "It covers {{@scope}}.", unless: "audience" },

    { kind: "h", num: true, text: "Roles" },
    { kind: "topic", slot: "roles" },

    { kind: "h", num: true, text: "What you need" },
    { kind: "topic", slot: "inputs" },

    { kind: "h", num: true, text: "Procedure" },
    { kind: "topic", slot: "steps" },

    { kind: "h", num: true, text: "Quality checks" },
    { kind: "p", text: "Before closing the work, confirm each of these." },
    { kind: "topic", slot: "checks" },

    { kind: "h", num: true, text: "When something goes wrong" },
    { kind: "topic", slot: "issues" },

    { kind: "h", num: true, text: "Records" },
    { kind: "p", text: "Keep the record of each run with the work it belongs to: what was done, by whom and when. Personal details stay in the systems built for them, never in shared notes or group channels." },

    { kind: "break" },
    ...history,
    { kind: "h", text: "Related documents" },
    { kind: "topic", slot: "related" },
    { kind: "h", text: "Sign off" },
    { kind: "sign2", cols: [{ head: "Prepared by", lines: ["Signature", "Printed name", "Date"] }, { head: "Approved by", lines: ["Signature", "Printed name", "Date"] }] },
  ],
};

/* ---------- Confidentiality agreement ---------- */
export const AGREEMENT: Template = {
  type: "agreement",
  name: "Confidentiality agreement",
  legal: true,
  vars: { examples: "" },
  fields: [
    { key: "work", label: "The work it covers", required: true, from: ["title", "quote", "detail", "project"] },
    { key: "party", label: "Recipient name", required: true, from: [], hint: "The person or firm who signs. Typed by you." },
    { key: "owner", label: "Signs for the company", required: true, from: ["owner"] },
    { ...EFFECTIVE, label: "Effective date" },
    { key: "law", label: "Governing law", required: true, from: [], hint: "The state or country whose law applies. Typed by you." },
    DOC_NO,
    COMPANY,
  ],
  generic: {
    examples: [{ kind: "ul", items: ["Business plans, budgets, forecasts and prices", "Information about employees, candidates, customers and suppliers", "Systems, passwords, files, designs and processes", "Anything marked confidential, or that a reasonable person would treat as confidential"] }],
  },
  blocks: [
    { kind: "title", text: "Confidentiality agreement" },
    { kind: "subtitle", text: "For {{work}}" },
    { kind: "facts", rows: [
      { label: "Company", text: "{{company}}" },
      { label: "Recipient", text: "{{party}}" },
      { label: "Work covered", text: "{{work}}" },
      { label: "Agreement number", text: "{{doc_no}}", when: "doc_no" },
      { label: "Effective date", text: "{{effective_date}}", when: "effective_date" },
      { label: "Effective date", text: "The date both parties sign", unless: "effective_date" },
      { label: "Governing law", text: "{{law}}" },
    ] },
    { kind: "notice", title: "Important", text: "Read this agreement in full before you sign it. You may take time to review it and to ask a lawyer of your choice. Nothing in it stops you from reporting a possible breach of the law to a government agency, or from speaking about your own pay and working conditions where the law protects that." },
    { kind: "p", text: "This agreement is between {{company}} (the Company) and {{party}} (the Recipient). The Company will share information with the Recipient so the Recipient can carry out {{work}} (the Work). Both parties want that information protected, and agree as follows." },

    { kind: "h", num: true, text: "Confidential Information" },
    { kind: "p", lead: "Meaning", text: "Confidential Information is any information the Company, or anyone acting for it, shares with the Recipient or that the Recipient learns because of the Work, in any form, whether shared before or after this agreement is signed. It includes:" },
    { kind: "topic", slot: "examples" },
    { kind: "p", lead: "What it does not include", text: "Information that is already public through no fault of the Recipient, that the Recipient already knew without a duty of confidence, that the Recipient receives lawfully from someone free to share it, or that the Recipient develops independently without using Confidential Information." },

    { kind: "h", num: true, text: "The Recipient's obligations" },
    { kind: "p", lead: "Use", text: "Use Confidential Information only to carry out the Work, and for no other purpose." },
    { kind: "p", lead: "Need to know", text: "Share it only with people who need it for the Work and who are bound by duties at least as strict as these. The Recipient is responsible for anything those people do with it. Any subcontractor needs the Company's written approval first." },
    { kind: "p", lead: "Care", text: "Protect it with at least the care the Recipient uses for its own confidential information, and never less than reasonable care: secure devices, strong passwords, no shared accounts, and no copies on personal storage." },
    { kind: "p", lead: "Outside tools", text: "Do not paste or upload Confidential Information into a public AI tool, a personal email account, or any tool the Company has not approved for the Work." },
    { kind: "p", lead: "No publicity", text: "Do not name the Company, post about the Work, or use the Company's name or materials in a portfolio or marketing without the Company's written consent." },
    { kind: "p", lead: "Notice of a breach", text: "Tell the Company within 24 hours of learning that Confidential Information may have been lost, shared or seen by someone who should not have it, and help the Company limit the harm." },

    { kind: "h", num: true, text: "Personal information" },
    { kind: "p", text: "Where the Work involves information about people, the Recipient handles it only as the Company instructs, keeps it no longer than the Work needs, never sells or shares it, and follows the privacy law that applies to it." },

    { kind: "h", num: true, text: "Disclosure the law requires" },
    { kind: "p", text: "If a court, regulator or law requires the Recipient to disclose Confidential Information, the Recipient may do so, but only as much as is required, and, where the law allows, after telling the Company promptly so it can seek protection." },

    { kind: "h", num: true, text: "Protected rights" },
    { kind: "p", text: "Nothing in this agreement stops the Recipient from reporting possible wrongdoing to a government agency, taking part in an investigation, giving truthful testimony, or making any other disclosure the law protects. Where the law grants immunity for disclosing a trade secret in confidence to a government official or a lawyer solely to report a suspected violation of law, or in a sealed court filing, that immunity applies." },

    { kind: "h", num: true, text: "Work product" },
    { kind: "p", text: "Everything the Recipient creates for the Company in the Work belongs to the Company once it is paid for, to the extent the law allows. The Recipient keeps what it owned before the Work, and grants the Company the right to use anything of that kind built into what it delivers." },

    { kind: "h", num: true, text: "Return of materials" },
    { kind: "p", text: "When the Work ends, or whenever the Company asks, the Recipient returns or securely deletes all Confidential Information and copies, and confirms in writing that it has done so. A copy the law requires the Recipient to keep stays protected by this agreement." },

    { kind: "h", num: true, text: "How long it lasts" },
    { kind: "p", text: "These duties start on the effective date, cover information shared before it, and last for three years after the Work ends. Duties about trade secrets and personal information last for as long as the information keeps that status." },

    { kind: "h", num: true, text: "Remedies" },
    { kind: "p", text: "A breach could harm the Company in ways money cannot fully repair, so the Company may ask a court to stop a breach or a threatened breach, in addition to any other remedy the law gives it." },

    { kind: "h", num: true, text: "General terms" },
    { kind: "p", lead: "Law", text: "This agreement is governed by the law of {{law}}." },
    { kind: "p", lead: "Relationship", text: "This agreement does not make the Recipient an employee, partner or agent of the Company." },
    { kind: "p", lead: "Whole agreement", text: "This is the whole agreement on confidentiality between the parties for the Work. It can be changed only in writing signed by both." },
    { kind: "p", lead: "Severability", text: "If a court finds any part of it unenforceable, that part is limited as little as needed and the rest stays in force." },
    { kind: "p", lead: "Signing", text: "It may be signed electronically and in counterparts, each of which counts as an original." },

    { kind: "break" },
    { kind: "h", text: "Signatures" },
    { kind: "p", text: "By signing, each party confirms it has read this agreement and agrees to it." },
    { kind: "sign2", cols: [{ head: "For the Company", lines: ["Signature", "Printed name", "Title", "Date"] }, { head: "Recipient", lines: ["Signature", "Printed name", "Firm, if any", "Date"] }] },
  ],
};

/* ---------- FAQ ---------- */
export const FAQ: Template = {
  type: "faq",
  name: "FAQ",
  legal: true,
  vars: { subject: "{{faq}}" },
  fields: [
    { key: "faq", label: "Topic", required: true, from: ["title", "quote", "detail", "project"] },
    APPLIES,
    { key: "act_by", label: "Act by", required: false, from: ["quote", "detail"], kind: "date", cue: /\b(by|before|deadline|until|closes?)\s*$/i },
    { key: "owner", label: "Questions go to", required: true, from: ["owner"] },
    CONTEXT,
    COMPANY,
  ],
  generic: {
    faqs: [
      { kind: "h", text: "The basics" },
      { kind: "qa", q: "What is this about?", a: "{{context}}.", when: "context" },
      { kind: "qa", q: "What is this about?", a: "This page answers the questions people ask most about {{faq}}. It is kept short on purpose, and it grows as new questions come in.", unless: "context" },
      { kind: "qa", q: "Who does it apply to?", a: "It applies to {{audience}}.", when: "audience" },
      { kind: "qa", q: "Who does it apply to?", a: "Everyone at {{company}} unless a section says otherwise.", unless: "audience" },
      { kind: "qa", q: "Is there a deadline?", a: "Yes. Please act by {{act_by}}.", when: "act_by" },
      { kind: "h", text: "What to do" },
      { kind: "qa", q: "Do I need to do anything?", a: "Read this page once. If a section says you need to act, it says how and by when." },
      { kind: "qa", q: "Where do I find the full details?", a: "In the policy or procedure this FAQ supports. This page explains it in plain words; the policy is the final word if the two ever differ." },
    ],
  },
  blocks: [
    { kind: "title", text: "{{faq}}" },
    { kind: "subtitle", text: "Questions and answers" },
    { kind: "facts", rows: [
      { label: "Company", text: "{{company}}" },
      { label: "For", text: "{{audience}}", when: "audience" },
      { label: "Act by", text: "{{act_by}}", when: "act_by" },
      { label: "Questions go to", text: "{{owner}}" },
      { label: "Last updated", text: "{{today}}" },
    ] },
    { kind: "p", text: "Short answers to the questions people ask most about {{@subject}}. If your question is not here, ask {{owner}} and it will be added to the next version." },
    { kind: "topic", slot: "faqs" },
    { kind: "h", text: "Still have a question?" },
    { kind: "p", text: "Ask {{owner}}. Questions about one person's own situation are answered one to one, never in a group channel." },
  ],
};

/* ---------- Checklist ---------- */
export const CHECKLIST: Template = {
  type: "checklist",
  name: "Checklist",
  legal: false,
  vars: { subject: "{{list}}" },
  fields: [
    { key: "list", label: "Checklist for", required: true, from: ["title", "quote", "detail", "project"] },
    { key: "owner", label: "Owner", required: true, from: ["owner"] },
    { ...APPLIES, label: "Used for" },
    { key: "due", label: "Complete by", required: false, from: ["due"], kind: "date", hint: "The card's due date." },
    CONTEXT,
    { key: "items", label: "The items, one per line", required: true, from: [], kind: "long", core: true, hint: "Typed by you. Each line becomes a box to tick." },
    COMPANY,
  ],
  generic: {
    phases: [{ kind: "h", text: "Items" }, { kind: "lines", field: "items", check: true }],
  },
  blocks: [
    { kind: "title", text: "{{list}}" },
    { kind: "subtitle", text: "Checklist" },
    { kind: "facts", rows: [
      { label: "Company", text: "{{company}}" },
      { label: "Owner", text: "{{owner}}" },
      { label: "Used for", text: "{{audience}}", when: "audience" },
      { label: "Complete by", text: "{{due}}", when: "due" },
      { label: "Version", text: "1.0, {{today}}" },
    ] },
    { kind: "p", text: "Tick each box when the item is done, not when it is planned. If an item does not apply, write N/A beside it with a word on why. Hand the finished list to {{owner}}." },
    { kind: "p", text: "Background from the work: {{context}}.", when: "context" },
    { kind: "topic", slot: "phases" },
    { kind: "h", text: "Notes" },
    { kind: "rule", count: 4 },
    { kind: "sign", lines: ["Completed by", "Date", "Checked by"] },
  ],
};

/* ---------- Offer letter ---------- */
export const OFFER: Template = {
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
    COMPANY,
    { key: "sender", label: "Signed by", required: true, from: ["owner", "quote"] },
  ],
  blocks: [
    { kind: "meta", text: "{{today}}" },
    { kind: "title", text: "Offer of employment" },
    { kind: "subtitle", text: "{{role}}" },
    { kind: "p", text: "Dear {{candidate}}," },
    { kind: "p", text: "We are pleased to offer you the role of {{role}} at {{company}}. Everyone you met was glad to meet you, and we think you will do great work here. This letter sets out the main terms of the offer." },
    { kind: "facts", rows: [
      { label: "Role", text: "{{role}}" },
      { label: "Reports to", text: "{{manager}}" },
      { label: "Start date", text: "{{start_date}}" },
      { label: "Employment type", text: "{{employment_type}}", when: "employment_type" },
      { label: "Work location", text: "{{location}}", when: "location" },
      { label: "Pay", text: "{{pay}}" },
      { label: "Reply by", text: "{{respond_by}}", when: "respond_by" },
    ] },
    { kind: "h", num: true, text: "Your role" },
    { kind: "p", text: "You will join as {{role}}, reporting to {{manager}}. Your manager will share your first goals in your first week, and the role may grow as the team does." },
    { kind: "h", num: true, text: "Start date and first week" },
    { kind: "p", text: "Your first day will be {{start_date}}. Before then you will receive a welcome note with where to go, what to bring and your first week schedule." },
    { kind: "h", num: true, text: "Pay" },
    { kind: "p", text: "Your pay will be {{pay}}, paid on {{company}}'s regular payroll schedule, less the deductions the law requires or you authorize." },
    { kind: "h", num: true, text: "Benefits and time off" },
    { kind: "p", text: "You will be eligible for the benefits {{company}} offers to employees in your role, under the terms of each plan, from the date each plan allows. Time off follows the company's time off policy. Plans and policies can change, and you will be told before they do." },
    { kind: "h", num: true, text: "Conditions of this offer" },
    { kind: "ul", items: [
      "Confirmation of your right to work, with the documents the law requires, by your first day or as the law allows.",
      "The standard checks for this role, completed as the law allows and with your consent.",
      "Signing the company's confidentiality agreement and acknowledging the employee handbook.",
    ] },
    { kind: "h", num: true, text: "The nature of this offer" },
    { kind: "p", text: "Nothing in this letter promises employment for a fixed term. Where the law allows, either you or {{company}} may end the employment at any time, with notice as the law or company policy requires. This letter and the documents it names are the whole offer and replace anything said before." },
    { kind: "p", text: "To accept, please sign below and return this letter by {{respond_by}}. If you have any questions, ask {{sender}}. We look forward to working with you.", when: "respond_by" },
    { kind: "p", text: "To accept, please sign below and return this letter. If you have any questions, ask {{sender}}. We look forward to working with you.", unless: "respond_by" },
    { kind: "p", text: "Sincerely,\n{{sender}}\nfor {{company}}" },
    { kind: "break" },
    { kind: "h", text: "Acceptance" },
    { kind: "p", text: "I accept this offer of employment on the terms above." },
    { kind: "sign2", cols: [{ head: "Candidate", lines: ["Signature", "Printed name", "Date"] }, { head: "For the company", lines: ["Signature", "Printed name", "Date"] }] },
  ],
};

/* ---------- Policy acknowledgment ---------- */
export const ACK: Template = {
  type: "policy_ack",
  name: "Policy acknowledgment",
  legal: false,
  fields: [
    { key: "policy", label: "Policy name", required: true, from: ["title", "quote", "detail", "project"] },
    EFFECTIVE,
    { key: "ack_by", label: "Sign by", required: false, from: ["quote", "detail"], kind: "date", cue: /\b(acknowledg|sign)/i },
    { key: "contact", label: "Questions go to", required: false, from: ["quote", "detail"], cue: /\b(question|contact|ask)/i },
    { key: "summary", label: "What changed, in your words", required: true, from: [], kind: "long", hint: "Typed by you. The desk does not summarize a policy it has not read." },
    COMPANY,
  ],
  blocks: [
    { kind: "title", text: "Acknowledgment" },
    { kind: "subtitle", text: "{{policy}}" },
    { kind: "facts", rows: [
      { label: "Company", text: "{{company}}" },
      { label: "Policy", text: "{{policy}}" },
      { label: "Effective date", text: "{{effective_date}}", when: "effective_date" },
      { label: "Return by", text: "{{ack_by}}", when: "ack_by" },
      { label: "Questions go to", text: "{{contact}}", when: "contact" },
    ] },
    { kind: "p", text: "Please read the {{policy}} and sign below by {{ack_by}}.", when: "ack_by" },
    { kind: "p", text: "Please read the {{policy}} and sign below.", unless: "ack_by" },
    { kind: "h", text: "What changed" },
    { kind: "p", text: "{{summary}}" },
    { kind: "h", text: "By signing, I confirm that" },
    { kind: "checks", items: [
      "I received the {{policy}}, and I know where to find it.",
      "I have read it, and I had the chance to ask questions about it.",
      "I understand it and will follow it.",
      "I understand it may be updated, and that I will be told before a change takes effect.",
      "I understand it is not a contract of employment.",
    ] },
    { kind: "p", text: "If I have questions, I will ask {{contact}}.", when: "contact" },
    { kind: "p", text: "If I have questions, I will ask my manager or the people team.", unless: "contact" },
    { kind: "sign2", cols: [{ head: "Employee", lines: ["Signature", "Printed name", "Date"] }, { head: "Received by", lines: ["Signature", "Printed name", "Date"] }] },
  ],
};
