// R-Tier 1: the agent sees only clean shareable cards, its tools only read, and its proposals point at real cards and never judge a person.
import { describe, expect, it } from "vitest";
import { checkFinish, cleanBoard, listCards, projectStatus, runTool, workFor, type AgentCard } from "./tools";
import { localPlan } from "./local";

const T = "2026-12-07";
const card = (ref: string, o: Partial<AgentCard> = {}): AgentCard => ({ ref, title: `Card ${ref}`, status: "open", owner: "Dana Lee", due: null, project: "Open enrollment", fn: "OPS", waitsOn: null, people: 1, ...o });
const board = [
  card("c1", { due: "2026-12-01" }),
  card("c2", { owner: null, due: "2026-12-10" }),
  card("c3", { waitsOn: "c1", project: "Handbook" }),
  card("c4", { status: "done", due: "2026-11-01" }),
];

describe("agent tools", () => {
  it("drops any card the sensitivity net flags before the model sees it", () => {
    const b = cleanBoard([card("ok"), card("x", { title: "Process FMLA paperwork" }), card("y", { project: "Salary review" })]);
    expect(b.map((c) => c.ref)).toEqual(["ok"]);
  });
  it("filters overdue, no owner, blocked and due soon", () => {
    expect(listCards(board, { overdue: true }, T).map((c) => c.ref)).toEqual(["c1"]);
    expect(listCards(board, { noOwner: true }, T).map((c) => c.ref)).toEqual(["c2"]);
    expect(listCards(board, { blocked: true }, T).map((c) => c.ref)).toEqual(["c3"]);
    expect(listCards(board, { dueWithinDays: 7 }, T).map((c) => c.ref)).toEqual(["c2"]);
  });
  it("counts per project and lists work for a person (work only)", () => {
    expect(projectStatus(board, {}, T).find((p) => p.project === "Open enrollment")).toMatchObject({ total: 3, done: 1, overdue: 1, noOwner: 1 });
    expect(workFor(board, { name: "dana" }, T).map((c) => c.ref)).toEqual(["c1", "c3"]);
  });
  it("spells out the card a blocked card waits on, so the model never guesses", () => {
    expect(listCards(board, { blocked: true }, T)[0]).toMatchObject({ ref: "c3", waitsOn: "c1", waitsOnTitle: "Card c1", waitsOnStatus: "open" });
    expect(listCards(board, { noOwner: true }, T)[0]).not.toHaveProperty("waitsOnTitle");
  });
  it("never spells out a sealed card a shareable card waits on", () => {
    const b = cleanBoard([card("c1", { title: "Process FMLA paperwork" }), card("c2", { waitsOn: "c1" })]);
    const got = listCards(b, {}, T);
    expect(got.map((c) => c.ref)).toEqual(["c2"]);
    expect(got[0]).not.toHaveProperty("waitsOnTitle");
    expect(workFor(b, { name: "dana" }, T)[0]).not.toHaveProperty("waitsOnTitle");
  });
  it("drops a reason or summary sentence that puts an owner on someone else's card", () => {
    const b = [card("c1", { title: "Finish the legal read", owner: "Maya Chen" }), card("c2", { title: "Update the travel section", owner: "Priya Shah" }), card("c5", { title: "Order laptops", owner: "Sam Okafor" })];
    const f = checkFinish({ drafts: [],
      summary: "Finish the legal read is late. I suggest linking Update the travel section to it. Sam Okafor can start Finish the legal read today. Maya Chen owns Finish the legal read.",
      actions: [
        { kind: "open", ref: "c1", why: "Sam Okafor can confirm it is ready." },
        { kind: "open", ref: "c1", why: "Maya Chen can confirm it is ready." },
      ] }, b);
    expect(f.finish.actions.map((a) => a.why)).toEqual(["Maya Chen can confirm it is ready."]);
    expect(f.finish.summary).toBe("Finish the legal read is late. Maya Chen owns Finish the legal read.");
  });
  it("never proposes relinking a card that already waits on another", () => {
    const f = checkFinish({ summary: "", drafts: [], actions: [
      { kind: "link", ref: "c3", waitsOn: "c2", why: "Make the blocker explicit" },
      { kind: "link", ref: "c2", waitsOn: "c1", why: "It needs the first card" },
    ] }, board);
    expect(f.finish.actions.map((a) => a.ref)).toEqual(["c2"]);
  });
  it("rejects bad arguments and unknown tools without throwing", () => {
    expect(runTool("list_cards", { dueWithinDays: "soon" }, board, T)).toEqual({ error: "bad arguments" });
    expect(runTool("delete_everything", {}, board, T)).toMatchObject({ error: expect.stringContaining("unknown") });
  });
});

