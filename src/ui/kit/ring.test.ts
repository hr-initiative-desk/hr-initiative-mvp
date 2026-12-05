import { describe, expect, it } from "vitest";
import { ringArcs, ringShare } from "./ring";

describe("ringShare", () => {
  it("is the share of the total", () => {
    expect(ringShare(1, 4)).toBe(0.25);
    expect(ringShare(3, 3)).toBe(1);
  });
  it("is 0 for an empty project instead of NaN", () => {
    expect(ringShare(0, 0)).toBe(0);
    expect(ringShare(Number.NaN, 4)).toBe(0);
  });
  it("never passes full or drops below empty", () => {
    expect(ringShare(5, 4)).toBe(1);
    expect(ringShare(-1, 4)).toBe(0);
  });
});

describe("ringArcs", () => {
  it("lays arcs end to end", () => {
    expect(ringArcs([1, 2], 4)).toEqual([{ start: 0, length: 0.25 }, { start: 0.25, length: 0.5 }]);
  });
  it("never draws past a full turn, even with bad counts", () => {
    const arcs = ringArcs([3, 3], 4);
    expect(arcs[1]).toEqual({ start: 0.75, length: 0.25 });
  });
});
