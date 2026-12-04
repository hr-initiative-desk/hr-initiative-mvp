// R-Tier 1: the Monday brief never sees a sealed item. Written before brief.ts (watched to fail first).
import { describe, expect, it } from "vitest";
import { createLocalRepo } from "@/lib/data/local";
import { handProposal } from "@/lib/extraction/hand";
import type { Item } from "@/lib/data/types";
import { briefText, buildBrief } from "./brief";

const NOW = new Date(2026, 11, 7, 9, 0); // Monday Dec 7
const base: Omit<Item, "id" | "title" | "status" | "ownerName" | "dueDate" | "sealed"> = { workspaceId: "w", createdBy: "u", proposalId: null, detail: null, hrFunction: "OPS", sourceQuote: "q" };
const item = (id: string, over: Partial<Item>): Item => ({ ...base, id, title: `Item ${id}`, status: "open", ownerName: "Dana", dueDate: null, sealed: false, ...over });

describe("buildBrief", () => {
  it("drops sealed items, and anything not explicitly unsealed (fails closed)", () => {
    const odd = { ...item("u", {}), sealed: undefined } as unknown as Item;
    const b = buildBrief([item("a", {}), item("s", { sealed: true, title: "Secret" }), odd], NOW);
    const json = JSON.stringify(b);
    expect(json).not.toContain('"s"');
    expect(json).not.toContain('"u"');
    expect(json).not.toContain("Secret");
    expect(b.counts.open).toBe(1);
  });
  it("a stale list holding a just-sealed item drops it", () => {
    const list = [item("a", {}), item("b", {})];
    const after = list.map((i) => (i.id === "b" ? { ...i, sealed: true } : i));
    expect(buildBrief(after, NOW).counts.open).toBe(1);
  });
  it("groups overdue, due this week, in progress, done, and missing owner", () => {
    const b = buildBrief([
      item("late", { dueDate: "2026-12-04" }),
      item("week", { dueDate: "2026-12-10" }),
      item("later", { dueDate: "2027-01-10" }),
      item("prog", { status: "in_progress", dueDate: "2027-01-10" }),
      item("done", { status: "done" }),
      item("orphan", { ownerName: null, dueDate: "2027-01-10" }),
    ], NOW);
    expect(b.overdue.map((l) => l.id)).toEqual(["late"]);
    expect(b.dueThisWeek.map((l) => l.id)).toEqual(["week"]);
    expect(b.inProgress.map((l) => l.id)).toEqual(["prog"]);
    expect(b.done.map((l) => l.id)).toEqual(["done"]);
    expect(b.noOwner.map((l) => l.id)).toEqual(["orphan"]);
    expect(b.counts).toEqual({ open: 4, inProgress: 1, done: 1 });
  });
  it("every line points at its card", () => {
    const b = buildBrief([item("x", { dueDate: "2026-12-08" })], NOW);
    expect(b.dueThisWeek[0]).toMatchObject({ id: "x", title: "Item x" });
  });
  it("plain text has no dashes and names no sealed title", () => {
    const t = briefText(buildBrief([item("x", { dueDate: "2026-12-08", title: "Book the fair room" }), item("s", { sealed: true, title: "Sealed matter" })], NOW), "Dec 7");
    expect(t).not.toContain("Sealed matter");
    expect(t).toContain("Book the fair room");
    expect([0x2013, 0x2014].some((c) => t.includes(String.fromCharCode(c)))).toBe(false);
  });
});

describe("brief from the repo", () => {
  it("contains no sealed id, even for the sealed item's creator", async () => {
    const repo = createLocalRepo();
    const ws = await repo.createWorkspace("me", "Team");
    for (const title of ["Book the benefits fair room", "Schedule the FMLA paperwork review"]) {
      const m = await repo.saveMeeting("me", ws.id, { title, notes: title });
      const [p] = await repo.saveProposals("me", m.id, [handProposal({ title, ownerName: null })]);
      await repo.acceptProposal("me", p.id);
    }
    const items = await repo.listItems("me", ws.id);
    const sealedIds = items.filter((i) => i.sealed).map((i) => i.id);
    expect(sealedIds.length).toBe(1);
    const b = buildBrief(await repo.boardShareable("me", ws.id), NOW);
    const json = JSON.stringify(b);
    for (const id of sealedIds) expect(json).not.toContain(id);
    expect(json).not.toContain("FMLA");
    expect(b.noOwner.length).toBe(1);
  });
});