describe("checkFinish", () => {
  it("keeps only proposals on real cards, drops self links, judging words and sealed words", () => {
    const c = checkFinish({
      summary: "Two cards are late.",
      actions: [
        { kind: "move", ref: "c1", to: "in_progress", why: "Late and not started" },
        { kind: "move", ref: "c99", to: "done", why: "Invented card" },
        { kind: "link", ref: "c2", waitsOn: "c2", why: "Self link" },
        { kind: "open", ref: "c2", why: "Dana is unreliable" },
      ],
      drafts: [
        { to: "Dana", about: ["c1", "c77"], text: "Hi Dana, anything blocking the enrollment card?" },
        { to: "Sam", about: [], text: "Sam, about your salary review" },
      ],
    }, board);
    expect(c.finish.actions.map((a) => a.ref)).toEqual(["c1"]);
    expect(c.finish.drafts).toHaveLength(1);
    expect(c.finish.drafts[0].about).toEqual(["c1"]);
    expect(c.dropped).toBe(4);
  });
  it("blanks a summary that judges a person", () => {
    expect(checkFinish({ summary: "Dana is the worst at deadlines.", actions: [], drafts: [] }, board).finish.summary).toBe("");
  });
});

describe("built-in planner", () => {
  it("proposes starting late work, naming owners, and drafts check-ins only for real owners", () => {
    const p = localPlan("Clear the bottlenecks", board, T);
    expect(p.steps.map((s) => s.tool)).toContain("list_cards");
    expect(p.finish.actions).toContainEqual(expect.objectContaining({ kind: "move", ref: "c1", to: "in_progress" }));
    expect(p.finish.actions).toContainEqual(expect.objectContaining({ kind: "open", ref: "c2" }));
    expect(p.finish.drafts.map((d) => d.to)).toEqual(["Dana Lee"]);
    expect(checkFinish(p.finish, board).dropped).toBe(0);
  });
});

describe("review fixes", () => {
  it("drops a summary that compares people by their late work, and drafts with links or to non-owners", () => {
    const c = checkFinish({
      summary: "Dana owns most of the late cards.",
      actions: [{ kind: "move", ref: "c4", to: "done", why: "Already done" }],
      drafts: [
        { to: "Dana", about: ["c1"], text: "Hi Dana, see https://evil.example/login to update it." },
        { to: "Mallory", about: ["c1"], text: "Hi, anything blocking this?" },
      ],
    }, board);
    expect(c.finish.summary).toBe("");
    expect(c.finish.actions).toHaveLength(0); // already in that status
    expect(c.finish.drafts).toHaveLength(0);
  });
  it("clamps over-long model output instead of discarding the run", async () => {
    const { clampFinish, Finish } = await import("./tools");
    const raw = { summary: "x".repeat(2000), actions: Array.from({ length: 9 }, () => ({ kind: "open", ref: "c1", why: "y".repeat(500) })), drafts: [] };
    const f = Finish.safeParse(clampFinish(raw));
    expect(f.success).toBe(true);
    if (f.success) { expect(f.data.actions).toHaveLength(6); expect(f.data.summary).toHaveLength(900); }
  });
  it("clears a waits-on ref that points at a dropped card", () => {
    const b = cleanBoard([card("a", { waitsOn: "x" }), card("x", { title: "Severance letter" })]);
    expect(b).toEqual([expect.objectContaining({ ref: "a", waitsOn: null })]);
  });
});

const EM = String.fromCharCode(0x2014);
const EN = String.fromCharCode(0x2013);
describe("tidyText", () => {
  it("swaps refs for titles, cuts unknown refs and removes dashes", () => {
    const f = checkFinish({
      summary: `Card c1 is late (c3) and c99 is odd ${EM} start there.`,
      actions: [{ kind: "open", ref: "c2", why: `Waits on c1 ${EN} open it.` }],
      drafts: [{ to: "Dana", about: ["c1"], text: `Hi Dana ${EM} can I help with c1?` }],
    }, board);
    expect(f.finish.summary).toBe('Card "Card c1" is late "Card c3" and is odd, start there.');
    expect(f.finish.actions[0].why).toBe('Waits on "Card c1", open it.');
    expect(f.finish.drafts[0].text).toBe('Hi Dana, can I help with "Card c1"?');
  });
});

describe("follow_ups tool", () => {
  const T2 = "2026-12-05";
  const b = cleanBoard([
    card("a", { due: "2026-12-01" }), card("b", { due: "2026-12-07", owner: "Sam Okafor" }), card("c", { due: "2026-12-19" }),
    card("d", { due: "2026-12-01", owner: null }), card("e", { due: "2026-12-01", status: "done" }), card("f", { due: "2026-12-02", title: "File the FMLA forms" }),
  ]);
  it("lists late and soon commitments with an owner, by date, and never a flagged card", () => {
    expect((runTool("follow_ups", {}, b, T2) as AgentCard[]).map((c) => c.ref)).toEqual(["a", "b"]);
    expect((runTool("follow_ups", { withinDays: 14 }, b, T2) as AgentCard[]).map((c) => c.ref)).toEqual(["a", "b", "c"]);
    expect(runTool("follow_ups", { withinDays: 99 }, b, T2)).toEqual({ error: "bad arguments" });
  });
  it("the built-in planner drafts one note per commitment for a follow-up goal, each to that card's owner and passing the checks", () => {
    const p = localPlan("Chase what's overdue", b, T2);
    expect(p.steps.some((s) => s.tool === "follow_ups")).toBe(true);
    const c = checkFinish(p.finish, b);
    expect(c.finish.drafts.map((d) => [d.to, d.about])).toEqual([["Dana Lee", ["a"]], ["Sam Okafor", ["b"]]]);
    expect(c.dropped).toBe(0);
  });
});
