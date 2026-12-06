import { describe, expect, it } from "vitest";
import { covers, fitRing, placeCard } from "./place";

const card = (s: { left: number; top: number }, w = 340, h = 200) => ({ left: s.left, top: s.top, width: w, height: h });

describe("placeCard", () => {
  it("goes to the right of a small target with room", () => {
    const t = { left: 100, top: 200, width: 200, height: 40 };
    const s = placeCard(t, 340, 200, 1280, 800);
    expect(s.left).toBeGreaterThan(300);
    expect(covers(card(s), t)).toBe(false);
  });
  it("goes left when the target hugs the right edge", () => {
    const t = { left: 1100, top: 20, width: 160, height: 40 };
    const s = placeCard(t, 340, 200, 1280, 800);
    expect(covers(card(s), t)).toBe(false);
  });
  it("never covers a wide panel that fills the middle of the screen", () => {
    const t = { left: 260, top: 120, width: 900, height: 400 };
    const s = placeCard(t, 340, 200, 1280, 800);
    expect(covers(card(s), t)).toBe(false);
  });
  it("covers as little as it can when the target is bigger than the screen", () => {
    const t = { left: 0, top: 0, width: 1280, height: 800 };
    const s = placeCard(t, 340, 200, 1280, 800);
    expect(s.left).toBeGreaterThanOrEqual(12);
  });
  it("docks at the bottom on a phone when the target is high, at the top when it is low", () => {
    const high = { left: 16, top: 80, width: 358, height: 120 };
    const low = { left: 16, top: 600, width: 358, height: 120 };
    const a = placeCard(high, 366, 220, 390, 844);
    const b = placeCard(low, 366, 220, 390, 844);
    expect(a.top).toBeGreaterThan(500);
    expect(b.top).toBe(12);
    expect(covers(card(a, 366, 220), high)).toBe(false);
    expect(covers(card(b, 366, 220), low)).toBe(false);
  });
  it("rests in a corner with no target", () => {
    expect(placeCard(null, 340, 200, 1280, 800)).toEqual({ left: 1280 - 340 - 12, top: 800 - 200 - 12 });
  });
});

describe("fitRing", () => {
  it("on a phone, trims a tall panel's ring so the docked card covers none of it", () => {
    const tall = { left: 10, top: 10, width: 370, height: 700 };
    const ring = fitRing(tall, 260, 390, 844);
    const s = placeCard(ring, 366, 260, 390, 844);
    expect(ring.height).toBeLessThan(700);
    expect(covers(card(s, 366, 260), ring)).toBe(false);
  });
  it("leaves the ring alone on a wide screen", () => {
    const r = { left: 10, top: 10, width: 370, height: 700 };
    expect(fitRing(r, 260, 1280, 800)).toBe(r);
  });
  it("on a phone, a tall panel low on the screen at the end of the page gets its top ringed and the card docked below", () => {
    const low = { left: 10, top: 297, width: 370, height: 464 };
    const ring = fitRing(low, 385, 390, 844);
    const s = placeCard(ring, 366, 385, 390, 844);
    expect(ring.top).toBe(297);
    expect(ring.height).toBeGreaterThanOrEqual(48);
    expect(covers(card(s, 366, 385), ring)).toBe(false);
  });

  it("leaves a panel that starts below the top dock whole", () => {
    const r = { left: 10, top: 500, width: 370, height: 300 };
    expect(fitRing(r, 260, 390, 844)).toBe(r);
  });
});
