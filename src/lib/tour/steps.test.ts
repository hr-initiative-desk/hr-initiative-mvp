import { describe, it, expect } from "vitest";
import { TOUR_STEPS } from "./steps";
import { copy } from "@/ui/copy";
import { speakable } from "@/lib/voice/script";

const keys = (kind: "quick" | "full") => TOUR_STEPS[kind].map((s) => s.key);

describe("the tour with Sprig", () => {
  it("comes in two lengths: a quick tour of eight stops and the full walkthrough of sixteen", () => {
    expect(TOUR_STEPS.quick).toHaveLength(8);
    expect(TOUR_STEPS.full).toHaveLength(16);
    for (const kind of ["quick", "full"] as const) {
      expect(new Set(keys(kind)).size).toBe(TOUR_STEPS[kind].length);
      for (const s of TOUR_STEPS[kind]) {
        const words = copy.tour.steps[s.key as keyof typeof copy.tour.steps];
        expect(words, s.key).toBeTruthy();
        expect(words.h.length).toBeGreaterThan(3);
        expect(words.b.length).toBeGreaterThan(20);
        expect([null, "/", "/intake", "/work", "/people", "/settings#connections"]).toContain(s.path);
      }
    }
  });

  it("the quick tour covers the PRD's jobs: the Desk, bring in a meeting, say yes, run the work, sealed work, the dial, Sprig daily", () => {
    expect(keys("quick")).toEqual(["hi", "ask", "sources", "yes", "views", "sealed", "dial", "daily"]);
    expect(copy.tour.steps.sealed.b).toMatch(/secret/);
    expect(copy.tour.quickLen).toMatch(/8 stops/);
    expect(copy.tour.fullLen).toMatch(/16 stops/);
  });

  it("flows forward: once the tour leaves a page it never comes back to it", () => {
    for (const kind of ["quick", "full"] as const) {
      const seen: string[] = [];
      for (const s of TOUR_STEPS[kind]) {
        if (!s.path || seen.at(-1) === s.path) continue;
        expect(seen, `${kind}: ${s.key}`).not.toContain(s.path);
        seen.push(s.path);
      }
    }
  });

  it("shows Pop out Sprig early in the full walkthrough (within the first four stops), pointing at the header button", () => {
    const i = keys("full").indexOf("popout");
    expect(i).toBeGreaterThanOrEqual(0);
    expect(i).toBeLessThan(4);
    expect(TOUR_STEPS.full[i].target).toBe('[data-tour="sprig-pop"]');
    const b = copy.tour.steps.popout.b.toLowerCase();
    expect(b).toMatch(/float over your other windows/);
    expect(b).toMatch(/counts/);
    expect(b).toMatch(/talk/);
    expect(b).toMatch(/approve/);
    expect(b).toMatch(/live room/);
  });

  it("both end by pointing at the AI help dial (manual is Suggest) and then at Sprig daily, from whatever page they are on", () => {
    for (const kind of ["quick", "full"] as const) {
      const [dial, daily] = TOUR_STEPS[kind].slice(-2);
      expect(dial.target).toBe('[data-guide="agentic"]');
      expect(daily.target).toBe("[data-guide-switch]");
      expect(dial.path).toBeNull();
      expect(daily.path).toBeNull();
    }
    expect(copy.tour.steps.dial.b).toMatch(/Suggest/);
    expect(copy.tour.steps.daily.b.toLowerCase()).toMatch(/always wait for you/);
  });

  it("every spoken line passes the voice net", () => {
    for (const s of Object.values(copy.tour.steps)) expect(speakable(s.b).ok, s.h).toBe(true);
  });

  it("never promises what the desk does not do: no scoring, no reading sealed work, no vendor names", () => {
    const all = Object.values(copy.tour.steps).map((s) => `${s.h} ${s.b}`).join(" ").toLowerCase();
    expect(all).not.toMatch(/\b(score|scores|rank|ranks|performance rating)\b/);
    expect(all).not.toMatch(/granola|tactiq|openai|claude|elevenlabs/);
    expect(all).toMatch(/never a rating/);
    expect(copy.tour.steps.sealed.b.toLowerCase()).toMatch(/i stay out of it/);
    expect(copy.tour.steps.ask.b.toLowerCase()).toMatch(/never reads sealed/);
  });
});
