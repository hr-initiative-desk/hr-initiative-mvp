import { describe, it, expect } from "vitest";
import { allow } from "./rateLimit";

describe("rate limit", () => {
  it("allows up to the limit in a window, then blocks, then frees up", () => {
    const k = `k-${Math.random()}`;
    expect(allow(k, 2, 1000, 0)).toBe(true);
    expect(allow(k, 2, 1000, 10)).toBe(true);
    expect(allow(k, 2, 1000, 20)).toBe(false);
    expect(allow(k, 2, 1000, 1500)).toBe(true);
  });
});
