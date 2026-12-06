// R-Tier 1. Deterministic post-pass, D-003 section 3. Code, not model.
import { resolveRelative } from "./relative";
import type { ExtractionT, ItemT } from "./schema";
import { scanSensitivity } from "@/lib/sensitivity";
import { teamOf } from "@/lib/people/teams";
import { isNotPerson, nameInNotes, resolveName, saidAsDoer } from "./people";

export type Flag = "owner_not_in_text" | "owner_not_person" | "owner_is_team" | "due_not_in_text" | "quote_not_found" | "date_unresolved" | "sealed_by_net" | "rasci_dropped" | "review_meeting";

export type Proposal = ItemT & { flags: Flag[] };

export type PostPassContext = {
  notes: string;
  /** ISO yyyy-mm-dd from the form, if the user gave one. */
  meetingDate?: string | null;
  /** The desk's people (members, profiles, meeting attendees): owners and RASCI names are matched to them. */
  knownPeople?: string[];
};

/**
 * Contract (see docs/contracts/extraction-schema.md section 3):
 * 0 People: an owner that is a tool or an AI ("Claude", "Code") is removed, flag owner_not_person. A team ("Payroll", "the legal team")
 *   stays as the owner under its label, flag owner_is_team, but only when the notes name it: the desk then suggests a person on it.
 *   An owner said as a first name, last name or short form that fits exactly one known person ("Mo", "Jas") becomes that person's
 *   full name; the words in the notes stay as evidence.
 * 1 Grounding: owner.name not found in notes as whole words (case-insensitive, whitespace-normalized) -> name null, status "missing", flag owner_not_in_text.
 *   due.raw not found in notes as whole words, a date with no raw text, or a date that is not ISO yyyy-mm-dd -> raw null, date null, status "missing", flag due_not_in_text.
 *   source_quote not a normalized substring of notes -> flag quote_not_found (item kept).
 * 2 Dates: status relative_resolved allowed only if an ISO ctx.meetingDate or extraction.meeting.date_stated exists; otherwise status relative_unresolved, date null, flag date_unresolved.
 *   2b With an ISO ctx.meetingDate, a relative raw phrase that resolveRelative can work out gets that date (status relative_resolved), replacing the model's date.
 * 3 Sensitivity net: scanSensitivity over title + detail + source_quote. Any hit forces level "sealed" and adds the categories (union, no duplicates), flag sealed_by_net if the model had "standard".
 *   A quote not found in the notes also seals (the net could not see the real words).
 *   The net never lowers sensitivity: a model "sealed" stays sealed even with no hits.
 * 3b Review meetings: when the notes as a whole hit the "performance" terms (a 90-day review, a performance review, probation),
 *   every item from that meeting is sealed with category "performance" and flag review_meeting, because the meeting is about a person
 *   even where a single line is not. The person can still approve a card and unseal it on the board.
 * 4 RASCI: names not present in notes and not in knownPeople are removed (responsible/approve set to null, arrays filtered), flag rasci_dropped if anything was removed.
 * Pure: does not mutate its input.
 */
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
const escRe = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
/** Whole-word, case-insensitive, whitespace-normalized containment: "Ann" is not found in "Planning". */
const hasWords = (hay: string, needle: string) => {
  const n = norm(needle);
  return n.length > 0 && new RegExp(`(?<![\\p{L}\\p{N}])${escRe(n)}(?![\\p{L}\\p{N}])`, "u").test(hay);
};

