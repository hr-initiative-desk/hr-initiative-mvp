// R-Tier 1 (grounding). Deterministic date arithmetic for relative due phrases. The model reads the phrase; the code works out
// the date, so "EOW" in a Tuesday meeting is that Friday, every time. Returns null for anything it cannot be sure about,
// and then the post-pass keeps the model's reading (still grounded by the raw text check).
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

const parse = (iso: string) => {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return Number.isNaN(d.getTime()) || d.getUTCDate() !== +m[3] ? null : d;
};
const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);
/** Monday of the week holding d (weeks run Monday to Sunday). */
const monday = (d: Date) => addDays(d, -((d.getUTCDay() + 6) % 7));
const valid = (y: number, mo: number, day: number) => mo >= 1 && mo <= 12 && day >= 1 && day <= new Date(Date.UTC(y, mo, 0)).getUTCDate();

/** A month and day with no year: the meeting's year, or the next one when that date is more than 60 days before the meeting. */
function monthDay(meeting: Date, mo: number, day: number): string | null {
  let y = meeting.getUTCFullYear();
  if (!valid(y, mo, day)) return null;
  if (Date.UTC(y, mo - 1, day) < meeting.getTime() - 60 * 86_400_000) y += 1;
  if (!valid(y, mo, day)) return null;
  // More than about six months ahead is more likely a past date or a typo than a deadline: leave it to a person.
  const at = Date.UTC(y, mo - 1, day);
  return at > meeting.getTime() + 180 * 86_400_000 ? null : iso(new Date(at));
}

export function resolveRelative(raw: string, meetingDate: string): string | null {
  const meeting = parse(meetingDate);
  if (!meeting) return null;
  const s = raw.toLowerCase().replace(/[.,!?]+$/g, "").replace(/\s+/g, " ").trim().replace(/^(by|on|before|due|until|for)\s+/, "").replace(/^the\s+/, "");
  if (!s) return null;
  const friday = (weeks: number) => iso(addDays(monday(meeting), 4 + 7 * weeks));

  if (/^(today|eod|end of (the )?day|cob|close of business)$/.test(s)) return iso(meeting);
  if (/^tomorrow$/.test(s)) return iso(addDays(meeting, 1));
  // Said on a weekend, "this week" could mean the one ending or the one starting: too unsure to date.
  if (/^(eow|end of (the |this )?week|this week)$/.test(s)) return meeting.getUTCDay() % 6 === 0 ? null : friday(0);
  if (/^(end of next week|next week)$/.test(s)) return friday(1);
  if (/^(eom|end of (the |this )?month)$/.test(s)) return iso(new Date(Date.UTC(meeting.getUTCFullYear(), meeting.getUTCMonth() + 1, 0)));

  const wd = s.match(/^(next |this )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)$/);
  if (wd) {
    const target = DAYS.indexOf(wd[2]);
    if (wd[1] === "next ") return iso(addDays(monday(meeting), 7 + ((target + 6) % 7)));
    let diff = (target - meeting.getUTCDay() + 7) % 7;
    if (diff === 0) diff = 7;
    return iso(addDays(meeting, diff));
  }

  const md = s.match(/^(\d{1,2})\/(\d{1,2})$/);
  if (md) return monthDay(meeting, +md[1], +md[2]);
  const named = s.match(/^([a-z]{3,9})\.? (\d{1,2})(?:st|nd|rd|th)?$/);
  if (named) {
    const k = MONTHS.indexOf(named[1].slice(0, 3));
    const full = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"][k];
    if (k >= 0 && (named[1].length === 3 || named[1] === full || (named[1] === "sept" && k === 8))) return monthDay(meeting, k + 1, +named[2]);
  }
  return null;
}
