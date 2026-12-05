import { describe, it, expect } from "vitest";
import { pressurePoints, quadrantOf, type PressureInput } from "./map";

const now = new Date(2026, 11, 5, 9);
const base: PressureInput = { id: "a", title: "Post the roles", dueDate: "2026-12-08", sealed: false, done: false, kind: "card", reach: 3, fn: "TA" };

describe("pressure map", () => {
  it("names the quadrant from due window (7 days) and reach (3 people)", () => {
    expect(quadrantOf(3, 3)).toBe("act");
    expect(quadrantOf(-2, 4)).toBe("act");
    expect(quadrantOf(7, 2)).toBe("clear");
    expect(quadrantOf(8, 3)).toBe("protect");
    expect(quadrantOf(null, 5)).toBe("protect");
    expect(quadrantOf(30, 1)).toBe("warm");
    expect(quadrantOf(null, 0)).toBe("warm");
  });

  it("never plots sealed or done work, and fails closed on anything not explicitly unsealed", () => {
    const pts = pressurePoints([
      base,
      { ...base, id: "s", sealed: true },
      { ...base, id: "d", done: true },
      { ...base, id: "u", sealed: undefined as unknown as boolean },
    ], now);
    expect(pts.map((p) => p.id)).toEqual(["a"]);
  });

  it("puts sooner further right, no date in its own band, and clamps reach to 1..4", () => {
    const [late, soon, far, none] = pressurePoints([
      { ...base, id: "late", dueDate: "2026-11-20", reach: 9 },
      { ...base, id: "soon", dueDate: "2026-12-06", reach: 0 },
      { ...base, id: "far", dueDate: "2027-02-01", reach: 2 },
      { ...base, id: "none", dueDate: null, reach: 1 },
    ], now);
    expect(late.x).toBe(21);
    expect(soon.x).toBeGreaterThan(far.x!);
    expect(far.x).toBe(0);
    expect(none.x).toBeNull();
    expect(late.y).toBe(4);
    expect(soon.y).toBe(1);
  });

  it("returns no field that rates a person", () => {
    const [p] = pressurePoints([base], now);
    expect(Object.keys(p).sort()).toEqual(["days", "done", "dueDate", "fn", "id", "kind", "quadrant", "reach", "sealed", "title", "x", "y"].sort());
  });
});
