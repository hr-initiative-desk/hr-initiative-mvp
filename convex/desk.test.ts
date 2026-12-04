/// <reference types="vite/client" />
// R-Tier 1 tests for convex/desk.ts through convex-test's mock backend.
// Part 1 runs the shared R1 to R15 contract (src/lib/data/contract.ts) through createConvexRepo, one identity per actor.
// Part 2 covers the Convex-only rules C1 to C7 from the header of convex/desk.ts.
import { describe, it, expect } from "vitest";
import { convexTest } from "convex-test";
import { makeFunctionReference } from "convex/server";
import { ConvexError } from "convex/values";
import schema from "./schema";
import { createConvexRepo, type Transport } from "@/lib/data/convex";
import { AccessDenied, Conflict, NotFound } from "@/lib/data/types";
import type { Repo } from "@/lib/data/repo";
import { repoContract, world, proposal, OWNER, COLLEAGUE, INVITEE, STRANGER } from "@/lib/data/contract";

const modules = import.meta.glob("./**/*.ts");

const newT = () => convexTest(schema, modules);
type T = ReturnType<typeof newT>;

/** Display name each test identity carries. Kept equal to the subject so "from" may be either. */
const nameOf = (actor: string) => actor;

function transportFor(t: T): Transport {
  return {
    query: (actor, name, args) => t.withIdentity({ subject: actor, name: nameOf(actor) }).query(makeFunctionReference<"query">(name), args),
    mutation: (actor, name, args) => t.withIdentity({ subject: actor, name: nameOf(actor) }).mutation(makeFunctionReference<"mutation">(name), args),
  };
}

function setup(): { t: T; repo: Repo } {
  const t = newT();
  return { t, repo: createConvexRepo(transportFor(t)) };
}

/** Raw call as a signed-in user (or anonymously when actor is null), bypassing the adapter. */
const asQuery = (t: T, actor: string | null, name: string, args: Record<string, unknown> = {}) =>
  (actor === null ? t : t.withIdentity({ subject: actor, name: nameOf(actor) })).query(makeFunctionReference<"query">(name), args);
const asMutation = (t: T, actor: string | null, name: string, args: Record<string, unknown> = {}) =>
  (actor === null ? t : t.withIdentity({ subject: actor, name: nameOf(actor) })).mutation(makeFunctionReference<"mutation">(name), args);

/** The ConvexError code a raw call failed with, or null if it did not reject. Fails the test on any other error. */
async function codeOf(p: Promise<unknown>): Promise<string | null> {
  try {
    await p;
    return null;
  } catch (e) {
    let data: unknown = e instanceof ConvexError ? e.data : (e as { data?: unknown })?.data;
    if (typeof data === "string") { try { data = JSON.parse(data); } catch { /* keep the string */ } }
    const code = (data as { code?: unknown } | undefined)?.code;
    expect(typeof code, `expected ConvexError with data.code, got: ${String(e)}`).toBe("string");
    return code as string;
  }
}

/** A raw query must either return [] or throw ConvexError AccessDenied (C1). */
async function rawDeniedOrEmpty(p: Promise<unknown>) {
  let rows: unknown = null;
  let code: string | null = null;
  try { rows = await p; } catch (e) { code = await codeOf(Promise.reject(e)); }
  if (code !== null) expect(code).toBe("AccessDenied");
  else expect(rows).toEqual([]);
}

async function rejectsWith(p: Promise<unknown>, ...types: Array<new (...a: never[]) => Error>) {
  let err: unknown = null;
  try { await p; } catch (e) { err = e; }
  expect(err, "expected the call to reject").not.toBeNull();
  expect(types.some((ty) => err instanceof ty), `unexpected error: ${String(err)}`).toBe(true);
}

// Part 1: the shared contract. Each make() is a fresh mock backend.
repoContract("convex", () => setup().repo);

