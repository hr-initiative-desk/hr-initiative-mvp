// Scheduling a live room ahead: one timed calendar event that links back to the room, plus the checks every path shares
// (the calendar file, invites for teammates a day before, and Google Calendar when it is connected). Pure: no browser or server APIs.
import type { IcsEvent } from "@/lib/calendar/ics";
import { schedule as t } from "@/ui/copy/roomInvite";

export const DURATIONS = [15, 30, 45, 60, 90] as const;
export const MAX_AHEAD_MS = 60 * 24 * 3_600_000;
export const MAX_TITLE = 120;

export type Slot = { start: Date; minutes: number; title: string };

/** The next whole half hour at least 15 minutes away, as the value of a datetime-local input (local time). */
export function defaultStart(now = new Date()): string {
  const d = new Date(now.getTime() + 15 * 60_000);
  d.setSeconds(0, 0);
  d.setMinutes(d.getMinutes() <= 30 ? 30 : 60);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Reads the form. Null start, a time in the past or more than 60 days out, or an odd length are refused with a reason. */
export function readSlot(input: { start: string; minutes: number; title: string }, now = new Date()): { ok: true; slot: Slot } | { ok: false; why: string } {
  const start = new Date(input.start);
  if (!input.start || Number.isNaN(start.getTime())) return { ok: false, why: t.badTime };
  if (start.getTime() < now.getTime() - 5 * 60_000) return { ok: false, why: t.past };
  if (start.getTime() > now.getTime() + MAX_AHEAD_MS) return { ok: false, why: t.tooFar };
  if (!(DURATIONS as readonly number[]).includes(input.minutes)) return { ok: false, why: t.badTime };
  const title = input.title.replace(/\s+/g, " ").trim().slice(0, MAX_TITLE) || t.defaultTitle;
  return { ok: true, slot: { start, minutes: input.minutes, title } };
}

/** The calendar event: same uid for the same start, so importing twice updates instead of copying. Names only, no notes. */
export function roomEvent(slot: Slot, origin: string, people: readonly string[] = []): IcsEvent {
  const end = new Date(slot.start.getTime() + slot.minutes * 60_000);
  const url = `${origin.replace(/\/$/, "")}/room`;
  return {
    uid: `room-${slot.start.getTime()}-${[...slot.title].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36)}`,
    title: slot.title,
    start: slot.start.toISOString(),
    end: end.toISOString(),
    url,
    location: url,
    description: [t.eventBody(url), people.length ? t.eventPeople(people.join(", ")) : ""].filter(Boolean).join("\n\n"),
    alarmMinutes: 10,
  };
}
