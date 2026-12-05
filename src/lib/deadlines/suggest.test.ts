import { describe, expect, it } from "vitest";
import type { Item } from "@/lib/data/types";
import { actionable, addDays, goalFor, planDeadlines } from "./suggest";

const NOW = new Date(2026, 11, 1); // Dec 1, 2026
const item = (id: string, over: Partial<Item> = {}): Item => ({
  id, workspaceId: "w", createdBy: "u", proposalId: null, title: id, detail: null, status: "open", ownerName: "Ann", dueDate: null,
  hrFunction: "OPS", sealed: false, sourceQuote: "q", project: "Launch", roles: null, waitsOn: null, ...over,
});
const GOAL = [{ project: "Launch", date: "2026-12-20" }];

describe("planDeadlines", () => {
  it("works back from the goal along the chain, with a trace", () => {
    // deck waits on outline; record waits on deck. Goal Dec 20.
    const items = [item("outline"), item("deck", { waitsOn: "outline" }), item("record", { waitsOn: "deck", status: "in_progress" })];
    const p = planDeadlines(items, GOAL, NOW);
    expect(p.get("record")!.latest).toBe("2026-12-20");
    expect(p.get("record")!.trace).toEqual([{ kind: "goal", project: "Launch", date: "2026-12-20" }]);
    // record needs 1 day (in progress), so deck by Dec 19; deck needs 2, so outline by Dec 17.
    expect(p.get("deck")!.latest).toBe("2026-12-19");
    expect(p.get("outline")!.latest).toBe("2026-12-17");
    expect(p.get("outline")!.trace.map((s) => s.kind === "goal" ? "goal" : `${s.title}:${s.deadline}:${s.days}`)).toEqual(["goal", "record:2026-12-20:1", "deck:2026-12-19:2"]);
    expect(p.get("outline")!.reason).toBe("noDate");
    // Earliest: outline Dec 3, deck Dec 5, record Dec 6. Slack 14 each, all on the chain: all critical.
    expect(p.get("record")!.earliest).toBe("2026-12-06");
    expect([...p.values()].every((x) => x.slack === 14 && x.critical)).toBe(true);
  });

  it("a date a person set wins when it is tighter, and the trace says so", () => {
    const items = [item("a"), item("b", { waitsOn: "a", dueDate: "2026-12-10" })];
    const p = planDeadlines(items, GOAL, NOW);
    expect(p.get("a")!.latest).toBe("2026-12-08");
    expect(p.get("a")!.trace).toEqual([{ kind: "waiter", id: "b", title: "b", deadline: "2026-12-10", source: "set", days: 2 }]);
    expect(p.get("b")!.reason).toBeNull();
  });

  it("flags a date after the latest finish, and offers today when the latest day has passed", () => {
    const items = [item("a", { dueDate: "2026-12-30" }), item("b", { waitsOn: "a" })];
    const tight = [{ project: "Launch", date: "2026-12-02" }];
    const p = planDeadlines(items, tight, NOW);
    expect(p.get("a")!.reason).toBe("tooLate");
    expect(p.get("a")!.latest).toBe("2026-11-30");
    expect(p.get("a")!.suggest).toBe("2026-12-01");
    expect(p.get("a")!.slack).toBeLessThan(0);
    // A card already due on the offered day (today) needs nothing more.
    const done = planDeadlines([item("a", { dueDate: "2026-12-01" }), item("b", { waitsOn: "a" })], tight, NOW);
    expect(done.get("a")!.reason).toBeNull();
    expect(done.get("a")!.hasWaiters).toBe(true);
    expect(done.get("b")!.hasWaiters).toBe(false);
  });

  it("never plans sealed, finished or goal-less cards, and sealed cards never shape a date", () => {
    const items = [
      item("a"),
      item("hidden", { sealed: true, waitsOn: "a", dueDate: "2026-12-03" }),
      item("done", { status: "done" }),
      item("other", { project: "Elsewhere" }),
    ];
    const p = planDeadlines(items, GOAL, NOW);
    expect([...p.keys()]).toEqual(["a"]);
    expect(p.get("a")!.latest).toBe("2026-12-20");
    expect(JSON.stringify(p)).not.toContain("hidden");
  });

  it("a card with no links is not on the critical path", () => {
    const p = planDeadlines([item("solo"), item("x"), item("y", { waitsOn: "x" })], GOAL, NOW);
    expect(p.get("solo")!.critical).toBe(false);
    expect(p.get("x")!.critical).toBe(true);
  });

  it("survives a loop", () => {
    const p = planDeadlines([item("a", { waitsOn: "b" }), item("b", { waitsOn: "a" })], GOAL, NOW);
    expect(p.size).toBe(2);
  });

  it("matches goals by project name whatever the case, and lists what needs a person tightest first", () => {
    expect(goalFor(GOAL, " launch ")?.date).toBe("2026-12-20");
    expect(goalFor(GOAL, null)).toBeNull();
    const items = [item("a"), item("b", { waitsOn: "a" }), item("c", { dueDate: "2026-12-05" })];
    expect(actionable(planDeadlines(items, GOAL, NOW), "Launch").map((x) => x.itemId)).toEqual(["a", "b"]);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});
