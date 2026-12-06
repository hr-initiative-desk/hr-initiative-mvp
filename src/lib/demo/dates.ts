// Demo dates follow the day the demo is loaded (Mo, Dec 6): the script is written as if today were DEMO_ANCHOR, and every
// date in it (ISO dates and "Dec 9" style dates in notes, quotes and raw due text) moves by the same number of days.
// So a desk loaded on any day looks the same: two cards due in the next few days, nothing overdue, the rest well ahead.
// Pure and deterministic for a given day. Weekday words ("on Monday") are not used in the script, so nothing drifts.
import type { DemoMeeting } from "./script";

/** The day the script is written for. */
export const DEMO_ANCHOR = "2026-12-06";

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY = 86_400_000;
const utc = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return Date.UTC(y, m - 1, d); };
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Whole days from the anchor to `today` (a YYYY-MM-DD local day). */
export const demoOffset = (today: string) => Math.round((utc(today) - utc(DEMO_ANCHOR)) / DAY);

const ISO_RE = /\b(\d{4})-(\d{2})-(\d{2})\b/g;
const SHORT_RE = new RegExp(`\\b(${MON.join("|")}) (\\d{1,2})\\b`, "g");
const anchorYear = Number(DEMO_ANCHOR.slice(0, 4));

/** Moves every date in one string by `days`. Short dates ("Dec 9") are read in the anchor's year. */
export function shiftText(s: string, days: number): string {
  if (!days) return s;
  return s
    .replace(ISO_RE, (_, y, m, d) => iso(Date.UTC(Number(y), Number(m) - 1, Number(d)) + days * DAY))
    .replace(SHORT_RE, (_, mon: string, d: string) => {
      const t = new Date(Date.UTC(anchorYear, MON.indexOf(mon), Number(d)) + days * DAY);
      return `${MON[t.getUTCMonth()]} ${t.getUTCDate()}`;
    });
}

/** A deep copy of any plain value with every string's dates moved by `days`. */
function shiftAll<T>(v: T, days: number): T {
  if (typeof v === "string") return shiftText(v, days) as T;
  if (Array.isArray(v)) return v.map((x) => shiftAll(x, days)) as T;
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === "key" || k === "temp_id" ? x : shiftAll(x, days)])) as T;
  return v;
}

/** The demo meetings as of `today`. The idempotency keys and temp ids never change, so a second load still adds nothing. */
export const demoMeetingsFor = (meetings: readonly DemoMeeting[], today: string): DemoMeeting[] => meetings.map((m) => shiftAll(m, demoOffset(today)));

/** The demo goal dates as of `today`. */
export const demoGoalsFor = (goals: readonly { project: string; date: string }[], today: string) => goals.map((g) => ({ ...g, date: shiftText(g.date, demoOffset(today)) }));
