import { describe, it, expect } from "vitest";
import type { Item } from "@/lib/data/types";
import { blockerOf, linkChoices, openBlocker, shortTitle, waitingOn } from "./waits";

const it_ = (id: string, over: Partial<Item> = {}): Item => ({
  id, workspaceId: "w", createdBy: "u", proposalId: null, title: `Card ${id}`, detail: null, status: "open",
  ownerName: null, dueDate: null, hrFunction: "TR", sealed: false, sourceQuote: "q", ...over,
});

describe("waits on helpers", () => {
  it("openBlocker shows an open blocker and hides a done or missing one", () => {
    const b = it_("b");
    expect(openBlocker(it_("a", { waitsOn: "b" }), [b])?.id).toBe("b");
    expect(openBlocker(it_("a", { waitsOn: "b" }), [{ ...b, status: "done" }])).toBeNull();
    expect(openBlocker(it_("a", { waitsOn: "zzz" }), [b])).toBeNull();
    expect(openBlocker(it_("a"), [b])).toBeNull();
    expect(blockerOf(it_("a", { waitsOn: "b" }), [{ ...b, status: "done" }])?.id).toBe("b");
  });

  it("shortTitle keeps whole words and adds an ellipsis", () => {
    expect(shortTitle("Payroll table")).toBe("Payroll table");
    const s = shortTitle("Send the payroll deduction table to the benefits team");
    expect(s.length).toBeLessThanOrEqual(28);
    expect(s.endsWith("…")).toBe(true);
    expect(s).toBe("Send the payroll deduction…");
  });

  it("linkChoices drops itself, done cards, loops, other desks, and sealed cards for a shared card", () => {
    const a = it_("a");
    const items = [a, it_("b", { waitsOn: "a" }), it_("c", { waitsOn: "b" }), it_("d", { status: "done" }), it_("e", { sealed: true }), it_("f", { workspaceId: "x" }), it_("g")];
    expect(linkChoices(a, items).map((x) => x.id)).toEqual(["g"]);
    const sealed = it_("s", { sealed: true });
    expect(linkChoices(sealed, [...items, sealed]).map((x) => x.id)).toEqual(["a", "b", "c", "e", "g"]);
  });

  it("waitingOn lists open cards that wait on this one", () => {
    const items = [it_("a"), it_("b", { waitsOn: "a" }), it_("c", { waitsOn: "a", status: "done" })];
    expect(waitingOn(items[0], items).map((x) => x.id)).toEqual(["b"]);
  });
});