describe("C1 unauthenticated calls", () => {
  it("queries return [] or AccessDenied; nothing is readable", async () => {
    const { t, repo } = setup();
    const w = await world(repo);
    await rawDeniedOrEmpty(asQuery(t, null, "desk:listItems", { workspaceId: w.ws.id }));
    await rawDeniedOrEmpty(asQuery(t, null, "desk:listMeetings", { workspaceId: w.ws.id }));
    await rawDeniedOrEmpty(asQuery(t, null, "desk:listProposals", { workspaceId: w.ws.id }));
    await rawDeniedOrEmpty(asQuery(t, null, "desk:boardShareable", { workspaceId: w.ws.id }));
    await rawDeniedOrEmpty(asQuery(t, null, "desk:listMembers", { workspaceId: w.ws.id }));
    await rawDeniedOrEmpty(asQuery(t, null, "desk:myInvites"));
    await rawDeniedOrEmpty(asQuery(t, null, "desk:listEvents", { itemId: w.standard.id }));
    expect(["AccessDenied", "NotFound"]).toContain(await codeOf(asQuery(t, null, "desk:getItem", { itemId: w.standard.id })));
  });

  it("mutations throw AccessDenied and change nothing", async () => {
    const { t, repo } = setup();
    const w = await world(repo);
    const calls: Array<[string, Record<string, unknown>]> = [
      ["desk:joinDemo", { name: "Anon" }],
      ["desk:createWorkspace", { name: "Anon space" }],
      ["desk:addMember", { workspaceId: w.ws.id, userId: "anon" }],
      ["desk:saveMeeting", { workspaceId: w.ws.id, title: "t", notes: "n" }],
      ["desk:saveProposals", { meetingId: w.meetingId, proposals: [proposal()] }],
      ["desk:moveItem", { itemId: w.standard.id, status: "done" }],
      ["desk:setSealed", { itemId: w.sealed.id, sealed: false }],
      ["desk:inviteToItem", { itemId: w.sealed.id, userId: "anon" }],
      ["desk:acceptInvite", { itemId: w.sealed.id }],
    ];
    for (const [name, args] of calls) {
      expect(await codeOf(asMutation(t, null, name, args)), name).toBe("AccessDenied");
    }
    expect((await repo.getItem(OWNER, w.standard.id)).status).toBe(w.standard.status);
    expect((await repo.getItem(OWNER, w.sealed.id)).sealed).toBe(true);
    const rows = await t.run(async (ctx) => ({
      workspaces: (await ctx.db.query("workspaces").collect()).length,
      meetings: (await ctx.db.query("meetings").collect()).length,
      members: (await ctx.db.query("members").collect()).length,
    }));
    expect(rows).toEqual({ workspaces: 1, meetings: 1, members: 3 });
  });
});

