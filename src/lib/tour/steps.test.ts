import { describe, it, expect } from "vitest";
import { TOUR_STEPS } from "./steps";
import { copy } from "@/ui/copy";
import { speakable } from "@/lib/voice/script";

describe("the tour with Sprig", () => {
  it("has fourteen stops, each with its own words and a known page", () => {
    expect(TOUR_STEPS).toHaveLength(14);
    expect(new Set(TOUR_STEPS.map((s) => s.key)).size).toBe(14);
    for (const s of TOUR_STEPS) {
      const words = copy.tour.steps[s.key as keyof typeof copy.tour.steps];
      expect(words, s.key).toBeTruthy();
      expect(words.h.length).toBeGreaterThan(3);
      expect(words.b.length).toBeGreaterThan(20);
      expect(["/", "/intake", "/work", "/people"]).toContain(s.path);
    }
  });

  it("ends by pointing at the AI help dial (manual is Suggest) and then at Sprig daily", () => {
    const [dial, daily] = TOUR_STEPS.slice(-2);
    expect(dial.target).toBe('[data-guide="agentic"]');
    expect(copy.tour.steps.dial.b).toMatch(/Suggest/);
    expect(daily.target).toBe("[data-guide-switch]");
    expect(copy.tour.steps.daily.b.toLowerCase()).toMatch(/you always give the yes/);
  });

  it("every spoken line passes the voice net", () => {
    for (const s of Object.values(copy.tour.steps)) expect(speakable(s.b).ok, s.h).toBe(true);
  });

  it("never promises what the desk does not do: no scoring, no reading sealed work, no vendor names", () => {
    const all = Object.values(copy.tour.steps).map((s) => `${s.h} ${s.b}`).join(" ").toLowerCase();
    expect(all).not.toMatch(/\b(score|scores|rank|ranks|performance rating)\b/);
    expect(all).not.toMatch(/granola|tactiq|openai|claude|elevenlabs/);
    expect(all).toMatch(/never a rating/);
    expect(copy.tour.steps.ask.b.toLowerCase()).toMatch(/never reads sealed/);
  });
});
