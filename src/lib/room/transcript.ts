// Room transcript helpers: typed notes (the fallback when speech or the live room is unavailable) and the hand-off to the desk.
// Others' lines go to the desk masked exactly as the room shows them; your own words go as you said them.
import { maskSensitive } from "@/lib/sensitivity";

export const MAX_LINE = 2000;
export const HIDDEN = "[sensitive, hidden]";
export const DESK_HANDOFF_KEY = "hrid-room-notes-v1";

export type Line = { id: string; who: string; name: string; text: string; at: number; mine: boolean; typed: boolean; raw?: string; sample?: boolean };

const newId = () => (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `l${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`);
export const clean = (s: string) => s.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_LINE);

/** A typed line from the signed-in person, or null for blank input. */
export function typedLine(text: string, me: { id: string; name: string }, at = Date.now()): Line | null {
  const t = clean(text);
  return t ? { id: newId(), who: me.id, name: me.name, text: t, at, mine: true, typed: true } : null;
}

/** What the room shows for a line. */
export const shown = (l: Line) => (l.mine ? l.text : maskSensitive(l.text, HIDDEN));

/** Transcript text for the desk's notes box, one "Name: words" line per entry. */
export function toDeskNotes(lines: Line[]): string {
  // A sample teammate (the demo invite) is named as a sample, so nothing on the desk passes for a real person's words.
  return lines.map((l) => `${clean(l.name)}${l.sample ? " (sample)" : ""}: ${shown(l)}`).join("\n");
}
