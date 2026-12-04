// R-Tier 1. Deterministic post-pass, D-003 section 3. Code, not model.
import type { ExtractionT, ItemT } from "./schema";
import { scanSensitivity } from "@/lib/sensitivity";

export type Flag = "owner_not_in_text" | "due_not_in_text" | "quote_not_found" | "date_unresolved" | "sealed_by_net" | "rasci_dropped";

export type Proposal = ItemT & { flags: Flag[] };

export type PostPassContext = {
  notes: string;
  /** ISO yyyy-mm-dd from the form, if the user gave one. */
  meetingDate?: string | null;
  /** Workspace members' display names, for RASCI matching only. */
  knownPeople?: string[];
};

/**
 * Contract (see docs/contracts/extraction-schema.md section 3):
 * 1 Grounding: owner.name not found in notes (case-insensitive, whitespace-normalized) -> name null, status "missing", flag owner_not_in_text.
 *   due.raw not found in notes -> raw null, date null, status "missing", flag due_not_in_text.
 *   source_quote not a normalized substring of notes -> flag quote_not_found (item kept).
 * 2 Dates: status relative_resolved allowed only if ctx.meetingDate or extraction.meeting.date_stated exists; otherwise status relative_unresolved, date null, flag date_unresolved.
 * 3 Sensitivity net: scanSensitivity over title + detail + source_quote. Any hit forces level "sealed" and adds the categories (union, no duplicates), flag sealed_by_net if the model had "standard".
 *   The net never lowers sensitivity: a model "sealed" stays sealed even with no hits.
 * 4 RASCI: names not present in notes and not in knownPeople are removed (responsible/approve set to null, arrays filtered), flag rasci_dropped if anything was removed.
 * Pure: does not mutate its input.
 */
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

export function postPass(extraction: ExtractionT, ctx: PostPassContext): Proposal[] {
  const notes = norm(ctx.notes);
  const inNotes = (s: string | null | undefined) => !!s && norm(s).length > 0 && notes.includes(norm(s));
  const known = new Set((ctx.knownPeople ?? []).map(norm));
  const allowedName = (n: string) => inNotes(n) || known.has(norm(n));
  const hasDate = Boolean(ctx.meetingDate) || Boolean(extraction.meeting.date_stated);

  return extraction.items.map((src) => {
    const item: ItemT = structuredClone(src);
    const flags: Flag[] = [];

    // 1 Grounding
    if (item.owner.name !== null && !inNotes(item.owner.name)) {
      item.owner = { name: null, status: "missing", evidence: null };
      flags.push("owner_not_in_text");
    }
    if (item.due.raw !== null && !inNotes(item.due.raw)) {
      item.due = { date: null, raw: null, status: "missing" };
      flags.push("due_not_in_text");
    }
    if (!inNotes(item.source_quote)) flags.push("quote_not_found");

    // 2 Dates
    if (item.due.status === "relative_resolved" && !hasDate) {
      item.due = { ...item.due, date: null, status: "relative_unresolved" };
      flags.push("date_unresolved");
    }

    // 3 Sensitivity net: can only raise
    const scan = scanSensitivity([item.title, item.detail ?? "", item.source_quote].join("\n"));
    if (scan.categories.length) {
      if (item.sensitivity.level === "standard") flags.push("sealed_by_net");
      item.sensitivity.level = "sealed";
      for (const c of scan.categories) if (!item.sensitivity.categories.includes(c)) item.sensitivity.categories.push(c);
    }

    // 4 RASCI sanity
    let dropped = false;
    const keep = (n: string | null) => { if (n === null) return null; if (allowedName(n)) return n; dropped = true; return null; };
    const keepAll = (xs: string[]) => xs.filter((n) => { const ok = allowedName(n); if (!ok) dropped = true; return ok; });
    item.rasci = { ...item.rasci, responsible: keep(item.rasci.responsible), approve: keep(item.rasci.approve), consult: keepAll(item.rasci.consult), support: keepAll(item.rasci.support), inform: keepAll(item.rasci.inform) };
    if (dropped) flags.push("rasci_dropped");

    return { ...item, flags };
  });
}
