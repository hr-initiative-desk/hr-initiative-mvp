// R-Tier 1. How a document's fields get their values, pure so the no-invention promise is tested exactly.
// Red lines: a document is drafted only from a shareable card whose words do not trip the sensitivity net; every filled value is
// copied word for word from the card field it cites (checked here, in code, whoever wrote it); a value that cannot be found stays
// blank and visible; fields with no allowed source (pay, the company, a policy summary) are typed by a person and never by the AI.
import { scanSensitivity } from "@/lib/sensitivity";
import { TEMPLATES, aiFields, type CardDocType, type DocType, type SourceKey } from "./templates";
import { topicOf } from "./topics";

/** The card fields a document may read. Matches Item, so the desk passes its cards straight in. */
export type CardIn = {
  id: string; title: string; detail: string | null; ownerName: string | null; dueDate: string | null; sealed: boolean; sourceQuote: string; project?: string | null;
  status?: "open" | "in_progress" | "done"; waitsOn?: string | null;
};
export type Sources = Record<SourceKey, string>;

/** Where a value came from: a card field, a person ("you"), or nowhere (blank). */
export type Origin = SourceKey | "you" | null;
export type Filled = { value: string; from: Origin };
export type Fields = Record<string, Filled>;
export type Proposed = { key: string; value: string; source: string };

const MAX_VALUE = 160;
/** A "long" slot (what changes, the details, background) may hold one copied passage. */
const MAX_LONG = 400;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Trips the net anywhere in the card's words. Fails closed. */
export const cardFlagged = (c: CardIn) =>
  scanSensitivity([c.title, c.detail ?? "", c.ownerName ?? "", c.project ?? "", c.sourceQuote].join(" \n ")).categories.length > 0;

/** Why a card may not be used for a document, or null when it may. Sealed and flagged cards never reach a template or a model. */
export function refusal(c: CardIn): "sealed" | "sensitive" | null {
  if (c.sealed !== false) return "sealed";
  if (cardFlagged(c)) return "sensitive";
  return null;
}

export function sourcesOf(c: CardIn): Sources {
  return {
    title: c.title ?? "", detail: c.detail ?? "", quote: c.sourceQuote ?? "", owner: c.ownerName ?? "",
    due: c.dueDate && ISO.test(c.dueDate) ? c.dueDate : "", project: c.project ?? "",
  };
}

/** Lowercase, straight quotes, one space, no dashes, so a fair copy matches. */
export const norm = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
  .replace(/[\u2014\u2013-]/g, " ").replace(/\s+/g, " ").trim();
