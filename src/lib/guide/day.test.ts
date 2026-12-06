import { describe, expect, it } from "vitest";
import { DAY_MAX, daySeed, daySteps, planDay } from "./day";
import { CHANGED, findChange, snapDesk } from "./tasks";
import { speakable } from "@/lib/voice/script";
import { guide } from "@/ui/copy/guide";

const item = (id: string, owner: string | null, due: string | null, status = "open", sealed = false) => ({ id, ownerName: owner, dueDate: due, status, sealed });
const mine = (o: string | null) => o === "Sam Okafor";
const today = "2026-12-05";

describe("Sprig daily: today's list", () => {
  it("puts proposals first, then the person's late, soon and undated cards, and never someone else's", () => {
    const picks = planDay({ proposals: 3, today, mine, items: [
      item("a", "Sam Okafor", "2026-12-12"), item("b", "Sam Okafor", "2026-12-01"), item("c", "Priya Shah", "2026-11-30"),
      item("d", "Sam Okafor", "2026-12-07"), item("e", "Sam Okafor", null), item("f", "Sam Okafor", "2026-11-01", "done"),
    ] });
    expect(picks.map((p) => `${p.kind}:${p.id ?? p.n}`)).toEqual(["yes:3", "late:b", "soon:d", "nodate:e"]);
  });
  it("keeps the list short", () => {
    const items = Array.from({ length: 9 }, (_, i) => item(`x${i}`, "Sam Okafor", "2026-11-0" + (i + 1)));
    expect(planDay({ proposals: 1, today, mine, items })).toHaveLength(DAY_MAX);
  });
  it("is empty when nothing needs the person", () => {
    expect(planDay({ proposals: 0, today, mine, items: [item("a", "Priya Shah", "2026-11-01")] })).toEqual([]);
  });
});

describe("Sprig daily: the walk", () => {
  const steps = daySteps(planDay({ proposals: 2, today, mine, items: [item("b", "Sam Okafor", "2026-12-01"), item("e", "Sam Okafor", null)] }));
  it("only presses things on the person's tap: changes are 'yours' steps with Press it for me", () => {
    for (const s of steps) {
      if (s.kind === "do") expect(["openCard", "closeCard"]).toContain(s.act);
      if (s.kind !== "yours") { expect(s.offer).toBeUndefined(); expect(s.after).toBeUndefined(); }
    }
    const yours = steps.filter((s) => s.kind === "yours");
    expect(yours.map((s) => s.after)).toEqual(["items", "moved"]);
    expect(yours.every((s) => s.offer)).toBe(true);
  });
  it("finds cards by id, and a step that shows a change always has a fallback", () => {
    expect(steps.some((s) => s.target === '[data-item="b"] [data-guide="move-on"]')).toBe(true);
    for (const s of steps) if (s.target === CHANGED) expect(s.fallback).toBeTruthy();
  });
  it("closes a card it opened before moving on", () => {
    const open = steps.findIndex((s) => s.act === "openCard");
    expect(steps[open + 2]?.act).toBe("closeCard");
  });
  it("ends on the AI help dial, so people know how to do it by hand", () => {
    expect(steps.at(-1)?.target).toBe('[data-guide="agentic"]');
    expect(steps.at(-1)?.say).toMatch(/Suggest/);
  });
  it("every caption is fixed copy that passes the voice net", () => {
    for (const s of steps) expect(speakable(s.say).ok, s.say).toBe(true);
    expect(speakable(guide.day.clear).ok).toBe(true);
  });
});

describe("Sprig daily: sealed and single rows", () => {
  it("only points at a sealed undated card: no open, no caption with its words", () => {
    const steps = daySteps(planDay({ proposals: 0, today, mine, items: [item("s", "Sam Okafor", null, "open", true)] }));
    expect(steps.some((s) => s.act === "openCard" || s.act === "closeCard")).toBe(false);
    expect(steps.some((s) => s.say === guide.day.sealedNoDate)).toBe(true);
  });
  it("a single row starts with its own hello", () => {
    const steps = daySteps(planDay({ proposals: 0, today, mine, items: [item("b", "Sam Okafor", "2026-12-01")] }), true);
    expect(steps[0].say).toBe(guide.day.helloOne);
  });
});

describe("waiting for a move", () => {
  it("counts only the card the person pressed, once its stage changes", () => {
    const before = [item("b", "Sam Okafor", null), item("z", "Priya Shah", null)];
    const snap = snapDesk([], before);
    expect(findChange("moved", snap, [], [item("b", "Sam Okafor", null), item("z", "Priya Shah", null, "in_progress")], { item: "b" })).toBeNull();
    expect(findChange("moved", snap, [], [item("b", "Sam Okafor", null, "in_progress"), item("z", "Priya Shah", null)], { item: "b" })).toEqual({ kind: "item", id: "b" });
  });
});

describe("Sprig daily: the words rotate", () => {
  const items = ["a", "b", "c", "d"].map((id) => item(id, "Sam Okafor", "2026-12-06"));
  const picks = planDay({ proposals: 0, today, mine, items });
  it("two lines of one kind in a row never match", () => {
    for (const seed of [0, 1, 2, 7, 4242]) {
      const steps = daySteps(picks, false, seed);
      for (const key of ["soon", "moved"]) {
        const said = steps.filter((s) => s.key.endsWith(`-${key}`)).map((s) => s.say);
        expect(said.length, key).toBe(4);
        for (let i = 1; i < said.length; i++) expect(said[i], key).not.toBe(said[i - 1]);
      }
      const auto = steps.filter((s) => s.key.endsWith("-move")).map((s) => s.sayAuto);
      for (let i = 1; i < auto.length; i++) expect(auto[i]).not.toBe(auto[i - 1]);
    }
  });
  it("another day opens with other words", () => {
    const days = ["2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09"].map((d) => daySteps(picks, false, daySeed(d))[0].say);
    expect(new Set(days).size).toBeGreaterThan(1);
  });
  it("every wording passes the voice net and has no dashes", () => {
    const v = guide.day.vary;
    const all = Object.values(v).flatMap((list) => (list as readonly unknown[]).map((x) => (typeof x === "function" ? (x as (n: number) => string)(2) : (x as string))));
    expect(all.length).toBeGreaterThan(60);
    for (const line of all) { expect(speakable(line).ok, line).toBe(true); expect(line, line).not.toMatch(new RegExp(String.fromCharCode(91, 0x2013, 0x2014, 93))); }
  });
  it("the Auto wordings never ask the person to press", () => {
    for (const line of [...guide.day.vary.pressAuto, ...guide.day.vary.moveAuto]) {
      expect(line).toMatch(/Auto/);
      expect(line).not.toMatch(/^(Press|Your turn)|\bPress (Read|Approve)\b|Move it forward with/);
    }
  });
});
