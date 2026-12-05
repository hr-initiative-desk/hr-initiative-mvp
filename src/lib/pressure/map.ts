// The pressure map on Work (Version 3 mockup): urgency across, reach up. Pure, unit tested.
// Reach is how many people a card names (RASCI), a fact about the work, never a judgment of anyone.
// Anything not explicitly unsealed, and anything done, is dropped here, so a sealed card never gets a dot.
import { daysUntil } from "@/ui/format";

export type Quadrant = "act" | "clear" | "protect" | "warm";
export const QUADRANTS: Quadrant[] = ["act", "clear", "protect", "warm"];
export type PressureInput = { id: string; title: string; dueDate: string | null; sealed: boolean; done: boolean; kind: "card" | "proposal"; reach: number; fn: string };
/** x: 0 (three weeks or more) to 21 (due now or late), null for no date. y: reach clamped to 1..4. */
export type PressurePoint = PressureInput & { days: number | null; x: number | null; y: number; quadrant: Quadrant };

export const SOON_DAYS = 7;
export const WIDE_REACH = 3;

export function quadrantOf(days: number | null, reach: number): Quadrant {
  const soon = days !== null && days <= SOON_DAYS;
  const wide = reach >= WIDE_REACH;
  return soon ? (wide ? "act" : "clear") : wide ? "protect" : "warm";
}

export function pressurePoints(input: PressureInput[], now: Date): PressurePoint[] {
  return input.filter((i) => i.sealed === false && !i.done).map((i) => {
    const d = i.dueDate ? daysUntil(i.dueDate, now) : NaN;
    const days = Number.isNaN(d) ? null : d;
    return {
      ...i,
      days,
      x: days === null ? null : Math.max(0, Math.min(21, 21 - days)),
      y: Math.max(1, Math.min(4, i.reach)),
      quadrant: quadrantOf(days, i.reach),
    };
  });
}
