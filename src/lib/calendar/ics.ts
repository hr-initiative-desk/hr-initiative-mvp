// Due dates (and scheduled rooms) as an .ics file (RFC 5545), so they land in any calendar: Google, Outlook, Apple.
// Ported from Talent Brand Studio's icsCalendar.ts. All-day dates stay plain strings so a due date never shifts with
// the viewer's time zone; timed events are written in UTC. Pure: no browser or server APIs, shared by every caller.

export type IcsEvent = {
  /** Stable per thing (card id, room id), so a second import updates the event instead of adding a copy. */
  uid: string;
  title: string;
  /** All-day event on this date (YYYY-MM-DD). Use either date, or start and end. */
  date?: string;
  /** Timed event (ISO date-times). */
  start?: string;
  end?: string;
  description?: string;
  url?: string;
  location?: string;
  /** A calendar alert this many minutes before the start (for an all-day event, before midnight that day). */
  alarmMinutes?: number;
  /** Marks the event private in calendars that honor CLASS. */
  private?: boolean;
};

const CRLF = "\r\n";
const encoder = new TextEncoder();

export const escapeText = (s: string) =>
  s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r\n|\r|\n/g, "\\n");

/** Folds at 75 octets, on whole characters. Continuation lines start with one space, which counts. */
export function fold(line: string): string {
  const out: string[] = [];
  let current = "";
  let octets = 0;
  for (const ch of line) {
    const size = encoder.encode(ch).length;
    if (octets + size > 75) {
      out.push(current);
      current = " ";
      octets = 1;
    }
    current += ch;
    octets += size;
  }
  out.push(current);
  return out.join(CRLF);
}

const compact = (iso: string) => iso.replaceAll("-", "");
const isDate = (s: string | undefined): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

function nextDay(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

/** 2026-12-06T14:30:00.000Z -> 20261206T143000Z */
export const utcStamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");

function alarm(minutes: number, title: string): string[] {
  const m = Math.max(0, Math.round(minutes));
  const h = Math.floor(m / 60);
  const rest = m % 60;
  const dur = `-PT${h ? `${h}H` : ""}${rest || !h ? `${rest}M` : ""}`;
  return ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${escapeText(title)}`, `TRIGGER:${dur}`, "END:VALARM"];
}

/** One VEVENT's lines, or none when the event has no usable date. */
function eventLines(e: IcsEvent, stamp: string): string[] {
  let when: string[];
  if (isDate(e.date)) {
    when = [`DTSTART;VALUE=DATE:${compact(e.date)}`, `DTEND;VALUE=DATE:${compact(nextDay(e.date))}`];
  } else {
    const s = e.start ? new Date(e.start) : null;
    if (!s || Number.isNaN(s.getTime())) return [];
    const en = e.end ? new Date(e.end) : null;
    const end = en && !Number.isNaN(en.getTime()) && en > s ? en : new Date(s.getTime() + 30 * 60_000);
    when = [`DTSTART:${utcStamp(s)}`, `DTEND:${utcStamp(end)}`];
  }
  return [
    "BEGIN:VEVENT",
    `UID:${e.uid.replace(/[^\w.@-]/g, "-")}@hrinitiativedesk`,
    `DTSTAMP:${stamp}`,
    ...when,
    `SUMMARY:${escapeText(e.title)}`,
    ...(e.description ? [`DESCRIPTION:${escapeText(e.description)}`] : []),
    ...(e.location ? [`LOCATION:${escapeText(e.location)}`] : []),
    ...(e.url && /^https?:\/\//.test(e.url) ? [`URL:${e.url}`] : []),
    ...(e.private ? ["CLASS:PRIVATE"] : []),
    ...(typeof e.alarmMinutes === "number" ? alarm(e.alarmMinutes, e.title) : []),
    "END:VEVENT",
  ];
}

export function buildIcs(calName: string, events: readonly IcsEvent[], now = new Date()): string {
  const stamp = utcStamp(now);
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//HR Initiative Desk//Calendar//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${escapeText(calName)}`];
  for (const e of events) lines.push(...eventLines(e, stamp));
  lines.push("END:VCALENDAR");
  return lines.map(fold).join(CRLF) + CRLF;
}

/** A safe file name: "Open enrollment 2027" -> "open-enrollment-2027.ics". */
export function icsFileName(name: string): string {
  const base = name.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-").slice(0, 60);
  return `${base || "calendar"}.ics`;
}