describe("C2 malformed and foreign ids are NotFound", () => {
  it("raw functions throw ConvexError NotFound for malformed ids", async () => {
    const { t, repo } = setup();
    await world(repo);
    for (const bad of ["not-an-id", "", "items|123"]) {
      expect(await codeOf(asQuery(t, OWNER, "desk:getItem", { itemId: bad })), `getItem ${bad}`).toBe("NotFound");
      expect(await codeOf(asMutation(t, OWNER, "desk:moveItem", { itemId: bad, status: "done" })), `moveItem ${bad}`).toBe("NotFound");
      expect(await codeOf(asMutation(t, OWNER, "desk:acceptProposal", { proposalId: bad })), `acceptProposal ${bad}`).toBe("NotFound");
      expect(await codeOf(asMutation(t, OWNER, "desk:undoEvent", { eventId: bad })), `undoEvent ${bad}`).toBe("NotFound");
    }
  });

  it("raw functions throw ConvexError NotFound for ids from another table", async () => {
    const { t, repo } = setup();
    const w = await world(repo);
    const [ev] = await repo.listEvents(OWNER, w.standard.id);
    // A workspace id where an item id is expected, an item id where a proposal id is expected, and so on.
    expect(await codeOf(asQuery(t, OWNER, "desk:getItem", { itemId: w.ws.id }))).toBe("NotFound");
    expect(await codeOf(asMutation(t, OWNER, "desk:moveItem", { itemId: w.meetingId, status: "done" }))).toBe("NotFound");
    expect(await codeOf(asMutation(t, OWNER, "desk:setSealed", { itemId: ev.id, sealed: true }))).toBe("NotFound");
    expect(await codeOf(asMutation(t, OWNER, "desk:acceptProposal", { proposalId: w.standard.id }))).toBe("NotFound");
    expect(await codeOf(asMutation(t, OWNER, "desk:rejectProposal", { proposalId: w.meetingId }))).toBe("NotFound");
    expect(await codeOf(asMutation(t, OWNER, "desk:saveProposals", { meetingId: w.ws.id, proposals: [proposal()] }))).toBe("NotFound");
    expect(await codeOf(asMutation(t, OWNER, "desk:undoEvent", { eventId: w.standard.id }))).toBe("NotFound");
    expect(await codeOf(asMutation(t, OWNER, "desk:inviteToItem", { itemId: w.ws.id, userId: INVITEE }))).toBe("NotFound");
  });

  it("the adapter maps those codes to the NotFound class", async () => {
    const { repo } = setup();
    const w = await world(repo);
    await rejectsWith(repo.getItem(OWNER, "not-an-id"), NotFound);
    await rejectsWith(repo.getItem(OWNER, w.ws.id), NotFound);
    await rejectsWith(repo.acceptProposal(OWNER, w.standard.id), NotFound);
    await rejectsWith(repo.moveItem(OWNER, w.meetingId, "done"), NotFound);
    await rejectsWith(repo.saveMeeting(STRANGER, w.ws.id, { title: "x", notes: "y" }), AccessDenied);
  });
});

describe("C3 the server re-runs validation and the sensitivity net on saveProposals", () => {
  it("a forged standard proposal mentioning medical leave in the title is stored and accepted as sealed", async () => {
    const { repo } = setup();
    const ws = await repo.createWorkspace(OWNER, "W");
    await repo.addMember(OWNER, ws.id, COLLEAGUE);
    const m = await repo.saveMeeting(OWNER, ws.id, { title: "t", notes: "n" });
    const forged = proposal({ temp_id: "f1", title: "Plan cover for Sam's medical leave", sensitivity: { level: "standard", categories: [], reason: "Looks routine." }, flags: [] });
    const [stored] = await repo.saveProposals(OWNER, m.id, [forged]);
    expect(stored.data.sensitivity.level).toBe("sealed");
    expect(stored.data.flags).toContain("sealed_by_net");
    const item = await repo.acceptProposal(OWNER, stored.id);
    expect(item.sealed).toBe(true);
    expect((await repo.listItems(COLLEAGUE, ws.id)).map((i) => i.id)).not.toContain(item.id);
    expect((await repo.boardShareable(OWNER, ws.id)).map((i) => i.id)).not.toContain(item.id);
  });

  it("a forged standard proposal whose quote mentions terminations is sealed", async () => {
    const { repo } = setup();
    const ws = await repo.createWorkspace(OWNER, "W");
    const m = await repo.saveMeeting(OWNER, ws.id, { title: "t", notes: "n" });
    const forged = proposal({ temp_id: "f2", title: "Prepare the Q1 plan", source_quote: "We need to prepare the Q1 plan before the terminations next month.", sensitivity: { level: "standard", categories: [], reason: "Planning." }, flags: [] });
    const [stored] = await repo.saveProposals(OWNER, m.id, [forged]);
    expect(stored.data.sensitivity.level).toBe("sealed");
    expect(stored.data.flags).toContain("sealed_by_net");
    expect((await repo.acceptProposal(OWNER, stored.id)).sealed).toBe(true);
  });

  it("the net never lowers a sealed proposal", async () => {
    const { repo } = setup();
    const ws = await repo.createWorkspace(OWNER, "W");
    const m = await repo.saveMeeting(OWNER, ws.id, { title: "t", notes: "n" });
    const p = proposal({ temp_id: "f3", sensitivity: { level: "sealed", categories: ["individual_employee"], reason: "Creator chose sealed." } });
    const [stored] = await repo.saveProposals(OWNER, m.id, [p]);
    expect(stored.data.sensitivity.level).toBe("sealed");
    expect((await repo.acceptProposal(OWNER, stored.id)).sealed).toBe(true);
  });

  it("a proposal that fails the schema is rejected and nothing is stored", async () => {
    const { t, repo } = setup();
    const ws = await repo.createWorkspace(OWNER, "W");
    const m = await repo.saveMeeting(OWNER, ws.id, { title: "t", notes: "n" });
    const bad = { ...proposal(), title: 42, sensitivity: { level: "public" } };
    let threw = false;
    try { await asMutation(t, OWNER, "desk:saveProposals", { meetingId: m.id, proposals: [bad] }); } catch { threw = true; }
    expect(threw).toBe(true);
    expect(await repo.listProposals(OWNER, ws.id)).toEqual([]);
  });
});

