import { describe, it, expect } from "vitest";
import { createMoveGuard } from "@/lib/cards/moveGuard";

describe("move guard: a double click moves one card, not two", () => {
  it("lets the first move through", () => {
    const g = createMoveGuard(600);
    expect(g.allow(1_000)).toBe(true);
  });
  it("drops a second move that lands within the window, even on another card", () => {
    const g = createMoveGuard(600);
    expect(g.allow(1_000)).toBe(true);
    expect(g.allow(1_250)).toBe(false);
  });
  it("allows the next deliberate move once the window has passed", () => {
    const g = createMoveGuard(600);
    expect(g.allow(1_000)).toBe(true);
    expect(g.allow(1_700)).toBe(true);
  });
  it("a dropped click does not extend the window", () => {
    const g = createMoveGuard(600);
    g.allow(1_000);
    g.allow(1_500);
    expect(g.allow(1_650)).toBe(true);
  });
});
