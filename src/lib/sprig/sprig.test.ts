import { describe, expect, it } from "vitest";
import { actsAlone, sprigMay } from "./autonomy";
import { BLAST, EMPTY, readPage, sprigSnap, type SprigAct } from "./read";
import { changeNudge, timeNudge, WATCH } from "./triggers";
import { sprig } from "@/ui/copy/sprig";
import { speakable } from "@/lib/voice/script";
import { LEVELS } from "@/lib/agentic/level";

const now = Date.parse("2026-12-06T12:00:00Z");
const today = "2026-12-06";
const card = (id: string, o: Partial<{ status: string; dueDate: string | null; ownerName: string | null; sealed: boolean }> = {}) =>
  ({ id, status: "open", dueDate: null, ownerName: "Sam Okafor", sealed: false, ...o });

describe("Sprig autonomy follows the AI help level", () => {
  it("moves the screen at every level", () => {
    for (const l of LEVELS) expect(sprigMay(l, "screen")).toBe("do");
  });
  it("changes the desk on its own only at Line up, and only after a hold", () => {
    expect(sprigMay("suggest", "low")).toBe("ask");
    expect(sprigMay("fill", "low")).toBe("ask");
    expect(sprigMay("lineup", "low")).toBe("hold");
    expect(sprigMay("lineup", "medium")).toBe("hold");
  });
  it("never approves on its own and never touches the never lane", () => {
    for (const l of LEVELS) {
      expect(sprigMay(l, "high")).toBe("ask");
      expect(sprigMay(l, "never")).toBe("no");
      expect(actsAlone(sprigMay(l, BLAST.approveWalk))).toBe(false);
    }
  });
});

describe("Sprig's snapshot leaves sealed cards out", () => {
  it("counts late, no owner, dates to fill and stale cards, never sealed ones", () => {
    const items = [
      card("a", { dueDate: "2026-12-01" }), card("b", { dueDate: "2026-12-01", sealed: true }), card("c", { ownerName: null }),
      card("d", { status: "in_progress" }), card("e", { status: "done", dueDate: "2026-11-01" }), card("f", { sealed: true, ownerName: null }),
    ];
    const s = sprigSnap({
      proposals: 2, items, notes: "  ", today, now, picks: 1,
      plans: [{ itemId: "c", reason: "noDate" }, { itemId: "f", reason: "noDate" }, { itemId: "a", reason: "tooLate" }],
      lastChange: (id) => (id === "d" ? "2026-11-20T00:00:00Z" : "2026-12-05T00:00:00Z"),
    });
    expect(s).toEqual({ proposals: 2, late: 1, noOwner: 1, datesToFill: 1, stale: 1, notes: 0, items: 6, picks: 1 });
  });
});

describe("Sprig reads the page", () => {
  const busy = { ...EMPTY, proposals: 2, late: 3, datesToFill: 1, notes: 120, items: 5, picks: 3, noOwner: 1 };
  it("puts each page's own work first", () => {
    expect(readPage("/intake", busy)[0].key).toBe("readNotes");
    expect(readPage("/work", busy)[0].key).toBe("late");
    expect(readPage("/", busy)[0].key).toBe("walkDay");
  });
  it("sends notes to Intake from other pages instead of reading them there", () => {
    expect(readPage("/work", { ...EMPTY, notes: 200, items: 1 }).find((x) => x.key === "readNotes")?.act).toBe("goIntake");
  });
  it("offers a sample on an empty desk and stays short", () => {
    expect(readPage("/", EMPTY).map((x) => x.key)).toEqual(["sample"]);
    expect(readPage("/work", busy).length).toBeLessThanOrEqual(4);
  });
  it("keeps picking a person with the person", () => {
    const own = readPage("/work", { ...EMPTY, noOwner: 2, items: 2 }).find((x) => x.key === "noOwner");
    expect(own?.by).toBe("you");
  });
});

describe("Sprig steps in by itself", () => {
  it("speaks up when proposals arrive, a card goes late, dates can be filled or work goes stale", () => {
    const a = { ...EMPTY, items: 3 };
    expect(changeNudge(null, a)).toBeNull();
    expect(changeNudge(a, { ...a, proposals: 2 })).toEqual({ kind: "arrivals", act: "approveWalk", n: 2 });
    expect(changeNudge(a, { ...a, late: 1 })?.kind).toBe("late");
    expect(changeNudge(a, { ...a, datesToFill: 2 })).toEqual({ kind: "dates", act: "fillDates", n: 2 });
    expect(changeNudge(a, { ...a, stale: 1 })?.kind).toBe("stale");
    expect(changeNudge({ ...a, late: 2 }, { ...a, late: 1 })).toBeNull();
  });
  it("offers to read notes left on Intake, helps on a quiet page, and welcomes the person back", () => {
    const s = { ...EMPTY, notes: 100, proposals: 1, items: 2 };
    expect(timeNudge({ path: "/intake", snap: s, idleMs: WATCH.stuckNotes, awayMs: 0 })?.act).toBe("readNotes");
    expect(timeNudge({ path: "/intake", snap: s, idleMs: 1000, awayMs: 0 })).toBeNull();
    expect(timeNudge({ path: "/work", snap: { ...EMPTY, late: 2, items: 2 }, idleMs: WATCH.idle, awayMs: 0 })).toEqual({ kind: "idle", act: "showLate", n: 2 });
    expect(timeNudge({ path: "/", snap: s, idleMs: 0, awayMs: WATCH.away })?.kind).toBe("back");
    expect(timeNudge({ path: "/", snap: EMPTY, idleMs: 0, awayMs: WATCH.away })).toBeNull();
  });
});

describe("Sprig's words are safe to say", () => {
  it("every line passes the voice net and carries no dashes", () => {
    const lines: string[] = [sprig.readSay(0), sprig.readSay(3), sprig.line.readNotes, sprig.line.sample];
    for (const n of [1, 4]) {
      lines.push(sprig.line.approve(n), sprig.line.walkDay(n), sprig.line.late(n), sprig.line.fillDates(n), sprig.line.stale(n), sprig.line.noOwner(n));
      for (const f of Object.values(sprig.nudge)) lines.push(f(n));
    }
    for (const l of lines) {
      expect(speakable(l).ok).toBe(true);
      expect([...l].some((ch) => ch.charCodeAt(0) === 0x2013 || ch.charCodeAt(0) === 0x2014)).toBe(false);
    }
    const acts = Object.keys(BLAST) as SprigAct[];
    for (const a of acts) expect(sprig.button[a]).toBeTruthy();
  });
});
