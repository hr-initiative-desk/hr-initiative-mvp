// What the AI did, and what people did with it (after Builder Journal's ai-activity.ts).
// Each entry records one AI call this person made: which reader answered, whether it fell back, how many
// proposals it made and how many the sensitivity net sealed. Never any note text, title, name or quote:
// only counts, reader names, model ids and opaque proposal ids, so the log itself can hold nothing sensitive.
import { cleanUsage, type Usage } from "./usage";
// Outcomes are worked out live from the desk (waiting, on the board, or gone), so a person's later yes or no shows here.

// 200 entries keeps a few weeks of a busy desk, enough for Settings > Usage and cost to chart a 30 day window.
export const KEEP = 200;
export type Kind = "read" | "sync" | "agent" | "followup" | "document";
export type By = "claude" | "openai" | "local";
export type Entry = {
  id: string; at: string; kind: Kind; ok: boolean; ms: number;
  by: By | null; fellBack: boolean;
  found?: number; sealed?: number; flagged?: number; steps?: number;
  proposalIds?: string[];
  /** Tokens the call spent, per model (counts only). Missing on entries logged before metering, and on the built-in reader. */
  usage?: Usage[];
};

const KINDS: Kind[] = ["read", "sync", "agent", "followup", "document"];
const BYS: By[] = ["claude", "openai", "local"];
const count = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : undefined);

/** Newest first, capped. A retried or re-synced meeting returns the proposals it already stored (R12):
 *  those ids stay with the first entry, so one proposal's outcome is never counted twice. */
export function append(list: Entry[], e: Entry): Entry[] {
  const seen = new Set(list.flatMap((x) => x.proposalIds ?? []));
  const fresh = e.proposalIds ? { ...e, proposalIds: e.proposalIds.filter((id) => !seen.has(id)) } : e;
  return [fresh, ...list.filter((x) => x.id !== e.id)].slice(0, KEEP);
}

/** Read a stored log, keeping only well-formed fields (anything else is dropped, never shown). */
export function parseLog(raw: string | null): Entry[] {
  try {
    const v = JSON.parse(raw ?? "[]");
    if (!Array.isArray(v)) return [];
    const out: Entry[] = [];
    for (const x of v) {
      if (!x || typeof x !== "object" || typeof x.id !== "string" || typeof x.at !== "string" || !KINDS.includes(x.kind)) continue;
      out.push({
        id: x.id, at: x.at, kind: x.kind, ok: x.ok === true, ms: count(x.ms) ?? 0,
        by: BYS.includes(x.by) ? x.by : null, fellBack: x.fellBack === true,
        found: count(x.found), sealed: count(x.sealed), flagged: count(x.flagged), steps: count(x.steps),
        proposalIds: Array.isArray(x.proposalIds) ? x.proposalIds.filter((s: unknown): s is string => typeof s === "string").slice(0, 60) : undefined,
        usage: Array.isArray(x.usage) && x.usage.length ? cleanUsage(x.usage) : undefined,
      });
    }
    return out.slice(0, KEEP);
  } catch { return []; }
}

/** What became of the proposals one reading made: still waiting, approved onto the board, or neither
 *  (turned down, or approved by someone else into a card this person cannot see). */
export function outcomes(e: Entry, waiting: ReadonlySet<string>, onBoard: ReadonlySet<string>) {
  const ids = e.proposalIds ?? [];
  let w = 0, b = 0;
  for (const id of ids) { if (waiting.has(id)) w++; else if (onBoard.has(id)) b++; }
  return { waiting: w, onBoard: b, gone: ids.length - w - b };
}

/** Totals for the panel header. */
export function totals(list: Entry[]) {
  return {
    calls: list.length,
    failed: list.filter((e) => !e.ok).length,
    fellBack: list.filter((e) => e.fellBack).length,
    sealed: list.reduce((n, e) => n + (e.sealed ?? 0), 0),
  };
}
