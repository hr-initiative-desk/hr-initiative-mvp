// R-Tier 1. Deterministic post-pass, D-003 section 3. Code, not model.
import type { ExtractionT, ItemT } from "./schema";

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
export function postPass(extraction: ExtractionT, ctx: PostPassContext): Proposal[] {
  void extraction; void ctx;
  throw new Error("not implemented");
}