describe("C4 acceptProposal re-scans an edited title", () => {
  it("an edit that says PIP seals the new item", async () => {
    const { repo } = setup();
    const ws = await repo.createWorkspace(OWNER, "W");
    await repo.addMember(OWNER, ws.id, COLLEAGUE);
    const m = await repo.saveMeeting(OWNER, ws.id, { title: "t", notes: "n" });
    const [p] = await repo.saveProposals(OWNER, m.id, [proposal()]);
    const item = await repo.acceptProposal(OWNER, p.id, { title: "Draft the PIP for Jordan" });
    expect(item.title).toBe("Draft the PIP for Jordan");
    expect(item.sealed).toBe(true);
    expect((await repo.listItems(COLLEAGUE, ws.id)).map((i) => i.id)).not.toContain(item.id);
    await rejectsWith(repo.getItem(COLLEAGUE, item.id), NotFound);
    expect((await repo.boardShareable(OWNER, ws.id)).map((i) => i.id)).not.toContain(item.id);
  });

  it("a harmless edit leaves a standard item standard", async () => {
    const { repo } = setup();
    const ws = await repo.createWorkspace(OWNER, "W");
    const m = await repo.saveMeeting(OWNER, ws.id, { title: "t", notes: "n" });
    const [p] = await repo.saveProposals(OWNER, m.id, [proposal()]);
    expect((await repo.acceptProposal(OWNER, p.id, { title: "Send the guide" })).sealed).toBe(false);
  });
});

describe("C5 myInvites", () => {
  it("shows only the caller's own pending invites as exactly { itemId, from }", async () => {
    const { t, repo } = setup();
    const w = await world(repo);
    const mine = (await asQuery(t, INVITEE, "desk:myInvites")) as Array<Record<string, unknown>>;
    expect(mine).toHaveLength(1);
    expect(Object.keys(mine[0]).sort()).toEqual(["from", "itemId"]);
    expect(mine[0].itemId).toBe(w.sealed.id);
    expect(mine[0].from).toBe(OWNER);
    expect(JSON.stringify(mine)).not.toContain(w.sealed.title);
    expect(JSON.stringify(mine)).not.toContain("medical");

    expect(await asQuery(t, COLLEAGUE, "desk:myInvites")).toEqual([]);
    expect(await asQuery(t, OWNER, "desk:myInvites")).toEqual([]);
    expect(await asQuery(t, STRANGER, "desk:myInvites")).toEqual([]);
  });

  it("an accepted invite is no longer pending", async () => {
    const { t, repo } = setup();
    const w = await world(repo);
    await repo.acceptInvite(INVITEE, w.sealed.id);
    expect(await asQuery(t, INVITEE, "desk:myInvites")).toEqual([]);
  });
});

