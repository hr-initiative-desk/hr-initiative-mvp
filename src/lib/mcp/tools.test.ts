// R-Tier 1: pure tool answers. Nothing about a person is scored or ranked; sealed rows never get through.
import { describe, it, expect } from "vitest";
import { commitments, isMine, itemView, mondayBrief, search, waitingOnMe, type SharedItem } from "./tools";

const now = new Date(2026, 11, 7, 12); // Monday Dec 7
const it_ = (over: Partial<SharedItem>): SharedItem => ({ id: "x", title: "Task", detail: null, status: "open", owner: "Mo", due: null, area: "TR", project: null, quote: "Mo will do it.", waitsOn: null, createdByMe: true, ...over });
const board = [
  it_({ id: "a", title: "Send benefits guide", owner: "Mohales Deis", due: "2026-12-04", quote: "Mohales will send the guide by Friday." }),
  it_({ id: "b", title: "Book trainer", owner: "Mo", due: "2026-12-10" }),
  it_({ id: "c", title: "Order badges", owner: "Priya", due: "2026-12-09", waitsOn: "b" }),
  it_({ id: "d", title: "Plan offsite", owner: "Mohales", due: "2026-12-30" }),
  it_({ id: "e", title: "Old done thing", owner: "Mohales", due: "2026-12-01", status: "done" }),
];

describe("isMine", () => {
  it("matches full name, first name and a short form, never a different person", () => {
    expect(isMine("Mohales Deis", "Mohales Deis")).toBe(true);
    expect(isMine("Mohales", "Mohales Deis")).toBe(true);
    expect(isMine("Mo", "Mohales Deis")).toBe(true);
    expect(isMine("Mohales Smith", "Mohales Deis")).toBe(false);
    expect(isMine("Priya", "Mohales Deis")).toBe(false);
    expect(isMine(null, "Mohales Deis")).toBe(false);
    expect(isMine("Mo", null)).toBe(false);
  });
});

describe("commitments", () => {
  it("this week includes late ones, sorted by date, with the source quote", () => {
    const list = commitments(board, { me: "Mohales Deis", when: "this_week", whose: "me", now });
    expect(list.map((c) => c.id)).toEqual(["a", "b"]);
    expect(list[0].source_quote).toBe("Mohales will send the guide by Friday.");
    expect(list[0].days_until_due).toBe(-3);
  });
  it("overdue, all, and the whole desk", () => {
    expect(commitments(board, { me: "Mohales Deis", when: "overdue", whose: "me", now }).map((c) => c.id)).toEqual(["a"]);
    expect(commitments(board, { me: "Mohales Deis", when: "all", whose: "me", now }).map((c) => c.id)).toEqual(["a", "b", "d"]);
    expect(commitments(board, { me: "Mohales Deis", when: "this_week", whose: "desk", now }).map((c) => c.id)).toEqual(["a", "c", "b"]);
  });
  it("drops anything that arrives marked sealed (second fence)", () => {
    const leaked = { ...it_({ id: "s", owner: "Mo", due: "2026-12-08" }), sealed: true } as SharedItem;
    expect(commitments([leaked], { me: "Mo", when: "all", whose: "me", now })).toEqual([]);
    expect(search([leaked], "task", { includeDone: true, now })).toEqual([]);
  });
});

describe("search, item, waiting, brief", () => {
  it("search needs every word and skips done unless asked", () => {
    expect(search(board, "benefits guide", { includeDone: false, now }).map((c) => c.id)).toEqual(["a"]);
    expect(search(board, "done thing", { includeDone: false, now })).toEqual([]);
    expect(search(board, "done thing", { includeDone: true, now }).map((c) => c.id)).toEqual(["e"]);
    expect(search(board, " ", { includeDone: true, now })).toEqual([]);
  });
  it("item view shows what it waits on and what waits on it", () => {
    expect(itemView(board, "c", now)!.waits_on!.id).toBe("b");
    expect(itemView(board, "b", now)!.holding_up.map((x) => x.id)).toEqual(["c"]);
    expect(itemView(board, "nope", now)).toBeNull();
  });
  it("waiting on me lists proposals, cards held up by mine, and mine held up by others", () => {
    const w = waitingOnMe(board, [{ id: "p1", title: "Book room", owner: null, due: null }], { me: "Mohales Deis", now });
    expect(w.needs_your_yes.map((p) => p.id)).toEqual(["p1"]);
    expect(w.holding_up_others.map((r) => [r.yours.id, r.waiting.map((x) => x.id)])).toEqual([["b", ["c"]]]);
    expect(w.you_wait_on).toEqual([]);
  });
  it("the brief is plain text with no per-person counts", () => {
    const b = mondayBrief(board, now);
    expect(b.text).toContain("Send benefits guide");
    expect(b.count).toBe(5);
    expect(b.text).not.toMatch(/Mohales: \d|Priya: \d/);
  });
});
