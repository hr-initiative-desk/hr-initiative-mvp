// R-Tier 1: a tapped number and the cards it opens always agree, and sealed work never matches. Written before the UI wiring.
import { describe, expect, it } from "vitest";
import type { Item } from "@/lib/data/types";
import { buildEdition } from "./edition";
import { applyFilter, BRIEF_FILTERS, isBriefFilter, matchesFilter } from "./filter";

const NOW = new Date(2026, 11, 7, 9, 0); // Monday Dec 7
const base: Omit<Item, "id" | "title" | "status" | "ownerName" | "dueDate" | "sealed"> = { workspaceId: "w", createdBy: "u", proposalId: null, detail: null, hrFunction: "OPS", sourceQuote: "q" };
const item = (id: string, over: Partial<Item>): Item => ({ ...base, id, title: `Item ${id}`, status: "open", ownerName: "Dana", dueDate: null, sealed: false, ...over });

const BOARD: Item[] = [
  item("late", { dueDate: "2026-12-03" }),
  item("lateProg", { status: "in_progress", dueDate: "2026-12-01", ownerName: null }),
  item("today", { dueDate: "2026-12-07" }),
  item("week", { dueDate: "2026-12-14" }),
  item("far", { dueDate: "2026-12-30" }),
  item("noDue", { ownerName: null }),
  item("prog", { status: "in_progress", dueDate: "2026-12-09" }),
  item("doneLate", { status: "done", dueDate: "2026-11-20", ownerName: null }),
  item("done", { status: "done" }),
  item("sealedLate", { sealed: true, dueDate: "2026-12-01", ownerName: null }),
  { ...item("unknownSeal", { dueDate: "2026-12-01", ownerName: null }), sealed: undefined } as unknown as Item,
];

describe("matchesFilter", () => {
  it("each filter matches exactly as many cards as the brief's number for it", () => {
    const nums = Object.fromEntries(buildEdition(BOARD, NOW).numbers.map((n) => [n.key, n.value]));
    for (const f of BRIEF_FILTERS) {
      expect(applyFilter(BOARD, f, NOW).length, f).toBe(nums[f]);
    }
  });

  it("puts the right cards under each number", () => {
    const ids = (f: (typeof BRIEF_FILTERS)[number]) => applyFilter(BOARD, f, NOW).map((i) => i.id).sort();
    expect(ids("overdue")).toEqual(["late", "lateProg"]);
    expect(ids("dueThisWeek")).toEqual(["prog", "today", "week"]);
    expect(ids("noOwner")).toEqual(["lateProg", "noDue"]);
    expect(ids("done")).toEqual(["done", "doneLate"]);
    expect(ids("inProgress")).toEqual(["lateProg", "prog"]);
  });

  it("never matches sealed work, or a card whose seal state is unknown (fails closed)", () => {
    for (const f of BRIEF_FILTERS) {
      const hit = applyFilter(BOARD, f, NOW).map((i) => i.id);
      expect(hit, f).not.toContain("sealedLate");
      expect(hit, f).not.toContain("unknownSeal");
    }
  });

  it("a done card is never overdue, due soon or needing an owner", () => {
    const d = item("d", { status: "done", dueDate: "2026-12-01", ownerName: null });
    expect(matchesFilter(d, "overdue", NOW)).toBe(false);
    expect(matchesFilter(d, "dueThisWeek", NOW)).toBe(false);
    expect(matchesFilter(d, "noOwner", NOW)).toBe(false);
  });
});

describe("applyFilter", () => {
  it("passes the list through untouched with no filter, or before the clock is known", () => {
    expect(applyFilter(BOARD, null, NOW)).toBe(BOARD);
    expect(applyFilter(BOARD, "overdue", null)).toBe(BOARD);
  });
});

describe("isBriefFilter", () => {
  it("accepts only the six known names", () => {
    expect(BRIEF_FILTERS.every(isBriefFilter)).toBe(true);
    expect(isBriefFilter("sealed")).toBe(false);
    expect(isBriefFilter(null)).toBe(false);
  });
});
