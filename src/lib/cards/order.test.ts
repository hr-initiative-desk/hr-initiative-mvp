// Card view order: what needs attention first. Never a ranking of people: only due dates and gaps decide.
import { describe, expect, it } from "vitest";
import type { Item } from "@/lib/data/types";
import { cardOrder, cardState } from "./order";

const now = new Date(2026, 11, 5, 12); // local noon, as the app uses the local day
const item = (id: string, over: Partial<Item> = {}): Item => ({
  id, workspaceId: "w", createdBy: "u", proposalId: null, title: id, detail: null, status: "open",
  ownerName: "Dana", dueDate: "2026-12-20", hrFunction: "OPS", sealed: false, sourceQuote: "", ...over,
});

describe("cardState", () => {
  it("names each card's state from its own fields", () => {
    expect(cardState(item("a", { dueDate: "2026-12-01" }), now)).toBe("late");
    expect(cardState(item("b", { ownerName: null }), now)).toBe("gap");
    expect(cardState(item("c", { dueDate: null }), now)).toBe("gap");
    expect(cardState(item("d", { dueDate: "2026-12-08" }), now)).toBe("soon");
    expect(cardState(item("e"), now)).toBe("later");
    expect(cardState(item("f", { status: "done", dueDate: "2026-12-01" }), now)).toBe("done");
  });
});

describe("local day", () => {
  it("agrees with Today late at night: a card due today is not past due", () => {
    expect(cardState(item("t", { dueDate: "2026-12-05" }), new Date(2026, 11, 5, 23, 30))).toBe("soon");
    expect(cardState(item("y", { dueDate: "2026-12-04" }), new Date(2026, 11, 5, 0, 10))).toBe("late");
  });
});

describe("cardOrder", () => {
  it("puts late work first, then gaps, then by due date, done last", () => {
    const list = [
      item("done", { status: "done" }),
      item("later", { dueDate: "2026-12-30" }),
      item("soon", { dueDate: "2026-12-07" }),
      item("gap", { ownerName: null }),
      item("late", { dueDate: "2026-12-02" }),
      item("soon2", { dueDate: "2026-12-06" }),
    ];
    expect(cardOrder(list, now).map((i) => i.id)).toEqual(["late", "gap", "soon2", "soon", "later", "done"]);
  });
  it("does not change its input and keeps ties in their given order", () => {
    const list = [item("x"), item("y")];
    const copyOf = [...list];
    expect(cardOrder(list, now).map((i) => i.id)).toEqual(["x", "y"]);
    expect(list).toEqual(copyOf);
  });
});