describe("C6 joinDemo", () => {
  const demoState = (t: T) => t.run(async (ctx) => {
    const demos = await ctx.db.query("workspaces").withIndex("by_demo", (q) => q.eq("demo", true)).collect();
    const members = demos.length ? await ctx.db.query("members").withIndex("by_ws_user", (q) => q.eq("workspaceId", demos[0]._id)).collect() : [];
    const users = await ctx.db.query("users").collect();
    return {
      demos: demos.map((d) => ({ id: d._id as string, ownerId: d.ownerId })),
      members: members.map((m) => ({ userId: m.userId, role: m.role })).sort((a, b) => a.userId.localeCompare(b.userId)),
      users: users.map((u) => ({ subject: u.subject, name: u.name })).sort((a, b) => a.subject.localeCompare(b.subject)),
    };
  });

  it("is idempotent; the first caller owns the demo workspace and later callers join as members", async () => {
    const t = newT();
    await t.withIdentity({ subject: "ana", name: "Ana Lima" }).mutation(makeFunctionReference<"mutation">("desk:joinDemo"), { name: "Ana Lima" });
    await t.withIdentity({ subject: "ana", name: "Ana Lima" }).mutation(makeFunctionReference<"mutation">("desk:joinDemo"), { name: "Ana Lima" });
    let s = await demoState(t);
    expect(s.demos).toHaveLength(1);
    expect(s.demos[0].ownerId).toBe("ana");
    expect(s.members).toEqual([{ userId: "ana", role: "owner" }]);

    await t.withIdentity({ subject: "ben", name: "Ben Okafor" }).mutation(makeFunctionReference<"mutation">("desk:joinDemo"), { name: "Ben Okafor" });
    await t.withIdentity({ subject: "ben", name: "Ben Okafor" }).mutation(makeFunctionReference<"mutation">("desk:joinDemo"), { name: "Ben Okafor" });
    s = await demoState(t);
    expect(s.demos).toHaveLength(1);
    expect(s.demos[0].ownerId).toBe("ana");
    expect(s.members).toEqual([{ userId: "ana", role: "owner" }, { userId: "ben", role: "member" }]);
    expect(s.users).toEqual([{ subject: "ana", name: "Ana Lima" }, { subject: "ben", name: "Ben Okafor" }]);
  });
});

describe("C7 listMembers", () => {
  it("returns { userId, name } for members and [] for non-members", async () => {
    const t = newT();
    const join = (subject: string, name: string) => t.withIdentity({ subject, name }).mutation(makeFunctionReference<"mutation">("desk:joinDemo"), { name });
    await join("ana", "Ana Lima");
    await join("ben", "Ben Okafor");
    const wsId = await t.run(async (ctx) => (await ctx.db.query("workspaces").withIndex("by_demo", (q) => q.eq("demo", true)).first())!._id as string);

    const seen = (await t.withIdentity({ subject: "ben", name: "Ben Okafor" }).query(makeFunctionReference<"query">("desk:listMembers"), { workspaceId: wsId })) as Array<Record<string, unknown>>;
    const rows = seen.map((r) => ({ userId: r.userId, name: r.name })).sort((a, b) => String(a.userId).localeCompare(String(b.userId)));
    expect(rows).toEqual([{ userId: "ana", name: "Ana Lima" }, { userId: "ben", name: "Ben Okafor" }]);

    expect(await t.withIdentity({ subject: "cy", name: "Cy" }).query(makeFunctionReference<"query">("desk:listMembers"), { workspaceId: wsId })).toEqual([]);
    // A malformed id: C7 says [] and C2 says NotFound, so either is accepted here.
    try {
      expect(await t.withIdentity({ subject: "cy", name: "Cy" }).query(makeFunctionReference<"query">("desk:listMembers"), { workspaceId: "not-an-id" })).toEqual([]);
    } catch (e) {
      expect(["NotFound", "AccessDenied"]).toContain(await codeOf(Promise.reject(e)));
    }
  });
});

