import { describe, expect, it } from "vitest";
import { parseTextSize } from "./useTextSize";

describe("text size", () => {
  it("accepts only the offered sizes", () => {
    expect(parseTextSize("125")).toBe(125);
    expect(parseTextSize("150")).toBe(150);
    expect(parseTextSize("300")).toBe(100);
    expect(parseTextSize(null)).toBe(100);
    expect(parseTextSize("<script>")).toBe(100);
  });
});
