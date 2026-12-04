// The room's typed-note fallback and the hand-off to the desk. Written before transcript.ts and watched to fail.
import { describe, it, expect } from "vitest";
import { typedLine, toDeskNotes, MAX_LINE, type Line } from "@/lib/room/transcript";

const me = { id: "u1", name: "Sam Okafor" };
const line = (over: Partial<Line>): Line => ({ id: "x", who: "u2", name: "Dana Reyes", text: "Hello", at: 0, mine: false, typed: false, ...over });

describe("typedLine", () => {
  it("makes a line for the signed-in person, marked typed", () => {
    const l = typedLine("  Dana will send the FAQ by Friday.  ", me, 5);
    expect(l).toMatchObject({ who: "u1", name: "Sam Okafor", text: "Dana will send the FAQ by Friday.", at: 5, mine: true, typed: true });
  });
  it("ignores blank input", () => {
    expect(typedLine("   \n ", me)).toBeNull();
  });
  it("caps a line and flattens control characters", () => {
    const l = typedLine("a\u0000b" + "x".repeat(MAX_LINE * 2), me)!;
    expect(l.text.length).toBe(MAX_LINE);
    expect(l.text.startsWith("a b")).toBe(true);
  });
});

describe("toDeskNotes", () => {
  it("writes one speaker line each, in order", () => {
    const out = toDeskNotes([line({ name: "Sam Okafor", text: "Kickoff.", mine: true }), line({ text: "I will send the FAQ by Friday." })]);
    expect(out).toBe("Sam Okafor: Kickoff.\nDana Reyes: I will send the FAQ by Friday.");
  });
  it("keeps others' sensitive phrases hidden, the same as on screen", () => {
    const out = toDeskNotes([line({ text: "Marcus is on medical leave until January." })]);
    expect(out).not.toMatch(/medical leave/i);
    expect(out).toContain("[sensitive, hidden]");
  });
  it("keeps your own words as you said them", () => {
    const out = toDeskNotes([line({ name: "Sam Okafor", text: "Marcus is on medical leave until January.", mine: true })]);
    expect(out).toMatch(/medical leave/i);
  });
  it("returns an empty string when nobody spoke", () => {
    expect(toDeskNotes([])).toBe("");
  });
});
