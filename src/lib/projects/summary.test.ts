import { describe, it, expect } from "vitest";
import { NO_PROJECT, colorOf, inProject, isOverdue, summarize } from "./summary";
import type { Item, Meeting, StoredProposal } from "@/lib/data/types";
import { proposal } from "@/lib/data/contract";

const base: Item = { id: "x", workspaceId: "w", createdBy: "me", proposalId: null, title: "t", detail: null, status: "open", ownerName: "Dana", dueDate: null, hrFunction: "TR", sealed: false, sourceQuote: "q" };
const it_ = (o: Partial<Item>): Item => ({ ...base, id: Math.random().toString(36), ...o });
const now = new Date(2026, 11, 5, 9);
const meetings: Meeting[] = [{ id: "m1", workspaceId: "w", createdBy: "me", title: "Kickoff", notes: "n", meetingDate: null, createdAt: "", project: "Benefits" }];
const prop = (o: Partial<StoredProposal> = {}): StoredProposal => ({ id: "p", meetingId: "m1", workspaceId: "w", createdBy: "me", status: "open", data: proposal(), ...o });

describe("project summaries", () => {
  it("counts lanes, gaps and proposals per project, in board order, no-project last", () => {
    const items = [
      it_({ project: undefined }),
      it_({ project: "Annual" }),
      it_({ project: "Benefits", status: "done" }),
      it_({ project: "Benefits", status: "in_progress", ownerName: null }),
      it_({ project: "Benefits", dueDate: "2026-12-01" }),
    ];
    const s = summarize(items, [prop(), prop({ status: "approved" })], meetings, now);
    expect(s.map((x) => x.name)).toEqual(["Annual", "Benefits", null]);
    const b = s[1];
    expect(b).toMatchObject({ total: 3, done: 1, inProgress: 1, open: 1, noOwner: 1, overdue: 1, waiting: 1, sealed: 0 });
    expect(s[2].key).toBe(NO_PROJECT);
  });

  it("keeps sealed cards out of every card number, and counts them only in `sealed`", () => {
    const items = [it_({ project: "Benefits", status: "done" }), it_({ project: "Benefits", sealed: true, ownerName: null, dueDate: "2026-12-01" })];
    const [b] = summarize(items, [], meetings, now);
    expect(b).toMatchObject({ total: 1, done: 1, open: 0, overdue: 0, noOwner: 0, sealed: 1 });
  });

  it("leaves sealed work out when asked, items and proposals alike", () => {
    const sealedP = prop({ data: proposal({ sensitivity: { level: "sealed", categories: ["medical"], reason: "r" } }) });
    const s = summarize([it_({ project: "Benefits", sealed: true })], [sealedP], meetings, now, { includeSealed: false });
    expect(s).toEqual([]);
  });

  it("colors come from the name: the same for every viewer, distinct across the demo projects", () => {
    const names = ["Open enrollment 2027", "Year-end reviews", "Handbook refresh", "Benefits vendor RFP", "Q1 hiring and onboarding"];
    expect(new Set(names.map(colorOf)).size).toBe(5);
    expect(colorOf("Open enrollment 2027")).toBe(colorOf("Open enrollment 2027"));
  });

  it("a done item is never overdue", () => {
    expect(isOverdue({ status: "done", dueDate: "2026-12-01" }, now)).toBe(false);
    expect(isOverdue({ status: "open", dueDate: "2026-12-04" }, now)).toBe(true);
    expect(isOverdue({ status: "open", dueDate: "2026-12-05" }, now)).toBe(false);
  });

  it("filters by project, null keeps everything", () => {
    const l = [it_({ project: "A" }), it_({ project: "B" }), it_({})];
    expect(inProject(l, "A")).toHaveLength(1);
    expect(inProject(l, NO_PROJECT)).toHaveLength(1);
    expect(inProject(l, null)).toHaveLength(3);
  });
});
