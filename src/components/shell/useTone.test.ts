import { describe, expect, it } from "vitest";
import { parseTone } from "./useTone";

describe("parseTone", () => {
  it("accepts the two named tones", () => {
    expect(parseTone("warm")).toBe("warm");
    expect(parseTone("contrast")).toBe("contrast");
  });
  it("anything else is standard", () => {
    for (const v of [null, undefined, "", "standard", "sepia", "WARM"]) expect(parseTone(v)).toBe("standard");
  });
});
