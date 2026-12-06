// The agentic dial: how much the desk does on a proposal before a person looks at it.
//   suggest  The desk names a likely owner; the person presses "Use".
//   fill     The desk fills a blank owner and a blank due date itself, marked "AI filled" with its reason,
//            with a dropdown to change it and an Undo that leaves the field blank.
//   lineup   Shown as "Auto" (renamed from "Line up"; the stored key stays "lineup"). Everything "fill" does, plus low risk cards (stated in full by the notes, nothing flagged) go to the
//            board by themselves after a hold with Stop, and the rest that are complete wait first, marked "Ready", for one press.
// What runs by itself is decided by risk, not a blanket rule: src/lib/agentic/risk.ts (Mo, 2026-12-06, D-006).
// Still enforced here: sealed cards and cards about one person are never filled or lined up; every fill carries a
// reason and can be undone; the dial changes proposals only, never an approved card.
// Pure functions only: the hook that stores the setting lives in src/components/desk/useAgentic.ts.
import type { Proposal } from "@/lib/extraction/postpass";
import type { Profile } from "@/lib/people/profiles";
import { suggestOwner } from "@/lib/people/suggest";

export const LEVELS = ["suggest", "fill", "lineup"] as const;
export type Level = (typeof LEVELS)[number];
export const DEFAULT_LEVEL: Level = "fill";
export const isLevel = (v: unknown): v is Level => typeof v === "string" && (LEVELS as readonly string[]).includes(v);
/**
 * A saved value read back as a level. The top stop is called "Auto" on screen (renamed from "Line up", Mo, 2026-12-06)
 * but is still stored as "lineup", so nobody's saved choice resets; "auto" (or any casing, or "line up") reads as the
 * same stop, so a value written by a newer build or by hand never falls back to the default either.
 */
export function toLevel(v: unknown): Level | null {
  if (typeof v !== "string") return null;
  const t = v.trim().toLowerCase().replace(/[\s_-]+/g, "");
  if (t === "auto" || t === "lineup") return "lineup";
  if (t === "fillin") return "fill";
  return isLevel(t) ? t : null;
}
/** Fills happen at "fill" and above. */
export const fills = (l: Level) => l !== "suggest";

/** Only standard cards about no one person can be filled or lined up. Sealed and personal work stays with a person. */
export function canFill(p: Proposal): boolean {
  return p.sensitivity.level === "standard" && p.sensitivity.categories.length === 0;
}

export type OwnerWhy = { kind: "area"; area: string } | { kind: "area_title"; area: string; word: string } | { kind: "title"; word: string };
export type DueWhy = { kind: "asap"; raw: string } | { kind: "soon"; raw: string } | { kind: "vague"; raw: string } | { kind: "none" }
  /** The default would land after the project's goal date (R22), so the goal date is used instead. */
  | { kind: "goal"; project: string; date: string };
export type Fill = { owner?: { name: string; why: OwnerWhy }; due?: { date: string; why: DueWhy; days: number } };

const DAY = 86_400_000;
const parse = (iso: string | null | undefined) => {
  const m = iso?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
};
const iso = (d: Date) => d.toISOString().slice(0, 10);
/** n working days after d (Monday to Friday). */
function workdays(d: Date, n: number): Date {
  let at = d;
  for (let k = 0; k < n; ) { at = new Date(at.getTime() + DAY); if (at.getUTCDay() % 6 !== 0) k++; }
  return at;
}

/**
 * A due date for a card with none. Counted from the later of the meeting and today, so an old meeting never gets a date in the past.
 * "ASAP" style words get 2 working days, "soon" 5, anything else (or nothing said) 10: two working weeks, the desk's default.
 */
export function suggestDue(raw: string | null | undefined, meetingDate: string | null | undefined, today: string): Fill["due"] | null {
  const base = [parse(meetingDate), parse(today)].filter((d): d is Date => !!d).sort((a, b) => b.getTime() - a.getTime())[0];
  if (!base) return null;
  const said = raw?.trim() ?? "";
  const why: DueWhy = !said ? { kind: "none" }
    : /\b(asap|urgent|urgently|right away|immediately|top priority)\b/i.test(said) ? { kind: "asap", raw: said }
    : /\b(soon|shortly|quickly|this sprint)\b/i.test(said) ? { kind: "soon", raw: said }
    : { kind: "vague", raw: said };
  const days = why.kind === "asap" ? 2 : why.kind === "soon" ? 5 : 10;
  return { date: iso(workdays(base, days)), why, days };
}

/** What the desk fills on one proposal at this level. Empty when the level is "suggest" or the card is not fillable. */
export function fillFor(p: Proposal, o: { level: Level; profiles: readonly Profile[]; meetingDate: string | null | undefined; today: string; goal?: { project: string; date: string } | null }): Fill {
  if (!fills(o.level) || !canFill(p)) return {};
  const out: Fill = {};
  if (!p.owner.name?.trim()) {
    const s = suggestOwner({ title: p.title, detail: p.detail, sourceQuote: p.source_quote, hrFunction: p.hr_function, ownerName: p.owner.name }, o.profiles);
    if (s?.kind === "pick") {
      const why: OwnerWhy = s.because === "area" ? { kind: "area", area: s.area! } : s.because === "area_title" ? { kind: "area_title", area: s.area!, word: s.word! } : { kind: "title", word: s.word! };
      out.owner = { name: s.name, why };
    }
  }
  if (!p.due.date) {
    const d = suggestDue(p.due.raw, o.meetingDate, o.today);
    // Never past the project's goal date: nothing waits on a new card yet, so the goal is its latest safe day.
    if (d && o.goal && o.goal.date >= o.today && d.date > o.goal.date) out.due = { date: o.goal.date, why: { kind: "goal", project: o.goal.project, date: o.goal.date }, days: d.days };
    else if (d) out.due = d;
  }
  return out;
}

/** Lined up: complete (owner and date, filled or said), safe, and with nothing the checks flagged. */
export function ready(p: Proposal, owner: string, due: string): boolean {
  return canFill(p) && !!owner.trim() && !!due && p.flags.length === 0;
}
