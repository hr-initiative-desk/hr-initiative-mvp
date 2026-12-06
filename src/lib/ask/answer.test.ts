import { describe, it, expect } from "vitest";
import { answer, intentOf, topThree } from "./answer";
import type { Item } from "@/lib/data/types";

const base: Item = { id: "x", workspaceId: "w", createdBy: "me", proposalId: null, title: "t", detail: null, status: "open", ownerName: "Dana Reyes", dueDate: null, hrFunction: "TR", sealed: false, sourceQuote: "q", project: "Benefits", roles: null };
let n = 0;
const it_ = (o: Partial<Item>): Item => ({ ...base, id: `i${n++}`, ...o });
const now = new Date(2026, 11, 5, 9);
const waiting = [{ title: "Book the trainer", project: "Reviews", sealed: false }, { title: "Cover Marcus while on medical leave", project: "Reviews", sealed: true }];

describe("Ask the desk (board data only)", () => {
  it("reads the intent from plain words", () => {
    expect(intentOf("What's waiting for me?")).toBe("waiting");
    expect(intentOf("Where are the bottlenecks?")).toBe("stuck");
    expect(intentOf("Summarize my projects")).toBe("projects");
    expect(intentOf("What's due this week?")).toBe("due");
    expect(intentOf("benefits")).toBe("search");
    expect(intentOf("update the review template")).toBe("search");
    expect(intentOf("the whole handbook")).toBe("search");
  });

  it("never mentions a sealed item, even when it matches", () => {
    const items = [it_({ title: "Send the FAQ" }), it_({ title: "Cover Marcus while on medical leave", sealed: true, dueDate: "2026-12-06" })];
    for (const q of ["waiting", "stuck", "projects", "due this week", "Marcus", "medical", "who owns what"]) {
      const a = answer(q, { items, waiting, now });
      expect(JSON.stringify(a)).not.toMatch(/Marcus|medical/i);
    }
  });

  it("lists what is waiting for a yes", () => {
    const a = answer("what is waiting for me", { items: [], waiting, now });
    expect(a.lines.map((l) => l.text)).toEqual(["Book the trainer"]);
  });

  it("finds overdue, ownerless and undated work as bottlenecks, worst first", () => {
    const items = [
      it_({ title: "No owner", ownerName: null, dueDate: "2026-12-20" }),
      it_({ title: "Late", dueDate: "2026-12-01" }),
      it_({ title: "No date" }),
      it_({ title: "Fine", dueDate: "2026-12-20" }),
      it_({ title: "Done late", status: "done", dueDate: "2026-12-01" }),
    ];
    expect(answer("bottlenecks", { items, waiting: [], now }).lines.map((l) => l.text)).toEqual(["Late", "No owner", "No date"]);
  });

  it("due this week covers today through seven days, by date", () => {
    const items = [it_({ title: "B", dueDate: "2026-12-12" }), it_({ title: "A", dueDate: "2026-12-05" }), it_({ title: "C", dueDate: "2026-12-13" }), it_({ title: "Old", dueDate: "2026-12-04" })];
    expect(answer("due this week", { items, waiting: [], now }).lines.map((l) => l.text)).toEqual(["A", "B"]);
  });

  it("summarizes each project with counts, never a person's score", () => {
    const items = [it_({ project: "Benefits", status: "done" }), it_({ project: "Benefits" }), it_({ project: "Hiring" })];
    const a = answer("summarize my projects", { items, waiting: [], now });
    expect(a.lines.map((l) => l.text)).toEqual(["Benefits: 1 of 2 done, 1 open", "Hiring: 0 of 1 done, 1 open"]);
    expect(JSON.stringify(a).toLowerCase()).not.toMatch(/score|rating|rank/);
  });

  it("searches titles for anything else, and says so when nothing matches", () => {
    const items = [it_({ title: "Send the benefits FAQ" }), it_({ title: "Post roles" })];
    expect(answer("benefits", { items, waiting: [], now }).lines.map((l) => l.text)).toEqual(["Send the benefits FAQ"]);
    expect(answer("zebra", { items, waiting: [], now }).lines).toEqual([]);
    expect(answer("tell me about the roles", { items, waiting: [], now }).lines.map((l) => l.text)).toEqual(["Post roles"]);
  });
});

describe("questions about people become questions about work", () => {
  const items = [
    it_({ title: "Late memo", ownerName: "Dana Reyes", dueDate: "2026-12-01" }),
    it_({ title: "Fine card", ownerName: "Jordan Kim", dueDate: "2026-12-20" }),
    it_({ title: "Orphan", ownerName: null, dueDate: "2026-12-20" }),
  ];
  it("answers 'who needs the most help' with the work that needs a hand, never a tally per person", () => {
    for (const q of ["who needs the most help", "Who is struggling?", "who is overloaded", "who's busiest"]) {
      const a = answer(q, { items, waiting: [], now });
      expect(a.intent).toBe("help");
      expect(a.lines.map((l) => l.text)).toEqual(["Late memo", "Orphan"]);
      expect(a.lines.some((l) => /open card/.test(l.text))).toBe(false);
      expect(a.note).toBeTruthy();
    }
  });
  it("leaves role words like support to the title search", () => {
    expect(intentOf("benefits support rollout")).toBe("search");
  });
  it("keeps the 'not a judgment' wording on screen, out of the lead that gets spoken", () => {
    const a = answer("who owns what", { items, waiting: [], now });
    expect(a.intent).toBe("owners");
    expect(a.lead).not.toMatch(/judgment/i);
    expect(a.note).toMatch(/judgment/i);
  });
});

describe("top three this week", () => {
  it("picks open, unsealed work by nearest date, then the most people involved", () => {
    const roles = (k: number) => ({ responsible: "A", approve: null, consult: Array.from({ length: k }, (_, j) => `C${j}`), support: [], inform: [] });
    const items = [
      it_({ title: "Far", dueDate: "2026-12-30", roles: roles(5) }),
      it_({ title: "Soon few", dueDate: "2026-12-08", roles: roles(0) }),
      it_({ title: "Soon many", dueDate: "2026-12-08", roles: roles(3) }),
      it_({ title: "Sealed soon", dueDate: "2026-12-06", sealed: true }),
      it_({ title: "Done", dueDate: "2026-12-06", status: "done" }),
      it_({ title: "Next", dueDate: "2026-12-10" }),
      it_({ title: "Ancient", dueDate: "2026-11-01" }),
    ];
    expect(topThree(items, now).map((i) => i.title)).toEqual(["Soon many", "Soon few", "Next"]);
  });
});
