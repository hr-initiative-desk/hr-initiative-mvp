import { describe, expect, it } from "vitest";
import { roadmap, type RoadItem } from "./roadmap";
import { laneItems, STATIONS } from "@/components/pages/RoadmapPage";

const items = roadmap.items as readonly RoadItem[];

describe("roadmap", () => {
  it("every step has work, and every item names a real step and lane", () => {
    for (const s of STATIONS) expect(items.some((i) => i.station === s)).toBe(true);
    for (const i of items) { expect(i.station in roadmap.stations).toBe(true); expect(i.status in roadmap.status).toBe(true); }
  });
  it("titles are unique, since they key the rows", () => {
    expect(new Set(items.map((i) => i.title)).size).toBe(items.length);
  });
  it("a step marked live has live work, and a step still building has some work not yet live", () => {
    for (const s of STATIONS) {
      const mine = items.filter((i) => i.station === s);
      if (roadmap.phase[s] === "live") expect(mine.some((i) => i.status === "live")).toBe(true);
      else expect(mine.some((i) => i.status === "building")).toBe(true);
    }
  });
  it("lanes split the items with nothing lost, and a step narrows them", () => {
    const all = (["live", "building", "next", "later"] as const).flatMap((l) => laneItems(l, null));
    expect(all.length).toBe(items.length);
    expect(laneItems("live", "learn").every((i) => i.station === "learn")).toBe(true);
  });
  it("no vendor names in the copy", () => {
    const text = JSON.stringify(roadmap).toLowerCase();
    for (const v of ["slack", "resend", "openai", "claude", "convex", "clerk", "livekit", "granola", "tactiq", "vercel"]) expect(text).not.toContain(v);
  });
});
