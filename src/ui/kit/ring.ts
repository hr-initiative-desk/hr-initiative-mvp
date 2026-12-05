// Pure geometry for ProgressRing, kept apart so it can be tested without a browser.
export const RING_R = 18;
export const RING_C = 2 * Math.PI * RING_R;

/** A share from 0 to 1, and 0 for an empty project instead of NaN. */
export function ringShare(value: number, total: number): number {
  if (!(total > 0) || !Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value / total));
}

/** Arcs laid end to end around the ring, as shares. Together they never pass a full turn. */
export function ringArcs(values: readonly number[], total: number): { start: number; length: number }[] {
  let start = 0;
  return values.map((v) => {
    const length = Math.min(ringShare(v, total), 1 - start);
    const arc = { start, length };
    start += length;
    return arc;
  });
}
