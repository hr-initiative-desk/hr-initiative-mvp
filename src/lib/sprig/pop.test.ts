import { describe, expect, it } from "vitest";
import { popStatus, speechLine, statusLabel, waitingCounts, type PopWords } from "./pop";
import { sprigPop as t } from "@/ui/copy/sprigPop";
import type { StoredProposal } from "@/lib/data/types";

const words: PopWords = { clear: t.chipClear, quiet: t.chipQuiet, sealed: t.chipSealed, need: t.chipNeed, needOne: t.chipNeedOne };
const prop = (level: "standard" | "sealed", title = "A private title") => ({ data: { title, sensitivity: { level } } }) as unknown as StoredProposal;
const label = (shared: number, sealed: number, quiet: boolean) => statusLabel(popStatus(shared, sealed, quiet), words);

describe("Sprig pop-out status", () => {
  it("counts shared and sealed proposals apart", () => {
    expect(waitingCounts([prop("standard"), prop("sealed"), prop("standard")])).toEqual({ shared: 2, sealed: 1 });
    expect(waitingCounts([])).toEqual({ shared: 0, sealed: 0 });
  });
  it("says All clear when nothing waits", () => expect(label(0, 0, false)).toBe("All clear"));
  it("says how many things need you", () => {
    expect(label(1, 0, false)).toBe("1 thing needs you");
    expect(label(4, 0, false)).toBe("4 things need you");
  });
  it("stays generic when only sealed items wait, and never counts them", () => {
    expect(label(0, 3, false)).toBe("Something needs you");
    expect(label(2, 3, false)).toBe("2 things need you");
  });
  it("quiet mode pauses the nudge whatever waits", () => {
    expect(label(5, 2, true)).toBe("Quiet mode, nudges paused");
    expect(popStatus(5, 2, true)).toEqual({ kind: "quiet", count: 0 });
  });
  it("never puts a title in any label", () => {
    const ps = [prop("standard", "Fire the vendor"), prop("sealed", "Jo performance plan")];
    const { shared, sealed } = waitingCounts(ps);
    for (const q of [true, false]) expect(label(shared, sealed, q)).not.toMatch(/Fire|Jo|vendor|plan/);
  });
  it("speaks a count, a generic line for sealed, and nothing when quiet or clear", () => {
    const say = { need: t.sayNeed, some: t.saySome };
    const line = (shared: number, sealed: number, quiet: boolean) => speechLine(popStatus(shared, sealed, quiet), say);
    expect(line(3, 0, false)).toBe("3 things need your yes.");
    expect(line(1, 0, false)).toBe("Something needs your yes.");
    expect(line(0, 2, false)).toBe("Something needs your yes.");
    expect(line(0, 0, false)).toBeNull();
    expect(line(4, 1, true)).toBeNull();
  });
  it("has no em or en dashes in its copy", () => {
    expect(JSON.stringify(t, (_k, v) => (typeof v === "function" ? v(2) : v))).not.toMatch(new RegExp("[" + String.fromCharCode(0x2013, 0x2014) + "]"));
  });
});
