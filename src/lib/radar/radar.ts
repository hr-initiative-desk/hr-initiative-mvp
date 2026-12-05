// The due radar on Intake (Version 3 mockup): open work in rings by when it is due. Pure geometry, unit tested.
// Callers pass cards and proposals; anything not explicitly unsealed is dropped here, so a sealed one never gets a dot.
import { daysUntil } from "@/ui/format";

export const RINGS = [0.42, 0.66, 0.86, 1] as const;
export type RadarInput = { id: string; title: string; dueDate: string | null; sealed: boolean; kind: "card" | "proposal"; complete: boolean; fn: string };
export type RadarPoint = RadarInput & { bucket: 0 | 1 | 2 | 3; x: number; y: number; right: boolean };

/** 0 this week (or late), 1 next week, 2 later, 3 no date. */
export function bucketOf(due: string | null, now: Date): 0 | 1 | 2 | 3 {
  if (!due) return 3;
  const d = daysUntil(due, now);
  if (Number.isNaN(d)) return 3;
  return d <= 7 ? 0 : d <= 14 ? 1 : 2;
}

/** Points around a circle of radius R centered on 0,0. Each ring spreads its own points evenly around the full circle, so a busy week never stacks dots. */
export function radarPoints(input: RadarInput[], now: Date, R: number): RadarPoint[] {
  const list = input.filter((i) => i.sealed === false).map((i) => ({ ...i, bucket: bucketOf(i.dueDate, now) }))
    .sort((a, b) => a.bucket - b.bucket || (a.dueDate ?? "").localeCompare(b.dueDate ?? "") || a.title.localeCompare(b.title));
  const GAP = 0.9;
  const seen = [0, 0, 0, 0];
  const per = [0, 1, 2, 3].map((b) => list.filter((i) => i.bucket === b).length);
  return list.map((i) => {
    const k = seen[i.bucket]++;
    const n = per[i.bucket];
    // A gap at twelve o'clock keeps the ring names clear.
    const ang = -Math.PI / 2 + GAP / 2 + ((k + 0.5) * (2 * Math.PI - GAP)) / n;
    const lo = i.bucket ? RINGS[i.bucket - 1] : 0;
    // Inner ring: alternate two radii so a crowded week stays readable.
    const t = i.bucket === 0 ? (n > 5 ? (k % 2 ? 0.45 : 0.78) : 0.62) : (k % 2 ? 0.38 : 0.62);
    const r = R * (lo + (RINGS[i.bucket] - lo) * t);
    const x = r * Math.cos(ang), y = r * Math.sin(ang);
    return { ...i, x, y, right: x >= 0 };
  });
}
