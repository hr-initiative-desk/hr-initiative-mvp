import { describe, expect, it } from "vitest";
import { clearLanding, landOn, pendingLanding, selectorFor } from "./land";

describe("landing targets", () => {
  it("keeps a fresh target and drops a stale one", () => {
    landOn({ id: "p1", kind: "item" });
    expect(pendingLanding()).toEqual({ id: "p1", kind: "item" });
    expect(pendingLanding(Date.now() + 60_000)).toBeNull();
    clearLanding();
    expect(pendingLanding()).toBeNull();
  });
  it("builds a selector that can not break out of its quotes", () => {
    expect(selectorFor({ id: "abc", kind: "item" })).toBe('[data-land="abc"]');
    expect(selectorFor({ id: 'x"]', kind: "element" })).toBe('[id="x\\"]"]');
    expect(selectorFor({ id: "a\nb", kind: "element" })).toBe('[id="a\\a b"]');
  });
});
