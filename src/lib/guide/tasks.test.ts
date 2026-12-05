import { describe, expect, it } from "vitest";
import { CHANGED, GUIDE_TASKS, TASK_ORDER, asksNext, changedSelector, countDesk, findChange, nextTask, planTask, snapDesk } from "./tasks";
import { speakable } from "@/lib/voice/script";
import { routeOf } from "@/lib/desk/route";
import { intentOf } from "@/lib/ask/answer";
import { guide } from "@/ui/copy/guide";

describe("guide task library", () => {
  it("every task in the order exists and has steps", () => {
    for (const k of TASK_ORDER) expect(GUIDE_TASKS[k].steps.length).toBeGreaterThan(2);
  });

  it("never does anything but a safe screen move by itself", () => {
    for (const t of Object.values(GUIDE_TASKS)) for (const s of t.steps) {
      if (s.kind === "do") expect(["full", "openCard", "closeCard", "sample", "mapView", "askSample"]).toContain(s.act);
      else expect(s.act).toBeUndefined();
      // "Press it for me" and waiting for a change belong only to the person's own turn.
      if (s.kind !== "yours") { expect(s.offer).toBeUndefined(); expect(s.after).toBeUndefined(); }
    }
  });

  it("a step that shows a change always has somewhere else to point", () => {
    for (const t of Object.values(GUIDE_TASKS)) t.steps.forEach((s, i) => {
      if (s.target !== CHANGED) return;
      expect(s.fallback, `${t.key}.${s.key}`).toBeTruthy();
      expect(t.steps.slice(0, i).some((p) => p.kind === "yours" && p.after), `${t.key}.${s.key} follows a change`).toBe(true);
    });
  });

  it("the sample question gets the instant answer, never an AI call", () => {
    expect(routeOf(guide.askSample, { intent: intentOf(guide.askSample), hits: 0 })).toBe("answer");
  });

  it("after approving, the guide goes to the board and rings the new card", () => {
    const steps = GUIDE_TASKS.approve.steps;
    const yes = steps.findIndex((s) => s.key === "approve");
    expect(steps[yes]).toMatchObject({ kind: "yours", offer: true, after: "items" });
    expect(steps[yes + 1]).toMatchObject({ path: "/work", target: CHANGED, mark: "added" });
  });

  it("points at approve and seal only as the person's own turn", () => {
    const commit = Object.values(GUIDE_TASKS).flatMap((t) => t.steps).filter((s) => /approve"|seal"|read"/.test(s.target));
    expect(commit.length).toBeGreaterThan(0);
    for (const s of commit) expect(s.kind).toBe("yours");
  });

  it("every caption can be spoken: the sealed-work net passes all of them", () => {
    for (const t of Object.values(GUIDE_TASKS)) for (const s of t.steps) expect(speakable(s.say).ok, s.say).toBe(true);
    for (const w of [guide.why.proposals(3), guide.why.late(2), guide.why.noOwner(1), guide.why.empty, guide.why.calm, guide.finished])
      expect(speakable(w).ok).toBe(true);
  });
});

describe("seeing what changed", () => {
  const props = [{ id: "p1" }, { id: "p2" }];
  const items = [{ id: "i1", sealed: false }, { id: "i2", sealed: true }];
  const snap = snapDesk(props, items);
  it("finds nothing until something changes", () => {
    for (const a of ["proposals", "items", "sealed"] as const) expect(findChange(a, snap, props, items)).toBeNull();
  });
  it("finds a new proposal, a new card and a newly sealed card", () => {
    expect(findChange("proposals", snap, [...props, { id: "p3" }], items)).toEqual({ kind: "proposal", id: "p3" });
    expect(findChange("items", snap, [props[1]], [...items, { id: "i3", sealed: false }])).toEqual({ kind: "item", id: "i3" });
    expect(findChange("sealed", snap, props, [{ id: "i1", sealed: true }, items[1]])).toEqual({ kind: "item", id: "i1" });
  });
  it("only the card made from the pressed proposal, or the pressed card, counts", () => {
    const other = { id: "i9", sealed: false, proposalId: "pX" }, mine = { id: "i8", sealed: false, proposalId: "p1" };
    expect(findChange("items", snap, [], [...items, other], { proposal: "p1" })).toBeNull();
    expect(findChange("items", snap, [], [...items, other, mine], { proposal: "p1" })).toEqual({ kind: "item", id: "i8" });
    expect(findChange("sealed", snap, props, [{ id: "i1", sealed: true }, items[1]], { item: "i7" })).toBeNull();
  });
  it("a removed proposal is not a change in cards", () => {
    expect(findChange("items", snap, [props[1]], items)).toBeNull();
  });
  it("builds a safe selector from an id", () => {
    expect(changedSelector({ kind: "item", id: 'a"b' })).toBe('[data-item="ab"]');
  });
});

describe("planTask", () => {
  it.each([
    ["how do I keep a card private?", "seal"],
    ["how do I approve a proposal", "approve"],
    ["I have meeting notes from Granola", "meeting"],
    ["who owes what this week", "owes"],
    ["show me a card's history", "card"],
    ["can I ask a question by voice", "ask"],
  ])("%s -> %s", (q, want) => expect(planTask(q)).toBe(want));

  it("returns null for nothing it knows", () => {
    expect(planTask("banana")).toBeNull();
    expect(planTask("   ")).toBeNull();
  });

  it("spots a what-next question", () => {
    expect(asksNext("What should I do next?")).toBe(true);
    expect(asksNext("next")).toBe(true);
    expect(asksNext("how do I seal a card")).toBe(false);
  });
});

describe("nextTask from desk counts", () => {
  const items = [
    { status: "open", dueDate: "2026-12-01", ownerName: "Dana" },
    { status: "open", dueDate: null, ownerName: null },
    { status: "done", dueDate: "2026-11-01", ownerName: null },
  ];
  it("counts late and ownerless live cards, skipping done ones", () => {
    expect(countDesk(0, items, "2026-12-05")).toEqual({ proposals: 0, items: 3, late: 1, noOwner: 1 });
  });
  it("proposals first, then an empty desk, then late, then ownerless, then calm", () => {
    expect(nextTask({ proposals: 2, items: 0, late: 1, noOwner: 1 }).task).toBe("approve");
    expect(nextTask({ proposals: 0, items: 0, late: 0, noOwner: 0 }).task).toBe("meeting");
    expect(nextTask({ proposals: 0, items: 4, late: 1, noOwner: 0 }).task).toBe("owes");
    expect(nextTask({ proposals: 0, items: 4, late: 0, noOwner: 2 }).why).toMatch(/no owner/);
    expect(nextTask({ proposals: 0, items: 4, late: 0, noOwner: 0 }).task).toBe("ask");
  });
});
