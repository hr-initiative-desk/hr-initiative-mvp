import { describe, it, expect } from "vitest";
import { TOUR_STEPS } from "./steps";
import { copy } from "@/ui/copy";

describe("guided tour", () => {
  it("has twelve stops, each with its own words and a known page", () => {
    expect(TOUR_STEPS).toHaveLength(12);
    expect(new Set(TOUR_STEPS.map((s) => s.key)).size).toBe(12);
    for (const s of TOUR_STEPS) {
      const words = copy.tour.steps[s.key as keyof typeof copy.tour.steps];
      expect(words, s.key).toBeTruthy();
      expect(words.h.length).toBeGreaterThan(3);
      expect(words.b.length).toBeGreaterThan(20);
      expect(["/", "/intake", "/work", "/people"]).toContain(s.path);
    }
  });

  it("never promises what the desk does not do: no scoring, no reading sealed work", () => {
    const all = Object.values(copy.tour.steps).map((s) => `${s.h} ${s.b}`).join(" ").toLowerCase();
    expect(all).not.toMatch(/\b(score|scores|rank|ranks|performance rating)\b/);
    expect(all).toMatch(/never a rating/);
    expect(copy.tour.steps.ask.b.toLowerCase()).toMatch(/never reads sealed/);
  });
});