describe("sealed lane: a non-invited colleague never sees a sealed item", () => {
  it("through the adapter or raw functions, even after the creator invites someone else", async () => {
    const { t, repo } = setup();
    const w = await world(repo);
    await repo.addMember(OWNER, w.ws.id, "second");
    await repo.inviteToItem(OWNER, w.sealed.id, "second");
    await repo.acceptInvite(INVITEE, w.sealed.id);
    await repo.acceptInvite("second", w.sealed.id);
    await repo.moveItem(INVITEE, w.sealed.id, "in_progress");

    // Adapter view.
    expect((await repo.listItems(COLLEAGUE, w.ws.id)).map((i) => i.id)).not.toContain(w.sealed.id);
    await rejectsWith(repo.getItem(COLLEAGUE, w.sealed.id), NotFound);
    let events: unknown[] = [];
    try { events = await repo.listEvents(COLLEAGUE, w.sealed.id); } catch { events = []; }
    expect(events).toEqual([]);
    expect((await repo.boardShareable(COLLEAGUE, w.ws.id)).map((i) => i.id)).not.toContain(w.sealed.id);

    // Raw view: nothing about the sealed item in any response.
    const leak = (x: unknown) => JSON.stringify(x ?? null);
    const items = await asQuery(t, COLLEAGUE, "desk:listItems", { workspaceId: w.ws.id });
    expect(leak(items)).not.toContain(w.sealed.id);
    expect(leak(items)).not.toContain(w.sealed.title);
    expect(await codeOf(asQuery(t, COLLEAGUE, "desk:getItem", { itemId: w.sealed.id }))).toBe("NotFound");
    let rawEvents: unknown = [];
    try { rawEvents = await asQuery(t, COLLEAGUE, "desk:listEvents", { itemId: w.sealed.id }); } catch (e) { expect(await codeOf(Promise.reject(e))).toBe("NotFound"); rawEvents = []; }
    expect(rawEvents).toEqual([]);
    const board = await asQuery(t, COLLEAGUE, "desk:boardShareable", { workspaceId: w.ws.id });
    expect(leak(board)).not.toContain(w.sealed.id);
    expect(await asQuery(t, COLLEAGUE, "desk:myInvites")).toEqual([]);

    // The invited users do see it, so the item is not simply missing.
    expect((await repo.getItem("second", w.sealed.id)).id).toBe(w.sealed.id);
    expect((await repo.getItem(INVITEE, w.sealed.id)).status).toBe("in_progress");
  });
});

// Fresh-context review findings (Dec 4). Written before the fixes and watched to fail.
describe("review 1: display names come from the verified identity", () => {
  it("joinDemo ignores a forged name argument", async () => {
    const t = newT();
    await t.withIdentity({ subject: "dana", name: "Dana Ruiz" }).mutation(makeFunctionReference<"mutation">("desk:joinDemo"), { name: "Dana Ruiz" });
    await t.withIdentity({ subject: "mal", name: "Mal Fox" }).mutation(makeFunctionReference<"mutation">("desk:joinDemo"), { name: "Dana Ruiz" });
    const wsId = await t.run(async (ctx) => (await ctx.db.query("workspaces").withIndex("by_demo", (q) => q.eq("demo", true)).first())!._id as string);
    const rows = (await t.withIdentity({ subject: "dana", name: "Dana Ruiz" }).query(makeFunctionReference<"query">("desk:listMembers"), { workspaceId: wsId })) as Array<{ userId: string; name: string }>;
    expect(rows.find((r) => r.userId === "mal")?.name).toBe("Mal Fox");
  });
});

