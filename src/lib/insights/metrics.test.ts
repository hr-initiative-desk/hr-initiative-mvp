import { describe, expect, it } from "vitest";
import { cleanWeights, computeInsights, median, type MeetingStat } from "./metrics";
import type { Item, ItemEvent } from "@/lib/data/types";

const now = new Date("2026-12-05T12:00:00Z");
const daysAgo = (d: number, h = 0) => new Date(now.getTime() - d * 86_400_000 - h * 3_600_000).toISOString();
let n = 0;
function card(p: Partial<Item> & { approved: string; done?: string }): { item: Item; events: ItemEvent[] } {
  const id = `i${n++}`;
  const item: Item = { id, workspaceId: "w", createdBy: "u", proposalId: null, title: "t", detail: null, status: p.done ? "done" : p.status ?? "open", ownerName: p.ownerName ?? null, dueDate: p.dueDate ?? null, hrFunction: p.hrFunction ?? "TR", sealed: p.sealed ?? false, sourceQuote: "q" };
  const events: ItemEvent[] = [{ id: `${id}c`, itemId: id, actor: "u", action: "created", before: null, after: {}, at: p.approved }];
  if (p.done) events.push({ id: `${id}d`, itemId: id, actor: "u", action: "moved", before: { status: "in_progress" }, after: { status: "done" }, at: p.done });
  return { item, events };
}
const run = (cs: ReturnType<typeof card>[], meetings: MeetingStat[] = [], window: 7 | 30 | 90 = 30) =>
  computeInsights({ items: cs.map((c) => c.item), history: Object.fromEntries(cs.map((c) => [c.item.id, c.events])), meetings, now, window });

describe("insights", () => {
  it("median", () => {
    expect(median([])).toBeNull();
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });

  it("measures time to done, on time and overdue from standard cards in the window", () => {
    const cs = [
      card({ approved: daysAgo(10), done: daysAgo(6), dueDate: "2026-12-01", ownerName: "A" }), // 4 days, done Nov 29: on time
      card({ approved: daysAgo(10), done: daysAgo(2), dueDate: "2026-11-30", ownerName: "B" }), // 8 days, late
      card({ approved: daysAgo(3), dueDate: "2026-12-01" }), // open, overdue
      card({ approved: daysAgo(3), dueDate: "2026-12-20", ownerName: "C" }), // open, not late
      card({ approved: daysAgo(200), done: daysAgo(150) }), // outside the window
    ];
    const r = run(cs);
    expect(r.timeToDone).toMatchObject({ kind: "measured", value: 6, n: 2 });
    expect(r.onTime).toMatchObject({ value: 50, n: 2, met: false });
    expect(r.overdue).toMatchObject({ value: 50, n: 2, met: false });
    expect(r.withOwner).toMatchObject({ value: 75, n: 4, met: true });
  });

  it("leaves sealed work out of every number, so it cannot show that sealed work exists", () => {
    const base = [card({ approved: daysAgo(5), done: daysAgo(1), dueDate: "2026-12-10" })];
    const withSealed = [...base, card({ approved: daysAgo(5), done: daysAgo(1), dueDate: "2026-11-01", sealed: true, hrFunction: "ER" }), card({ approved: daysAgo(2), sealed: true, dueDate: "2026-11-01" })];
    const strip = (x: ReturnType<typeof run>) => JSON.stringify(x);
    expect(strip(run(withSealed))).toBe(strip(run(base)));
  });

  it("meeting to board is the median minutes from saving a meeting to its first approval", () => {
    const ms: MeetingStat[] = [
      { at: daysAgo(2, 1), firstApprovedAt: new Date(t(daysAgo(2, 1)) + 2 * 60_000).toISOString() },
      { at: daysAgo(3), firstApprovedAt: new Date(t(daysAgo(3)) + 6 * 60_000).toISOString() },
      { at: daysAgo(4), firstApprovedAt: null },
    ];
    const r = run([], ms);
    expect(r.meetingToBoard).toMatchObject({ value: 4, n: 2, met: false });
    expect(r.saved.counts.meetings).toBe(3);
  });

  it("time saved follows the stated formula and its weights", () => {
    const cs = [card({ approved: daysAgo(1) }), card({ approved: daysAgo(1) })];
    const ms: MeetingStat[] = [{ at: daysAgo(1), firstApprovedAt: daysAgo(1) }];
    const r = run(cs, ms);
    expect(r.saved.minutes).toBe(2 * 3 + 15 - 5);
    expect(r.saved.perMeeting).toBe(16);
    expect(computeInsights({ items: cs.map((c) => c.item), history: Object.fromEntries(cs.map((c) => [c.item.id, c.events])), meetings: ms, now, window: 30, weights: { approved: 10, meeting: 0, brief: 0, followUp: 0, review: 0 } }).saved.minutes).toBe(20);
  });

  it("hides any area with fewer than 3 cards and never keys a number by a person", () => {
    const cs = [
      ...[1, 2, 3].map(() => card({ approved: daysAgo(5), done: daysAgo(1), hrFunction: "TR", ownerName: "Dana Reyes" })),
      ...[1, 2].map(() => card({ approved: daysAgo(5), done: daysAgo(1), hrFunction: "PY", ownerName: "Priya Shah" })),
    ];
    const r = run(cs);
    expect(r.byArea).toEqual([{ area: "TR", done: 3 }]);
    expect(r.hiddenGroups).toBe(1);
    expect(JSON.stringify(r)).not.toMatch(/Dana|Priya/);
  });

  it("agent tiles stay not measured until server-side agent logging exists", () => {
    const r = run([]);
    for (const k of ["cleanApprovals", "agentSteps", "followUps"] as const) expect(r[k].kind).toBe("not_measured");
    expect(r.saved.counts.briefs).toBeNull();
  });

  it("shows an 8 week trend and cleans stored weights", () => {
    expect(run([card({ approved: daysAgo(1), done: daysAgo(0, 1) })]).trend.at(-1)).toMatchObject({ approved: 1, done: 1 });
    expect(run([]).trend).toHaveLength(8);
    expect(cleanWeights({ approved: -1, meeting: 20, brief: "x" })).toEqual({ approved: 3, meeting: 20, brief: 20, followUp: 5, review: 5 });
  });
});
function t(iso: string) { return Date.parse(iso); }
