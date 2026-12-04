import { describe, expect, it } from "vitest";
import { daysUntil, shortDate } from "./format";

describe("format", () => {
  it("shortDate", () => {
    expect(shortDate("2026-12-15")).toBe("Dec 15");
    expect(shortDate("2026-01-03")).toBe("Jan 3");
    expect(shortDate(null)).toBeNull();
    expect(shortDate("next Friday")).toBe("next Friday");
  });
  it("daysUntil", () => {
    const now = new Date(2026, 11, 4, 18, 0);
    expect(daysUntil("2026-12-04", now)).toBe(0);
    expect(daysUntil("2026-12-05", now)).toBe(1);
    expect(daysUntil("2026-12-01", now)).toBe(-3);
  });
});
