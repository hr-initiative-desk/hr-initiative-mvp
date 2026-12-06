import { describe, expect, it } from "vitest";
import { MAX_COMPANY, companyName } from "./company";

describe("companyName", () => {
  it("trims, squeezes spaces and drops control characters and angle brackets", () => {
    expect(companyName("  Acme \\n  Corp ".replace("\\n", "\n"))).toBe("Acme Corp");
    expect(companyName("A<b>")).toBe("A b");
  });
  it("refuses blank and over-long names", () => {
    expect(companyName("   ")).toBeNull();
    expect(companyName("<>")).toBeNull();
    expect(companyName("x".repeat(MAX_COMPANY))).toBe("x".repeat(MAX_COMPANY));
    expect(companyName("x".repeat(MAX_COMPANY + 1))).toBeNull();
  });
});