export function postPass(extraction: ExtractionT, ctx: PostPassContext): Proposal[] {
  const notes = norm(ctx.notes);
  // A connector's "Attendees:" line names everyone, so it grounds no owner by itself: a person must be named where the work is.
  const ownerNotes = ctx.notes.replace(/^attendees\s*:.*$/gim, "");
  const inNotes = (s: string | null | undefined) => !!s && hasWords(notes, s);
  const quoteInNotes = (s: string) => norm(s).length > 0 && notes.includes(norm(s));
  // The desk's people plus the meeting's attendees: who a short form in the notes can mean.
  const attendees = [...ctx.notes.matchAll(/^attendees\s*:(.*)$/gim)].flatMap((m) => m[1].split(/\s*[,;]\s*/)).map((x) => x.trim()).filter(Boolean);
  const roster = [...(ctx.knownPeople ?? []), ...attendees];
  const known = new Set(roster.map(norm));
  // A model's "Mo" becomes the roster's "Mohales Deis" only when the notes say "Mo will" (or "Mo:", "Mo to"): see people.ts.
  const toRoster = (n: string) => resolveName(n, roster, { two: saidAsDoer(n, ownerNotes) }) ?? n;
  const allowedName = (n: string) => !isNotPerson(n) && (inNotes(n) || known.has(norm(n)));
  const reviewMeeting = scanSensitivity(ctx.notes).categories.includes("performance");
  const hasDate = (!!ctx.meetingDate && ISO_DATE.test(ctx.meetingDate)) || Boolean(extraction.meeting.date_stated);

  return extraction.items.map((src) => {
    const item: ItemT = structuredClone(src);
    const flags: Flag[] = [];

    // 0 People
    const team = item.owner.name !== null ? teamOf(item.owner.name) : null;
    if (team !== null && hasWords(norm(ownerNotes), item.owner.name!)) {
      item.owner = { name: team, status: "stated", evidence: item.owner.evidence ?? item.owner.name };
      flags.push("owner_is_team");
    } else if (item.owner.name !== null && isNotPerson(item.owner.name)) {
      item.owner = { name: null, status: "missing", evidence: null };
      flags.push("owner_not_person");
    } else if (item.owner.name !== null) {
      const full = toRoster(item.owner.name);
      if (full !== item.owner.name && hasWords(norm(ownerNotes), item.owner.name)) item.owner = { ...item.owner, name: full, evidence: item.owner.evidence ?? item.owner.name };
    }

    // 1 Grounding
    if (item.owner.name !== null && !flags.includes("owner_is_team") && !nameInNotes(item.owner.name, ownerNotes, roster, `${item.source_quote}\n${item.owner.evidence ?? ""}`)) {
      item.owner = { name: null, status: "missing", evidence: null };
      flags.push("owner_not_in_text");
    }
    const dateWithoutEvidence = item.due.raw === null && item.due.date !== null;
    const badDate = item.due.date !== null && !ISO_DATE.test(item.due.date);
    if ((item.due.raw !== null && !inNotes(item.due.raw)) || dateWithoutEvidence || badDate) {
      item.due = { date: null, raw: null, status: "missing" };
      flags.push("due_not_in_text");
    }
    const quoteFound = quoteInNotes(item.source_quote);
    if (!quoteFound) flags.push("quote_not_found");

    // 2 Dates
    // 2b The code does the arithmetic: with an ISO meeting date, a phrase it can work out ("EOW", "by Friday", "12/9") gets its date,
    // replacing the model's. A phrase it cannot work out keeps the model's reading.
    const fixed = item.due.raw && ctx.meetingDate && ISO_DATE.test(ctx.meetingDate) && (item.due.status === "relative_resolved" || item.due.status === "relative_unresolved")
      ? resolveRelative(item.due.raw, ctx.meetingDate) : null;
    if (fixed) item.due = { ...item.due, date: fixed, status: "relative_resolved" };
    else if (item.due.status === "relative_resolved" && !hasDate) {
      item.due = { ...item.due, date: null, status: "relative_unresolved" };
      flags.push("date_unresolved");
    }

    // 3 Sensitivity net: can only raise
    const scan = scanSensitivity([item.title, item.detail ?? "", item.source_quote].join("\n"));
    // A paraphrased quote hides the real words from the net, so it fails closed.
    if (scan.categories.length || !quoteFound) {
      if (item.sensitivity.level === "standard") flags.push("sealed_by_net");
      item.sensitivity.level = "sealed";
      for (const c of scan.categories) if (!item.sensitivity.categories.includes(c)) item.sensitivity.categories.push(c);
    }
    // 3b A review meeting seals every item from it.
    if (reviewMeeting) {
      if (!flags.includes("review_meeting")) flags.push("review_meeting");
      item.sensitivity.level = "sealed";
      if (!item.sensitivity.categories.includes("performance")) item.sensitivity.categories.push("performance");
    }

    // 4 RASCI sanity
    let dropped = false;
    const keep = (n: string | null) => { if (n === null || teamOf(n)) return null; if (allowedName(n)) return toRoster(n); dropped = true; return null; };
    const keepAll = (xs: string[]) => xs.filter((n) => { if (teamOf(n)) return false; const ok = allowedName(n); if (!ok) dropped = true; return ok; }).map(toRoster);
    item.rasci = { ...item.rasci, responsible: keep(item.rasci.responsible), approve: keep(item.rasci.approve), consult: keepAll(item.rasci.consult), support: keepAll(item.rasci.support), inform: keepAll(item.rasci.inform) };
    if (dropped) flags.push("rasci_dropped");

    return { ...item, flags };
  });
}
