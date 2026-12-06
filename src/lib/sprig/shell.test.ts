import { describe, expect, it } from "vitest";
import { COMPACT, MENU, anchorBottomRight, keepOnScreen, sizeFor } from "./shell";

describe("Sprig app shell", () => {
  it("grows for the menu and shrinks back", () => {
    expect(sizeFor(true)).toEqual(MENU);
    expect(sizeFor(false)).toEqual(COMPACT);
    expect(COMPACT.height).toBeLessThan(MENU.height);
  });
  it("keeps the bottom right corner where Sprig stands", () => {
    const pos = { x: 1000, y: 700 };
    const next = anchorBottomRight(pos, COMPACT, MENU);
    expect(next.x + MENU.width).toBe(pos.x + COMPACT.width);
    expect(next.y + MENU.height).toBe(pos.y + COMPACT.height);
    expect(anchorBottomRight(next, MENU, COMPACT)).toEqual(pos);
  });
  it("never pushes the grown window off the screen", () => {
    const area = { x: 0, y: 0, width: 1280, height: 800 };
    expect(keepOnScreen({ x: 0, y: -290 }, MENU, area)).toEqual({ x: 0, y: 0 });
    expect(keepOnScreen({ x: 1200, y: 500 }, MENU, area)).toEqual({ x: 940, y: 200 });
    expect(keepOnScreen({ x: 100, y: 100 }, MENU, area)).toEqual({ x: 100, y: 100 });
    // A second monitor to the left of the first.
    expect(keepOnScreen({ x: -2000, y: 10 }, COMPACT, { x: -1920, y: 0, width: 1920, height: 1080 })).toEqual({ x: -1920, y: 10 });
  });
});
