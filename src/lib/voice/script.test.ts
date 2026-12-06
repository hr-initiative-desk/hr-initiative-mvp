// R-Tier 1: the desk never speaks sealed work. Every spoken string passes the sensitivity net, fails closed, and is capped.
import { describe, expect, it } from "vitest";
import type { Item } from "@/lib/data/types";
import { answer } from "@/lib/ask/answer";
import { buildBrief } from "@/lib/brief/brief";
import { answerSpeech, briefSpeech, speakable, summarySpeech, MAX_SPEECH } from "./script";

const NOW = new Date(2026, 11, 7, 9, 0);
const base: Omit<Item, "id" | "title" | "status" | "ownerName" | "dueDate" | "sealed"> = { workspaceId: "w", createdBy: "u", proposalId: null, detail: null, hrFunction: "OPS", sourceQuote: "q" };
const item = (id: string, over: Partial<Item>): Item => ({ ...base, id, title: `Item ${id}`, status: "open", ownerName: "Dana", dueDate: null, sealed: false, ...over });

describe("speakable", () => {
  it("refuses text with sealed category words, whatever the source", () => {
    for (const t of ["Review Jordan's salary", "FMLA paperwork for Sam", "Close the harassment investigation", "Draft the PIP"]) {
      expect(speakable(t)).toEqual({ ok: false, reason: "sensitive" });
    }
  });
  it("refuses empty text and caps long text", () => {
    expect(speakable("   ")).toEqual({ ok: false, reason: "empty" });
    const s = speakable("word ".repeat(1000));
    expect(s.ok && s.text.length).toBe(MAX_SPEECH);
  });
  it("passes ordinary work talk", () => {
    expect(speakable("Book the onboarding room for Monday")).toEqual({ ok: true, text: "Book the onboarding room for Monday" });
  });
});

describe("answerSpeech", () => {
  it("never speaks a sealed card, even if one reaches the answer", () => {
    const items = [item("a", { title: "Order laptops", dueDate: "2026-12-09" }), item("s", { title: "Secret thing", sealed: true, dueDate: "2026-12-09" })];
    const s = answerSpeech(answer("What's due this week?", { items, waiting: [], now: NOW }));
    expect(s.ok).toBe(true);
    if (s.ok) { expect(s.text).toContain("Order laptops"); expect(s.text).not.toContain("Secret"); }
  });
  it("refuses the whole answer if any spoken line carries a sealed word", () => {
    const leak = { intent: "search" as const, lead: "1 card matches:", lines: [{ id: "x", text: "Approve the raise for Kim" }] };
    expect(answerSpeech(leak)).toEqual({ ok: false, reason: "sensitive" });
  });
  it("gets to the point: the lead, three lines, a count of the rest", () => {
    const lines = Array.from({ length: 8 }, (_, k) => ({ id: `l${k}`, text: `Task ${k}` }));
    const s = answerSpeech({ intent: "search", lead: "8 cards match:", lines });
    expect(s.ok && s.text).toBe("8 cards match. Task 0. Task 1. Task 2. And 5 more on screen.");
  });
  it("never speaks the on-screen note (disclaimers stay on screen)", () => {
    const s = answerSpeech({ intent: "owners", lead: "Open cards by owner:", note: "A count of work, not a judgment of anyone.", lines: [{ id: "a", text: "Dana: 2 open cards" }] });
    expect(s.ok && s.text).toBe("Open cards by owner. Dana: 2 open cards.");
  });
  it("speaks an agent summary as two sentences at most", () => {
    expect(summarySpeech("Five open cards. Two are late. I lined up 3 steps. More detail here.")).toEqual({ ok: true, text: "Five open cards. Two are late." });
  });
});

describe("briefSpeech", () => {
  it("reads only shareable items and never sealed ones", () => {
    const b = buildBrief([item("late", { title: "Post the job ad", dueDate: "2026-12-01" }), item("s", { title: "Hidden thing", sealed: true, dueDate: "2026-12-01" })], NOW);
    const s = briefSpeech(b, "Monday, December 7");
    expect(s.ok).toBe(true);
    if (s.ok) {
      expect(s.text).toContain("Post the job ad");
      expect(s.text).not.toContain("Hidden");
      expect(s.text).toContain("Sealed items are not included.");
    }
  });
  it("says so when the board is empty", () => {
    const s = briefSpeech(buildBrief([], NOW), "Monday");
    expect(s.ok && s.text).toMatch(/no brief/);
  });
});