describe("review 2: free-text inputs are bounded and scanned", () => {
  it("rejects a huge ownerName on accept and stores nothing", async () => {
    const { t, repo } = setup();
    const ws = await repo.createWorkspace(OWNER, "W");
    const m = await repo.saveMeeting(OWNER, ws.id, { title: "t", notes: "n" });
    const [p] = await repo.saveProposals(OWNER, m.id, [proposal()]);
    let threw = false;
    try { await repo.acceptProposal(OWNER, p.id, { ownerName: "x".repeat(10_000) }); } catch { threw = true; }
    expect(threw).toBe(true);
    expect(await t.run(async (ctx) => (await ctx.db.query("items").collect()).length)).toBe(0);
  });
  it("rejects a due date that is not ISO", async () => {
    const { repo } = setup();
    const ws = await repo.createWorkspace(OWNER, "W");
    const m = await repo.saveMeeting(OWNER, ws.id, { title: "t", notes: "n" });
    const [p] = await repo.saveProposals(OWNER, m.id, [proposal()]);
    await rejectsWith(repo.acceptProposal(OWNER, p.id, { dueDate: "whenever" }), AccessDenied, NotFound, Error);
  });
  it("an ownerName that mentions leave seals the item", async () => {
    const { repo } = setup();
    const ws = await repo.createWorkspace(OWNER, "W");
    const m = await repo.saveMeeting(OWNER, ws.id, { title: "t", notes: "n" });
    const [p] = await repo.saveProposals(OWNER, m.id, [proposal()]);
    expect((await repo.acceptProposal(OWNER, p.id, { ownerName: "Jane, on medical leave" })).sealed).toBe(true);
  });
  it("caps meeting notes", async () => {
    const { repo } = setup();
    const ws = await repo.createWorkspace(OWNER, "W");
    let threw = false;
    try { await repo.saveMeeting(OWNER, ws.id, { title: "t", notes: "n".repeat(30_001) }); } catch { threw = true; }
    expect(threw).toBe(true);
  });
});

describe("review 3: roomAccess", () => {
  it("returns the demo workspace room only to its members", async () => {
    const t = newT();
    await t.withIdentity({ subject: "ana", name: "Ana" }).mutation(makeFunctionReference<"mutation">("desk:joinDemo"), {});
    const r = (await t.withIdentity({ subject: "ana", name: "Ana" }).query(makeFunctionReference<"query">("desk:roomAccess"), {})) as { room: string } | null;
    expect(r?.room).toMatch(/^ws-[a-z0-9]+$/);
    expect(await t.withIdentity({ subject: "cy", name: "Cy" }).query(makeFunctionReference<"query">("desk:roomAccess"), {})).toBeNull();
    expect(await t.query(makeFunctionReference<"query">("desk:roomAccess"), {})).toBeNull();
  });
});

