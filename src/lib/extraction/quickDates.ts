// Quick picks for a card with no due date: a person taps one instead of opening a date picker. Worked out from today, by the same
// arithmetic the reader uses for "by Friday", so "Friday" on a chip and "Friday" in the notes mean the same day. Pure.
import { resolveRelative } from "./relative";

export type QuickDate = { key: "today" | "tomorrow" | "friday" | "nextFriday" | "endOfMonth"; date: string };

/** Today's date (yyyy-mm-dd) in the person's own time zone. */
export const localToday = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

/** Up to five distinct dates, soonest first. A pick that lands on the same day as an earlier one is left out. */
export function quickDates(today: string): QuickDate[] {
  const keys: [QuickDate["key"], string][] = [["today", "today"], ["tomorrow", "tomorrow"], ["friday", "friday"], ["nextFriday", "next friday"], ["endOfMonth", "end of month"]];
  const out: QuickDate[] = [];
  for (const [key, phrase] of keys) {
    const date = resolveRelative(phrase, today);
    if (date && !out.some((q) => q.date === date)) out.push({ key, date });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
