// R-Tier 1: the newspaper edition of the Monday brief. Written before edition.ts was wired in (watched to fail first).
import { describe, expect, it } from "vitest";
import type { Item } from "@/lib/data/types";
import { buildEdition, featured, trimQuote, STORIES } from "./edition";

const NOW = new Date(2026, 11, 7, 9, 0); // Monday Dec 7
const base: Omit<Item, "id" | "title" | "status" | "ownerName" | "dueDate" | "sealed"> = { workspaceId: "w", createdBy: "u", proposalId: null, detail: null, hrFunction: "OPS", sourceQuote: "We agreed to get this done before the review." };
const item = (id: string, over: Partial<Item>): Item => ({ ...base, id, title: `Item ${id}`, status: "open", ownerName: "Dana", dueDate: null, sealed: false, ...over });

describe("buildEdition", () => {
  it("never carries a sealed card, its title or its quote, anywhere in the edition (fails closed)", () => {
    const odd = { ...item("u", { title: "Unknown seal state" }), sealed: undefined } as unknown as Item;
    const e = buildEdition([
      item("a", { dueDate: "2026-12-09" }),
      item("s", { sealed: true, title: "Secret move", sourceQuote: "Jordan will pick one by Friday", dueDate: "2026-12-01", hrFunction: "ER" }),
      odd,
    ], NOW);
    const json = JSON.stringify(e);
    expect(json).not.toContain("Secret move");
    expect(json).not.toContain("Jordan will pick one by Friday");
    expect(json).not.toContain("Unknown seal state");
    expect(json).not.toContain('"ER"');
    expect(e.total).toBe(1);
    expect(e.numbers.find((n) => n.key === "overdue")?.value).toBe(0);
  });

  it("leads with the most pressing card: overdue before due this week before in progress", () => {
    const e = buildEdition([
      item("prog", { status: "in_progress" }),
      item("week", { dueDate: "2026-12-10" }),
      item("late", { dueDate: "2026-12-03" }),
      item("done", { status: "done" }),
    ], NOW);
    expect(e.lead?.id).toBe("late");
    expect(e.lead?.kicker).toBe("overdue");
    expect(e.lead?.days).toBe(-4);
    expect(e.stories.map((s) => s.id)).toEqual(["week", "prog", "done"]);
  });

  it("is deterministic: the same board prints the same edition in any input order", () => {
    const list = [item("b", { title: "Beta" }), item("a", { title: "Alpha" }), item("c", { title: "Gamma", dueDate: "2026-12-08" })];
    const one = buildEdition(list, NOW);
    const two = buildEdition([...list].reverse(), NOW);
    expect(JSON.stringify(two)).toBe(JSON.stringify(one));
    expect(one.lead?.title).toBe("Gamma");
  });

  it("caps the stories under the lead and never repeats the lead", () => {
    const e = buildEdition(Array.from({ length: 9 }, (_, n) => item(`i${n}`, {})), NOW);
    expect(e.stories).toHaveLength(STORIES);
    expect(e.stories.map((s) => s.id)).not.toContain(e.lead?.id);
    expect(featured(e).size).toBe(STORIES + 1);
  });

  it("quotes the card's own words verbatim, and the pull quote comes from a story, not the lead", () => {
    const e = buildEdition([
      item("late", { dueDate: "2026-12-01", sourceQuote: "Lead words here." }),
      item("next", { sourceQuote: "Priya said the offer letters go out once legal signs off." }),
    ], NOW);
    expect(e.lead?.quote).toBe("Lead words here.");
    expect(e.pull?.text).toBe("Priya said the offer letters go out once legal signs off.");
    expect(e.pull?.id).toBe("next");
  });

  it("prefers a pull quote the page does not already show, from a card past the stories", () => {
    const e = buildEdition(Array.from({ length: 6 }, (_, n) => item(`i${n}`, { title: `T${n}`, sourceQuote: `Words from card number ${n}.` })), NOW);
    const onPage = new Set([e.lead?.id, ...e.stories.map((s) => s.id)]);
    expect(e.pull).not.toBeNull();
    expect(onPage.has(e.pull!.id)).toBe(false);
  });

  it("counts cards, never people: numbers and areas hold no names", () => {
    const e = buildEdition([
      item("a", { ownerName: "Dana", hrFunction: "TA" }),
      item("b", { ownerName: "Dana", hrFunction: "TA" }),
      item("c", { ownerName: null, hrFunction: "PY" }),
    ], NOW);
    expect(e.areas).toEqual([{ area: "TA", count: 2 }, { area: "PY", count: 1 }]);
    expect(JSON.stringify(e.numbers)).not.toContain("Dana");
    expect(JSON.stringify(e.areas)).not.toContain("Dana");
    expect(e.numbers.find((n) => n.key === "noOwner")?.value).toBe(1);
  });

  it("an empty board prints no lead, no stories and no pull quote", () => {
    const e = buildEdition([], NOW);
    expect(e.lead).toBeNull();
    expect(e.stories).toEqual([]);
    expect(e.pull).toBeNull();
    expect(e.total).toBe(0);
  });
});

describe("trimQuote", () => {
  it("leaves short quotes alone and collapses whitespace only", () => {
    expect(trimQuote("  Keep   this  ", 50)).toBe("Keep this");
  });
  it("cuts long quotes at a word and marks the cut, keeping the words it keeps", () => {
    const q = "The team agreed that onboarding packets should go out a full week before the start date, not the day before.";
    const t = trimQuote(q, 60);
    expect(t.endsWith("…")).toBe(true);
    expect(t.length).toBeLessThanOrEqual(61);
    expect(q.startsWith(t.slice(0, -1))).toBe(true);
  });
});
