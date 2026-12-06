// Where a presenter card goes (the Tour and the Daily helper share this). The rule the team asked for: the card never
// sits on the thing it points at. Pure: rectangles in, a position out, so it is tested without a browser.
export type Rect = { left: number; top: number; width: number; height: number };
export type Spot = { left: number; top: number };

const GAP = 18;
const EDGE = 12;
/** Phones and narrow windows use a top or bottom dock instead of a spot beside the target. */
export const WIDE = 861;

const overlap = (a: Rect, b: Rect) => {
  const w = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
  const h = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
  return w > 0 && h > 0 ? w * h : 0;
};
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * Picks a spot for a card of size (cw, ch) next to `target` inside a W x H viewport. Tries right, left, below, above,
 * then the four corners, and takes the first that covers none of the target; if every spot covers some of it (a target
 * bigger than the screen), the one that covers the least. With no target the card rests in the bottom right corner.
 */
export function placeCard(target: Rect | null, cw: number, ch: number, W: number, H: number): Spot {
  const maxL = Math.max(EDGE, W - cw - EDGE), maxT = Math.max(EDGE, H - ch - EDGE);
  if (!target) return W >= WIDE ? { left: maxL, top: maxT } : { left: EDGE, top: maxT };
  const t = target;
  const tryAt = (l: number, tp: number): Spot => ({ left: clamp(l, EDGE, maxL), top: clamp(tp, EDGE, maxT) });
  const wide = W >= WIDE;
  const spots: Spot[] = wide
    ? [
        tryAt(t.left + t.width + GAP, t.top),
        tryAt(t.left - cw - GAP, t.top),
        tryAt(t.left, t.top + t.height + GAP),
        tryAt(t.left, t.top - ch - GAP),
        tryAt(maxL, maxT), tryAt(EDGE, maxT), tryAt(maxL, EDGE), tryAt(EDGE, EDGE),
      ]
    // Narrow: a full width dock at the bottom, or at the top when the target sits low on the screen.
    : t.top + t.height / 2 > H / 2 ? [tryAt(EDGE, EDGE), tryAt(EDGE, maxT)] : [tryAt(EDGE, maxT), tryAt(EDGE, EDGE)];
  let best = spots[0], least = Infinity;
  for (const s of spots) {
    // A spot only counts as clear if the card really fits there (the clamp can push it back over the target).
    const o = overlap({ left: s.left, top: s.top, width: cw, height: ch }, t);
    if (o === 0) return s;
    if (o < least) { least = o; best = s; }
  }
  return best;
}

/**
 * On a phone a tall panel can leave no room for the card below it. Then the ring marks the top of the panel (its
 * heading and first lines), down to just above the docked card, so the card still covers none of what is ringed.
 */
export function fitRing(ring: Rect, ch: number, W: number, H: number): Rect {
  if (W >= WIDE) return ring;
  const room = H - ch - EDGE - GAP - Math.max(ring.top, 0);
  // It fits above a bottom dock, or it starts below a top dock: ring it whole.
  if (ring.height <= room || ring.top >= ch + EDGE + GAP) return ring;
  // Otherwise (a tall panel the page cannot scroll any higher, near its end) ring its top part and dock below it.
  return { ...ring, height: Math.max(48, room) };
}

/** True when two rectangles share any area: the e2e checks use it to prove the card never covers its target. */
export const covers = (a: Rect, b: Rect) => overlap(a, b) > 0;
