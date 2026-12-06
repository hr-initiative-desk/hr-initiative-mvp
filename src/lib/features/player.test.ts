import { describe, expect, it } from "vitest";
import { features } from "@/ui/copy/features";
import { hrFit } from "@/lib/connectors/hrFit";
import { sitemap } from "@/ui/copy/sitemap";
import { welcome } from "@/ui/copy/welcome";
import { DEFAULT_WEIGHTS as W } from "@/lib/insights/metrics";
import { fromHash, go, open, resume, tick } from "./player";

describe("feature player", () => {
  it("plays forward and stops on the last step", () => {
    let p = open(false);
    p = tick(p, 3); expect(p).toEqual({ step: 1, playing: true });
    p = tick(p, 3); expect(p).toEqual({ step: 2, playing: false });
    expect(tick(p, 3)).toEqual(p);
  });
  it("never starts under reduced motion", () => {
    const p = open(true);
    expect(p.playing).toBe(false);
    expect(tick(p, 4)).toEqual(p);
    expect(resume(p, 4, true)).toEqual(p);
  });
  it("a press pauses and stays in range", () => {
    expect(go({ step: 1, playing: true }, 9, 4)).toEqual({ step: 3, playing: false });
    expect(go({ step: 1, playing: true }, -2, 4)).toEqual({ step: 0, playing: false });
  });
  it("play again starts over from the end", () => {
    expect(resume({ step: 3, playing: false }, 4, false)).toEqual({ step: 0, playing: true });
    expect(resume({ step: 1, playing: false }, 4, false)).toEqual({ step: 1, playing: true });
  });
  it("reads a feature from the hash", () => {
    expect(fromHash("#mcp")).toBe("mcp");
    expect(fromHash("#nope")).toBeNull();
    expect(fromHash("")).toBeNull();
  });
});

describe("feature copy keeps its promises", () => {
  it("every feature has a unique id, 3 to 5 steps and a demo link", () => {
    const ids = features.list.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const f of features.list) {
      expect(f.steps.length).toBeGreaterThanOrEqual(3);
      expect(f.steps.length).toBeLessThanOrEqual(5);
      expect(f.tryHref.startsWith("/")).toBe(true);
      expect(f.tryHref).toContain("demo=1");
    }
  });
  it("the meeting sources scene shows what the real HR check decides", () => {
    const [a, b, c, d] = features.scene.sources.meetings.map((m) => hrFit(m.title).fit);
    expect([a, b, c, d]).toEqual(["hr", "hr", "maybe", "not"]);
  });
  it("time saved matches the desk's own formula", () => {
    // (cards approved × 3) + (meetings × 15) − (meetings × 5): 18 × 3 + 4 × 15 − 4 × 5 = 94 min.
    expect(18 * W.approved + 4 * W.meeting - 4 * W.review).toBe(94);
    expect(features.scene.roi.saved).toBe("1 h 34 min");
  });
  it("never promises undo of an approval", () => {
    const all = JSON.stringify([features, welcome]);
    expect(all).not.toMatch(/un-?approve (it|a card)|undo (an|the) approval|can be undone/i);
  });
  it("the page is on the sitemap", () => {
    expect(sitemap.groups.some((g) => (g.pages as readonly { path: string }[]).some((p) => p.path === "/features"))).toBe(true);
  });
});