describe("safe mutations: Conflict on the Convex wire (R11 to R15)", () => {
  const eventCount = (t: T) => t.run(async (ctx) => (await ctx.db.query("events").collect()).length);

  it("saveMeeting accepts clientKey: the same key returns the same id and stores one row", async () => {
    const { t, repo } = setup();
    const ws = await repo.createWorkspace(OWNER, "W");
    const a = (await asMutation(t, OWNER, "desk:saveMeeting", { workspaceId: ws.id, title: "t", notes: "n", clientKey: "k-1" })) as { id: string };
    const b = (await asMutation(t, OWNER, "desk:saveMeeting", { workspaceId: ws.id, title: "t", notes: "n", clientKey: "k-1" })) as { id: string };
    expect(b.id).toBe(a.id);
    expect(await t.run(async (ctx) => (await ctx.db.query("meetings").collect()).length)).toBe(1);
  });

  it("a clientKey over 100 characters is ConvexError AccessDenied and stores nothing", async () => {
    const { t, repo } = setup();
    const ws = await repo.createWorkspace(OWNER, "W");
    expect(await codeOf(asMutation(t, OWNER, "desk:saveMeeting", { workspaceId: ws.id, title: "t", notes: "n", clientKey: "k".repeat(101) }))).toBe("AccessDenied");
    expect(await t.run(async (ctx) => (await ctx.db.query("meetings").collect()).length)).toBe(0);
  });

  it("moveItem with a stale expected status is ConvexError Conflict and writes nothing", async () => {
    const { t, repo } = setup();
    const w = await world(repo);
    await repo.moveItem(COLLEAGUE, w.standard.id, "in_progress");
    const n = await eventCount(t);
    expect(await codeOf(asMutation(t, OWNER, "desk:moveItem", { itemId: w.standard.id, status: "done", expected: "open" }))).toBe("Conflict");
    expect(await eventCount(t)).toBe(n);
    expect((await repo.getItem(OWNER, w.standard.id)).status).toBe("in_progress");
    expect(await codeOf(asMutation(t, OWNER, "desk:moveItem", { itemId: w.standard.id, status: "done", expected: "in_progress" }))).toBeNull();
    expect((await repo.getItem(OWNER, w.standard.id)).status).toBe("done");
  });

  it("accept after reject and reject after accept are ConvexError Conflict", async () => {
    const { t, repo } = setup();
    const ws = await repo.createWorkspace(OWNER, "W");
    const m = await repo.saveMeeting(OWNER, ws.id, { title: "t", notes: "n" });
    const [p1, p2] = await repo.saveProposals(OWNER, m.id, [proposal(), proposal({ temp_id: "i3", title: "Book the training room" })]);
    await repo.rejectProposal(OWNER, p1.id);
    expect(await codeOf(asMutation(t, OWNER, "desk:acceptProposal", { proposalId: p1.id }))).toBe("Conflict");
    await repo.acceptProposal(OWNER, p2.id);
    expect(await codeOf(asMutation(t, OWNER, "desk:rejectProposal", { proposalId: p2.id }))).toBe("Conflict");
    expect(await t.run(async (ctx) => (await ctx.db.query("items").collect()).length)).toBe(1);
  });

  it("undoing an event twice is ConvexError Conflict and writes no second undo", async () => {
    const { t, repo } = setup();
    const w = await world(repo);
    await repo.moveItem(OWNER, w.standard.id, "done");
    const ev = await repo.listEvents(OWNER, w.standard.id);
    const move = ev[ev.length - 1];
    expect(await codeOf(asMutation(t, OWNER, "desk:undoEvent", { eventId: move.id }))).toBeNull();
    const n = await eventCount(t);
    expect(await codeOf(asMutation(t, OWNER, "desk:undoEvent", { eventId: move.id }))).toBe("Conflict");
    expect(await eventCount(t)).toBe(n);
  });

  it("the adapter passes clientKey and expected through and maps Conflict to the Conflict class", async () => {
    const { t, repo } = setup();
    const w = await world(repo);

    const a = await repo.saveMeeting(OWNER, w.ws.id, { title: "Retry me", notes: "n", clientKey: "adapter-key" });
    const b = await repo.saveMeeting(OWNER, w.ws.id, { title: "Retry me", notes: "n", clientKey: "adapter-key" });
    expect(b.id).toBe(a.id);
    expect(await t.run(async (ctx) => (await ctx.db.query("meetings").collect()).length)).toBe(2);

    await repo.moveItem(COLLEAGUE, w.standard.id, "in_progress");
    await rejectsWith(repo.moveItem(OWNER, w.standard.id, "done", { expected: "open" }), Conflict);
    expect((await repo.moveItem(OWNER, w.standard.id, "done", { expected: "in_progress" })).status).toBe("done");

    const ev = await repo.listEvents(OWNER, w.standard.id);
    const move = ev[ev.length - 1];
    await repo.undoEvent(OWNER, move.id);
    await rejectsWith(repo.undoEvent(OWNER, move.id), Conflict);

    const m = await repo.saveMeeting(OWNER, w.ws.id, { title: "t", notes: "n" });
    const [p] = await repo.saveProposals(OWNER, m.id, [proposal({ temp_id: "i4", title: "Order badges" })]);
    await repo.rejectProposal(OWNER, p.id);
    await rejectsWith(repo.acceptProposal(OWNER, p.id), Conflict);
  });

  it("Conflict is its own class, not AccessDenied or NotFound", async () => {
    const { repo } = setup();
    const w = await world(repo);
    await repo.moveItem(COLLEAGUE, w.standard.id, "in_progress");
    let err: unknown = null;
    try { await repo.moveItem(OWNER, w.standard.id, "done", { expected: "open" }); } catch (e) { err = e; }
    expect(err).toBeInstanceOf(Conflict);
    expect(err).not.toBeInstanceOf(AccessDenied);
    expect(err).not.toBeInstanceOf(NotFound);
  });
});