/** Trims edge punctuation and quote marks a model may wrap a copied phrase in. */
export const tidy = (s: string) => s.replace(/\s+/g, " ").replace(/^[\s"'“”‘’(,;:.]+|[\s"'“”‘’),;:]+$/g, "").replace(/\.$/, "").trim();

const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Finds the value in the source with whole words at both ends (case, quotes, dashes and spacing may differ) and returns the source's
 *  own words, so what lands on the page is the card's text, never the model's spelling of it. */
export function sliceOf(source: string, value: string, cue?: RegExp): string | null {
  const words = norm(value).replace(/["']/g, " ").split(" ").filter(Boolean);
  if (!words.length) return null;
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${words.map(esc).join("[\\s\\-\u2013\u2014\"'\u2018\u2019\u201C\u201D]+")}(?![\\p{L}\\p{N}])`, "iu");
  const text = source.normalize("NFKC");
  const m = text.match(re);
  if (!m) return null;
  if (cue && !cue.test(text.slice(Math.max(0, m.index! - 40), m.index!))) return null;
  return m[0].trim();
}

/** The check every value passes, from any writer: the cited field is allowed for this slot, and the value is in it word for word.
 *  Owner and due date must match the whole field. Returns the tidied value, or null (the slot stays blank). */
export function grounded(type: DocType, key: string, value: string, source: string, src: Sources): string | null {
  const def = TEMPLATES[type].fields.find((f) => f.key === key);
  if (!def || !def.from.length) return null;
  if (!(def.from as string[]).includes(source)) return null;
  const v = tidy(value ?? "");
  if (!v || v.length > (def.kind === "long" ? MAX_LONG : MAX_VALUE)) return null;
  const s = src[source as SourceKey];
  if (!s) return null;
  let out: string;
  if (source === "owner" || source === "due") { if (norm(v) !== norm(s)) return null; out = s.trim(); }
  else { const hit = sliceOf(s, v, def.cue); if (!hit) return null; out = hit; }
  // A copied value never carries anything the net flags (it should not: the card passed, but check the slot on its own too).
  if (scanSensitivity(out).categories.length) return null;
  return out;
}

/** Every AI field starts blank; each proposal fills its slot only if it is grounded. Unknown keys and second answers are ignored. */
export function acceptProposals(type: DocType, proposed: Proposed[], src: Sources): { fields: Fields; dropped: number } {
  const fields: Fields = Object.fromEntries(TEMPLATES[type].fields.map((f) => [f.key, { value: "", from: null }]));
  const allowed = new Set(aiFields(type).map((f) => f.key));
  let dropped = 0;
  for (const p of proposed) {
    if (!p.value?.trim() || p.source === "none") continue;
    if (!allowed.has(p.key)) { dropped++; continue; }
    if (fields[p.key].value) continue;
    const v = grounded(type, p.key, p.value, p.source, src);
    if (v) fields[p.key] = { value: v, from: p.source as SourceKey };
    else dropped++;
  }
  return { fields, dropped };
}

/* ---------- The built-in filler: plain patterns, no AI, same grounding check ---------- */
const MONTH = "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\.?";
const DATE = `(${MONTH} \\d{1,2}(?:st|nd|rd|th)?(?:,? \\d{4})?)`;
const NAME = "([A-Z][a-z'’]+(?: [A-Z][a-z'’]+){1,2})";
const ROLE_WORDS = "([A-Za-z][A-Za-z ]{1,50}?)";
const LEAD = /^(?:the|a|an|of|to|for|on|our|updated|refreshed|read|legal|draft|final|finish|send|share|publish|roll|out|update|revise|rewrite|refresh|review|fix|write|create|build|map|document|collect|set|make|prepare|put|together|up)\s+/i;
const AUDIENCE_RE = /\b((?:all|every) (?:[a-z]+ ){0,2}(?:managers|employees|staff|team members|people|recruiters|new hires|travelers|leads|interviewers|team))\b/i;

type Rule = { key: string; re: RegExp; srcs: SourceKey[] };
const RULES: Record<CardDocType, Rule[]> = {
  offer_letter: [
    { key: "candidate", re: new RegExp(`\\boffer(?: letter)? (?:to|for) ${NAME}`), srcs: ["quote", "title", "detail"] },
    { key: "role", re: new RegExp(`\\b(?:for|as) (?:the |a |an )?${ROLE_WORDS} (?:role|position|job)\\b`), srcs: ["quote", "title", "detail"] },
    { key: "start_date", re: new RegExp(`\\bstart(?:s|ing)?(?: on| date(?: of| is)?)? ${DATE}`, "i"), srcs: ["quote", "detail", "title"] },
    { key: "manager", re: new RegExp(`\\breport(?:s|ing)? to ${NAME}`), srcs: ["quote", "detail", "title"] },
    { key: "location", re: /\b(?:based in|located in|working from|work from|on site in|onsite in) ([A-Z][A-Za-z]+(?: [A-Z][A-Za-z]+)*)/, srcs: ["quote", "detail", "title"] },
    { key: "employment_type", re: /\b(full[ -]time|part[ -]time|contract|temporary|seasonal)\b/i, srcs: ["quote", "detail", "title"] },
    { key: "respond_by", re: new RegExp(`\\b(?:respond|reply|accept|sign|answer)\\w* by ${DATE}`, "i"), srcs: ["quote", "detail"] },
  ],
  policy_ack: [
    { key: "policy", re: /\b((?:(?!acknowledg|sign)[A-Za-z]+ ){0,4}(?:policy|handbook|code of conduct))\b/i, srcs: ["title", "quote", "detail", "project"] },
    { key: "effective_date", re: new RegExp(`\\beffective (?:on |from |as of )?${DATE}`, "i"), srcs: ["quote", "detail"] },
    { key: "ack_by", re: new RegExp(`\\b(?:acknowledg\\w*|sign\\w*|sign off) by ${DATE}`, "i"), srcs: ["quote", "detail"] },
    { key: "contact", re: new RegExp(`\\bquestions (?:go )?to ${NAME}`), srcs: ["quote", "detail"] },
  ],
  policy_update: [
    { key: "section", re: /\b((?:[A-Za-z&]+ ){0,4}(?:section|policy|policies|handbook|guidelines?|procedure|process|code of conduct))\b/i, srcs: ["title", "quote", "detail", "project"] },
    { key: "audience", re: AUDIENCE_RE, srcs: ["quote", "detail", "title"] },
    { key: "effective_date", re: new RegExp(`\\beffective (?:on |from |as of )?${DATE}`, "i"), srcs: ["quote", "detail"] },
  ],
  announcement: [
    { key: "audience", re: AUDIENCE_RE, srcs: ["quote", "detail", "title"] },
    { key: "act_by", re: new RegExp(`\\b(?:by|before|deadline|until|closes?) ${DATE}`, "i"), srcs: ["quote", "detail"] },
  ],
  work_brief: [],
  policy: [
    { key: "policy", re: /\b((?:[A-Za-z&]+ ){0,4}[A-Za-z&]+) (?:section|policy|policies|guidelines?|rules)\b/i, srcs: ["title", "quote", "detail", "project"] },
    { key: "policy", re: /^(.{3,80})$/, srcs: ["title"] },
    { key: "audience", re: AUDIENCE_RE, srcs: ["quote", "detail", "title"] },
    { key: "effective_date", re: new RegExp(`\\beffective (?:on |from |as of )?${DATE}`, "i"), srcs: ["quote", "detail"] },
  ],
  sop: [
    { key: "process", re: /\b((?:[A-Za-z&]+ ){0,5}[A-Za-z&]+) (?:sops?|standard operating procedures?|procedures?|process(?:es)?|playbooks?|runbooks?)\b/i, srcs: ["title", "quote", "detail", "project"] },
    { key: "process", re: /^(.{3,80})$/, srcs: ["title"] },
    { key: "audience", re: AUDIENCE_RE, srcs: ["quote", "detail", "title"] },
    { key: "effective_date", re: new RegExp(`\\beffective (?:on |from |as of )?${DATE}`, "i"), srcs: ["quote", "detail"] },
  ],
  agreement: [
    { key: "work", re: /\bfor (?:the |our |a |an |all )?([A-Za-z][A-Za-z ]{2,60}?)\s*$/, srcs: ["title"] },
    { key: "work", re: /^(.{3,80})$/, srcs: ["title"] },
    { key: "effective_date", re: new RegExp(`\\beffective (?:on |from |as of )?${DATE}`, "i"), srcs: ["quote", "detail"] },
  ],
  faq: [
    { key: "faq", re: /\b((?:[A-Za-z&]+ ){0,3}(?:faqs?|questions and answers|q&a))\b/i, srcs: ["title", "quote", "detail"] },
    { key: "faq", re: /^(.{3,80})$/, srcs: ["title"] },
    { key: "audience", re: AUDIENCE_RE, srcs: ["quote", "detail", "title"] },
    { key: "act_by", re: new RegExp(`\\b(?:by|before|deadline|until|closes?) ${DATE}`, "i"), srcs: ["quote", "detail"] },
  ],
  checklist: [
    { key: "list", re: /^(.{3,90})$/, srcs: ["title"] },
    { key: "audience", re: AUDIENCE_RE, srcs: ["quote", "detail", "title"] },
  ],
};

/** The first sentence of a text, cut at a word under the long slot's limit: still the card's own words, so it passes `grounded`. */
export function firstPassage(text: string): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (!t) return "";
  const end = t.search(/[.!?](\s|$)/);
  let v = end >= 0 ? t.slice(0, end) : t;
  if (v.length > MAX_LONG) v = v.slice(0, MAX_LONG).replace(/\s+\S*$/, "");
  return v.trim();
}

const trimLead = (s: string) => { let v = s.trim(); for (let i = 0; i < 6 && LEAD.test(v); i++) v = v.replace(LEAD, ""); return v; };

/** What the built-in filler finds, as proposals: each still has to pass `grounded` like an AI answer. */
export function localProposals(type: CardDocType, src: Sources): Proposed[] {
  const out: Proposed[] = [];
  for (const r of RULES[type]) {
    for (const s of r.srcs) {
      const m = src[s]?.match(r.re);
      if (!m) continue;
      let v = m[1];
      if (["policy", "role", "section", "process", "work", "faq", "list"].includes(r.key)) v = trimLead(v);
      if (out.some((o) => o.key === r.key)) break;
      if (v) { out.push({ key: r.key, value: v, source: s }); break; }
    }
  }
  // The person sending an offer is the card's owner, when the card names one.
  if (type === "offer_letter" && src.owner && /\boffer\b/i.test(`${src.title} ${src.quote}`)) out.push({ key: "sender", value: src.owner, source: "owner" });
  // Memos, announcements and briefs are about the card itself: its owner, title, project and date are the card's own fields, and the
  // passage is the first sentence of the detail (or the notes) as written.
  const passage = (key: string) => { for (const s of ["detail", "quote"] as const) { const v = firstPassage(src[s]); if (v) { out.push({ key, value: v, source: s }); return; } } };
  if (type === "policy_update") {
    passage("change");
    if (src.due) out.push({ key: "target", value: src.due, source: "due" });
    if (src.owner) out.push({ key: "owner", value: src.owner, source: "owner" });
  }
  if (type === "announcement") {
    if (src.title) out.push({ key: "headline", value: src.title, source: "title" });
    passage("what");
    if (src.owner) out.push({ key: "contact", value: src.owner, source: "owner" });
  }
  // The full documents: the card's owner owns the document, a checklist is finished by the card's due date, and the background is
  // the first sentence of the detail (or the notes) as written.
  if (type === "policy" || type === "sop" || type === "faq" || type === "checklist" || type === "agreement") {
    if (src.owner) out.push({ key: "owner", value: src.owner, source: "owner" });
    if (type !== "agreement") passage("context");
    if (type === "checklist" && src.due) out.push({ key: "due", value: src.due, source: "due" });
  }
  if (type === "work_brief") {
    if (src.title) out.push({ key: "work", value: src.title, source: "title" });
    if (src.project) out.push({ key: "project", value: src.project, source: "project" });
    if (src.owner) out.push({ key: "owner", value: src.owner, source: "owner" });
    if (src.due) out.push({ key: "due", value: src.due, source: "due" });
    passage("context");
  }
  return out;
}

export function localFill(type: CardDocType, src: Sources): Fields {
  return acceptProposals(type, localProposals(type, src), src).fields;
}

/** Fields this document shows: a core field (the rule, the steps, the items) only matters when no topic pack fits. */
export const fieldsFor = (type: DocType, topic?: string | null) => TEMPLATES[type].fields.filter((d) => !(d.core && topicFits(type, topic)));
const topicFits = (type: DocType, topic?: string | null) => Boolean(topicOf(topic)?.docs.includes(type));
/** Fields that block approval: required and still blank. */
export const blanks = (type: DocType, f: Fields, topic?: string | null) => fieldsFor(type, topic).filter((d) => d.required && !f[d.key]?.value.trim()).map((d) => d.key);

/** A person's edit: whatever they type is theirs ("you"); clearing a slot makes it blank again. */
export const typed = (f: Fields, key: string, value: string): Fields => ({ ...f, [key]: { value, from: value.trim() ? "you" : null } });

/* ---------- Showing a value ---------- */
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const longDate = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return `${MONTHS[m - 1]} ${d}, ${y}`; };
/** A due date is stored as the card had it (ISO) and shown as a long date; every other value is shown as written. */
export const shown = (f: Filled | undefined) => (!f?.value ? "" : f.from === "due" && ISO.test(f.value) ? longDate(f.value) : f.value);
