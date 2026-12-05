import { describe, expect, it } from "vitest";
import { GUIDE_TASKS, TASK_ORDER, asksNext, countDesk, nextTask, planTask } from "./tasks";
import { speakable } from "@/lib/voice/script";
import { guide } from "@/ui/copy/guide";

describe("guide task library", () => {
  it("every task in the order exists and has steps", () => {
    for (const k of TASK_ORDER) expect(GUIDE_TASKS[k].steps.length).toBeGreaterThan(2);
  });

  it("never does anything but a safe screen move by itself", () => {
    for (const t of Object.values(GUIDE_TASKS)) for (const s of t.steps) {
      if (s.kind === "do") expect(["full", "openCard", "closeCard"]).toContain(s.act);
      else expect(s.act).toBeUndefined();
    }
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
