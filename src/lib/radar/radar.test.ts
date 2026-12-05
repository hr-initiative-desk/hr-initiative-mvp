import { describe, it, expect } from "vitest";
import { RINGS, bucketOf, radarPoints } from "./radar";

const now = new Date(2026, 11, 5, 9);

describe("due radar", () => {
  it("buckets by due date: this week (and late), next week, later, no date", () => {
    expect(bucketOf("2026-12-01", now)).toBe(0);
    expect(bucketOf("2026-12-12", now)).toBe(0);
    expect(bucketOf("2026-12-13", now)).toBe(1);
    expect(bucketOf("2026-12-19", now)).toBe(1);
    expect(bucketOf("2026-12-20", now)).toBe(2);
    expect(bucketOf(null, now)).toBe(3);
  });

  it("places every point inside its ring, never a sealed one", () => {
    const pts = radarPoints([
      { id: "a", title: "Send the benefits guide", dueDate: "2026-12-06", sealed: false, kind: "card", complete: true, fn: "TR" },
      { id: "b", title: "Book the trainer", dueDate: null, sealed: false, kind: "proposal", complete: false, fn: "PD" },
      { id: "c", title: "Cover Marcus", dueDate: "2026-12-06", sealed: true, kind: "card", complete: true, fn: "ER" },
    ], now, 200);
    expect(pts.map((p) => p.id)).toEqual(["a", "b"]);
    const rings = RINGS.map((f) => f * 200);
    for (const p of pts) {
      const r = Math.hypot(p.x, p.y);
      expect(r).toBeLessThanOrEqual(rings[p.bucket] + 0.001);
      expect(r).toBeGreaterThanOrEqual(p.bucket ? rings[p.bucket - 1] : 0);
    }
  });

  it("keeps a crowded week apart: no two dots closer than a dot width", () => {
    const many = Array.from({ length: 9 }, (_, k) => ({ id: `w${k}`, title: `Task ${k}`, dueDate: "2026-12-08", sealed: false, kind: "card" as const, complete: true, fn: "TA" }));
    const pts = radarPoints(many, now, 180);
    for (const a of pts) for (const b of pts) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(22);
  });

});
