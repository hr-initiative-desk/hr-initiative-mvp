/// <reference types="vite/client" />
// R-Tier 1 tests for convex/demo.ts (contract D1 to D4 in its header), written before the implementation.
// Every call goes through convex-test's mock backend with one identity per actor; identity only from ctx.auth.
import { describe, it, expect } from "vitest";
import { convexTest } from "convex-test";
import { makeFunctionReference } from "convex/server";
import { ConvexError } from "convex/values";
import schema from "./schema";
import { proposal, sealedProposal } from "@/lib/data/contract";

const modules = import.meta.glob("./**/*.ts");
const newT = () => convexTest(schema, modules);
type T = ReturnType<typeof newT>;

// Actors on the shared demo desk. ANA joins first and owns it; BEN and CY are plain members; CY is invited to the sealed item.
const ANA = "ana";
const BEN = "ben";
const CY = "cy";
const DEE = "dee"; // signed in, never joined
const EVE = "eve"; // joins only after a reset

const asQuery = (t: T, actor: string | null, name: string, args: Record<string, unknown> = {}) =>
  (actor === null ? t : t.withIdentity({ subject: actor, name: actor })).query(makeFunctionReference<"query">(name), args);
const asMutation = (t: T, actor: string | null, name: string, args: Record<string, unknown> = {}) =>
  (actor === null ? t : t.withIdentity({ subject: actor, name: actor })).mutation(makeFunctionReference<"mutation">(name), args);

/** The ConvexError code a call failed with, or null if it did not reject. Fails the test on any other error. */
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

type Desk = { workspaceId: string; name: string; role: string; generation: number };
const currentDesk = (t: T, actor: string | null) => asQuery(t, actor, "demo:currentDesk") as Promise<Desk | null>;
/** expected is required by D2; when a test leaves it out, pass the current demo desk (the UI always does). */
const resetDesk = async (t: T, actor: string | null, args?: Record<string, unknown>) =>
  asMutation(t, actor, "demo:resetDesk", args ?? { expected: (await demoIds(t))[0] ?? "none" }) as Promise<{ workspaceId: string }>;
const join = (t: T, actor: string) => asMutation(t, actor, "desk:joinDemo", {}) as Promise<{ id: string; name: string; ownerId: string }>;

/** The demo desk with content: two items (one sealed, invited to CY and accepted), a move event, meetings by ANA and BEN, one open proposal. */
async function demoWorld(t: T) {
  const ws = await join(t, ANA);
  await join(t, BEN);
  await join(t, CY);
  const meeting = (await asMutation(t, ANA, "desk:saveMeeting", { workspaceId: ws.id, title: "Open enrollment kickoff", notes: "Priya will send the benefits guide to managers by Friday.", meetingDate: "2026-12-07" })) as { id: string };
  const stored = (await asMutation(t, ANA, "desk:saveProposals", {
    meetingId: meeting.id,
    proposals: [proposal(), sealedProposal(), proposal({ temp_id: "i5", title: "Book the training room", source_quote: "Book the training room." })],
  })) as Array<{ id: string }>;
  const standard = (await asMutation(t, ANA, "desk:acceptProposal", { proposalId: stored[0].id })) as { id: string; title: string };
  const sealed = (await asMutation(t, ANA, "desk:acceptProposal", { proposalId: stored[1].id })) as { id: string; title: string; sealed: boolean };
  expect(sealed.sealed).toBe(true);
  await asMutation(t, ANA, "desk:inviteToItem", { itemId: sealed.id, userId: CY });
  await asMutation(t, CY, "desk:acceptInvite", { itemId: sealed.id });
  await asMutation(t, BEN, "desk:moveItem", { itemId: standard.id, status: "in_progress" });
  await asMutation(t, BEN, "desk:saveMeeting", { workspaceId: ws.id, title: "Ben's sync", notes: "Ben notes." });
  return { wsId: ws.id, name: ws.name, standard, sealed, meetingId: meeting.id };
}

const TABLES = ["users", "workspaces", "members", "meetings", "proposals", "items", "invites", "events"] as const;

/** Every row of every table, by table. */
const allRows = (t: T) => t.run(async (ctx) => {
  const out: Record<string, Array<Record<string, unknown>>> = {};
  for (const name of TABLES) out[name] = (await ctx.db.query(name).collect()) as unknown as Array<Record<string, unknown>>;
  return out;
});
const counts = (rows: Record<string, unknown[]>) => Object.fromEntries(TABLES.map((n) => [n, rows[n].length]));

/** What members of a desk see of it through desk.ts, per actor. */
async function deskView(t: T, wsId: string, itemIds: string[]) {
  const view: Record<string, unknown> = {};
  for (const a of [ANA, BEN, CY]) {
    view[`${a}.items`] = await asQuery(t, a, "desk:listItems", { workspaceId: wsId });
    view[`${a}.meetings`] = await asQuery(t, a, "desk:listMeetings", { workspaceId: wsId });
    view[`${a}.proposals`] = await asQuery(t, a, "desk:listProposals", { workspaceId: wsId });
    view[`${a}.board`] = await asQuery(t, a, "desk:boardShareable", { workspaceId: wsId });
    view[`${a}.members`] = await asQuery(t, a, "desk:listMembers", { workspaceId: wsId });
    for (const id of itemIds) view[`${a}.events.${id}`] = await asQuery(t, a, "desk:listEvents", { itemId: id });
  }
  return view;
}

const membersOf = (t: T, wsId: string) => t.run(async (ctx) => {
  const id = ctx.db.normalizeId("workspaces", wsId)!;
  const rows = await ctx.db.query("members").withIndex("by_ws_user", (q) => q.eq("workspaceId", id)).collect();
  return rows.map((m) => ({ userId: m.userId, role: m.role })).sort((a, b) => a.userId.localeCompare(b.userId));
});
const workspace = (t: T, wsId: string) => t.run(async (ctx) => ctx.db.get(ctx.db.normalizeId("workspaces", wsId)!));
const demoIds = (t: T) => t.run(async (ctx) => (await ctx.db.query("workspaces").withIndex("by_demo", (q) => q.eq("demo", true)).collect()).map((w) => w._id as string));
const roomFor = (wsId: string) => `ws-${wsId.toLowerCase().replace(/[^a-z0-9]/g, "")}`.slice(0, 40);

describe("D1 currentDesk", () => {
  it("signed out is null", async () => {
    const t = newT();
    await demoWorld(t);
    expect(await currentDesk(t, null)).toBeNull();
  });

  it("is null when no demo desk exists yet", async () => {
    const t = newT();
    expect(await currentDesk(t, DEE)).toBeNull();
  });

  it("a signed-in non-member gets null and never the desk id", async () => {
    const t = newT();
    const w = await demoWorld(t);
    const r = await currentDesk(t, DEE);
    expect(r).toBeNull();
    expect(JSON.stringify(r ?? null)).not.toContain(w.wsId);
  });

  it("the first joiner gets the desk with role owner; later joiners get role member", async () => {
    const t = newT();
    const w = await demoWorld(t);
    const a = await currentDesk(t, ANA);
    expect(a).not.toBeNull();
    expect(a!.workspaceId).toBe(w.wsId);
    expect(a!.name).toBe(w.name);
    expect(a!.role).toBe("owner");
    expect(a!.generation).toBe(0);
    const b = await currentDesk(t, BEN);
    expect(b!.workspaceId).toBe(w.wsId);
    expect(b!.role).toBe("member");
  });

  it("after a reset it returns the new desk, roles kept, and generation goes up by one", async () => {
    const t = newT();
    const w = await demoWorld(t);
    const { workspaceId } = await resetDesk(t, ANA);
    const a = await currentDesk(t, ANA);
    const b = await currentDesk(t, BEN);
    expect(a).toEqual({ workspaceId, name: w.name, role: "owner", generation: 1 });
    expect(b!.workspaceId).toBe(workspaceId);
    expect(b!.role).toBe("member");
    expect(await currentDesk(t, DEE)).toBeNull();
  });
});

describe("D2 resetDesk is for owners of the current demo desk only", () => {
  it("signed out, a plain member, and a non-member all get AccessDenied and nothing changes", async () => {
    const t = newT();
    const w = await demoWorld(t);
    // DEE owns a workspace of her own, which must not count.
    await asMutation(t, DEE, "desk:createWorkspace", { name: "Dee's own" });
    const before = await allRows(t);
    for (const actor of [null, BEN, CY, DEE]) {
      expect(await codeOf(resetDesk(t, actor)), `actor ${actor}`).toBe("AccessDenied");
      expect(await codeOf(resetDesk(t, actor, { expected: w.wsId })), `actor ${actor} with expected`).toBe("AccessDenied");
    }
    expect(await allRows(t)).toEqual(before);
    expect(await demoIds(t)).toEqual([w.wsId]);
    expect((await currentDesk(t, ANA))!.workspaceId).toBe(w.wsId);
  });

  it("with no demo desk at all, a signed-in user gets AccessDenied and nothing is created", async () => {
    const t = newT();
    expect(await codeOf(resetDesk(t, DEE))).toBe("AccessDenied");
    expect(counts(await allRows(t))).toEqual(Object.fromEntries(TABLES.map((n) => [n, 0])));
  });

  it("the owner gets a new desk id back and the new desk is the current demo desk", async () => {
    const t = newT();
    const w = await demoWorld(t);
    const r = await resetDesk(t, ANA);
    expect(Object.keys(r)).toEqual(["workspaceId"]);
    expect(typeof r.workspaceId).toBe("string");
    expect(r.workspaceId).not.toBe(w.wsId);
    expect(await demoIds(t)).toEqual([r.workspaceId]);
  });

  it("archives the old desk: demo cleared, archivedAt set, replacedBy is the new desk", async () => {
    const t = newT();
    const w = await demoWorld(t);
    const { workspaceId } = await resetDesk(t, ANA);
    const old = (await workspace(t, w.wsId))!;
    expect(old.demo).not.toBe(true);
    expect(typeof old.archivedAt).toBe("string");
    expect(Number.isNaN(Date.parse(old.archivedAt!))).toBe(false);
    expect(old.replacedBy).toBe(workspaceId);
    expect(old.name).toBe(w.name);
    expect(old.ownerId).toBe(ANA);
  });

  it("the new desk has the same name, ownerId, members and roles, and is not archived", async () => {
    const t = newT();
    const w = await demoWorld(t);
    const oldMembers = await membersOf(t, w.wsId);
    const { workspaceId } = await resetDesk(t, ANA);
    const fresh = (await workspace(t, workspaceId))!;
    expect(fresh.name).toBe(w.name);
    expect(fresh.ownerId).toBe(ANA);
    expect(fresh.demo).toBe(true);
    expect(fresh.archivedAt).toBeUndefined();
    expect(fresh.replacedBy).toBeUndefined();
    expect(await membersOf(t, workspaceId)).toEqual(oldMembers);
    expect(oldMembers).toEqual([{ userId: ANA, role: "owner" }, { userId: BEN, role: "member" }, { userId: CY, role: "member" }]);
  });

  it("the new desk is empty for everyone: no items, meetings, proposals, board, invites or events", async () => {
    const t = newT();
    await demoWorld(t);
    const { workspaceId } = await resetDesk(t, ANA);
    for (const a of [ANA, BEN, CY]) {
      expect(await asQuery(t, a, "desk:listItems", { workspaceId }), a).toEqual([]);
      expect(await asQuery(t, a, "desk:listMeetings", { workspaceId }), a).toEqual([]);
      expect(await asQuery(t, a, "desk:listProposals", { workspaceId }), a).toEqual([]);
      expect(await asQuery(t, a, "desk:boardShareable", { workspaceId }), a).toEqual([]);
    }
    // CY's only invite was on the old desk and already accepted; the reset adds no invite.
    expect(await asQuery(t, CY, "desk:myInvites")).toEqual([]);
    const onNew = await t.run(async (ctx) => {
      const id = ctx.db.normalizeId("workspaces", workspaceId)!;
      const items = await ctx.db.query("items").withIndex("by_ws", (q) => q.eq("workspaceId", id)).collect();
      const meetings = (await ctx.db.query("meetings").collect()).filter((m) => m.workspaceId === id);
      const proposals = (await ctx.db.query("proposals").collect()).filter((p) => p.workspaceId === id);
      return { items: items.length, meetings: meetings.length, proposals: proposals.length };
    });
    expect(onNew).toEqual({ items: 0, meetings: 0, proposals: 0 });
  });

  it("the old desk is unchanged: every desk.ts view of it is identical before and after", async () => {
    const t = newT();
    const w = await demoWorld(t);
    const ids = [w.standard.id, w.sealed.id];
    const before = await deskView(t, w.wsId, ids);
    const beforeItems = { ana: await asQuery(t, ANA, "desk:getItem", { itemId: w.sealed.id }), ben: await asQuery(t, BEN, "desk:getItem", { itemId: w.standard.id }) };
    await resetDesk(t, ANA);
    expect(await deskView(t, w.wsId, ids)).toEqual(before);
    expect({ ana: await asQuery(t, ANA, "desk:getItem", { itemId: w.sealed.id }), ben: await asQuery(t, BEN, "desk:getItem", { itemId: w.standard.id }) }).toEqual(beforeItems);
    // Sanity: the snapshot is not trivially empty.
    expect((before[`${ANA}.items`] as unknown[]).length).toBe(2);
    expect((before[`${BEN}.items`] as unknown[]).length).toBe(1);
    expect((before[`${ANA}.events.${w.standard.id}`] as unknown[]).length).toBe(2);
  });

  it("the old desk's meetings, proposals, items, invites and events rows are byte for byte unchanged", async () => {
    const t = newT();
    await demoWorld(t);
    const before = await allRows(t);
    await resetDesk(t, ANA);
    const after = await allRows(t);
    for (const name of ["users", "meetings", "proposals", "items", "invites", "events"] as const) {
      expect(after[name], name).toEqual(before[name]);
    }
  });

  it("sealed stays sealed on the old desk: NotFound for a colleague, readable by its creator and the accepted invitee", async () => {
    const t = newT();
    const w = await demoWorld(t);
    await resetDesk(t, ANA);
    expect(await codeOf(asQuery(t, BEN, "desk:getItem", { itemId: w.sealed.id }))).toBe("NotFound");
    const benItems = await asQuery(t, BEN, "desk:listItems", { workspaceId: w.wsId });
    expect(JSON.stringify(benItems)).not.toContain(w.sealed.id);
    expect(JSON.stringify(benItems)).not.toContain(w.sealed.title);
    expect(await asQuery(t, BEN, "desk:listEvents", { itemId: w.sealed.id })).toEqual([]);
    expect(JSON.stringify(await asQuery(t, BEN, "desk:boardShareable", { workspaceId: w.wsId }))).not.toContain(w.sealed.id);
    expect(((await asQuery(t, ANA, "desk:getItem", { itemId: w.sealed.id })) as { id: string }).id).toBe(w.sealed.id);
    expect(((await asQuery(t, CY, "desk:getItem", { itemId: w.sealed.id })) as { id: string }).id).toBe(w.sealed.id);
    // A stranger still sees nothing of the old desk.
    expect(await asQuery(t, DEE, "desk:listItems", { workspaceId: w.wsId })).toEqual([]);
  });

  it("deletes no row in any table: every old _id survives and counts only grow", async () => {
    const t = newT();
    await demoWorld(t);
    const before = await allRows(t);
    await resetDesk(t, ANA);
    const after = await allRows(t);
    const c0 = counts(before);
    const c1 = counts(after);
    for (const name of TABLES) {
      expect(c1[name], name).toBeGreaterThanOrEqual(c0[name]);
      const ids = new Set(after[name].map((r) => r._id));
      for (const r of before[name]) expect(ids.has(r._id), `${name} ${String(r._id)}`).toBe(true);
    }
    // Exactly one new workspace and one new member row per old member; nothing else is copied.
    expect(c1).toEqual({ ...c0, workspaces: c0.workspaces + 1, members: c0.members + 3 });
    // The old desk's member rows are untouched.
    const oldMembers = before.members;
    for (const m of oldMembers) expect(after.members).toContainEqual(m);
  });
});

describe("D2 expected: a stale reset is Conflict and changes nothing", () => {
  it("a matching expected succeeds", async () => {
    const t = newT();
    const w = await demoWorld(t);
    const r = await resetDesk(t, ANA, { expected: w.wsId });
    expect(r.workspaceId).not.toBe(w.wsId);
    expect(await demoIds(t)).toEqual([r.workspaceId]);
  });

  it("an expected id that is not the current demo desk is Conflict and nothing changes", async () => {
    const t = newT();
    const w = await demoWorld(t);
    const other = (await asMutation(t, ANA, "desk:createWorkspace", { name: "Elsewhere" })) as { id: string };
    const before = await allRows(t);
    expect(await codeOf(resetDesk(t, ANA, { expected: other.id }))).toBe("Conflict");
    expect(await codeOf(resetDesk(t, ANA, { expected: "not-an-id" }))).toBe("Conflict");
    expect(await allRows(t)).toEqual(before);
    expect(await demoIds(t)).toEqual([w.wsId]);
  });

  it("two owners pressing Reset at once: the second, passing the first's old id, is Conflict and makes no second desk", async () => {
    const t = newT();
    const w = await demoWorld(t);
    // Make BEN a second owner of the current desk.
    await t.run(async (ctx) => {
      const id = ctx.db.normalizeId("workspaces", w.wsId)!;
      const m = (await ctx.db.query("members").withIndex("by_ws_user", (q) => q.eq("workspaceId", id).eq("userId", BEN)).first())!;
      await ctx.db.patch(m._id, { role: "owner" });
    });
    const first = await resetDesk(t, ANA, { expected: w.wsId });
    const before = await allRows(t);
    expect(await codeOf(resetDesk(t, BEN, { expected: w.wsId }))).toBe("Conflict");
    expect(await allRows(t)).toEqual(before);
    expect(await demoIds(t)).toEqual([first.workspaceId]);
    expect((await currentDesk(t, BEN))!.workspaceId).toBe(first.workspaceId);
  });

  it("sequential resets by the same owner: a second reset with the first's old id is Conflict", async () => {
    const t = newT();
    const w = await demoWorld(t);
    const first = await resetDesk(t, ANA, { expected: w.wsId });
    const n = counts(await allRows(t));
    expect(await codeOf(resetDesk(t, ANA, { expected: w.wsId }))).toBe("Conflict");
    expect(counts(await allRows(t))).toEqual(n);
    // With the right expected id a second reset works, archives the first new desk, and generation is 2.
    const second = await resetDesk(t, ANA, { expected: first.workspaceId });
    expect(second.workspaceId).not.toBe(first.workspaceId);
    expect((await workspace(t, first.workspaceId))!.replacedBy).toBe(second.workspaceId);
    expect((await currentDesk(t, ANA))!.generation).toBe(2);
  });
});

describe("D3 joinDemo after a reset", () => {
  it("returns the new desk for an existing member and adds no duplicate membership", async () => {
    const t = newT();
    const w = await demoWorld(t);
    const { workspaceId } = await resetDesk(t, ANA);
    expect((await join(t, BEN)).id).toBe(workspaceId);
    expect((await join(t, ANA)).id).toBe(workspaceId);
    expect(await membersOf(t, workspaceId)).toEqual([{ userId: ANA, role: "owner" }, { userId: BEN, role: "member" }, { userId: CY, role: "member" }]);
    expect(await membersOf(t, w.wsId)).toEqual([{ userId: ANA, role: "owner" }, { userId: BEN, role: "member" }, { userId: CY, role: "member" }]);
  });

  it("adds a brand new user to the new desk as a member, not to the old desk", async () => {
    const t = newT();
    const w = await demoWorld(t);
    const { workspaceId } = await resetDesk(t, ANA);
    expect((await join(t, EVE)).id).toBe(workspaceId);
    expect(await membersOf(t, workspaceId)).toContainEqual({ userId: EVE, role: "member" });
    expect((await membersOf(t, w.wsId)).map((m) => m.userId)).not.toContain(EVE);
    expect(await currentDesk(t, EVE)).toEqual({ workspaceId, name: w.name, role: "member", generation: 1 });
    // EVE never sees the old desk.
    expect(await asQuery(t, EVE, "desk:listItems", { workspaceId: w.wsId })).toEqual([]);
    expect(await asQuery(t, EVE, "desk:listMembers", { workspaceId: w.wsId })).toEqual([]);
    expect(await codeOf(resetDesk(t, EVE))).toBe("AccessDenied");
  });
});

describe("D4 roomAccess and desk.ts keep working for the new desk", () => {
  it("roomAccess points members to the new desk's room", async () => {
    const t = newT();
    const w = await demoWorld(t);
    const oldRoom = ((await asQuery(t, BEN, "desk:roomAccess")) as { room: string }).room;
    expect(oldRoom).toBe(roomFor(w.wsId));
    const { workspaceId } = await resetDesk(t, ANA);
    const r = (await asQuery(t, BEN, "desk:roomAccess")) as { room: string } | null;
    expect(r?.room).toBe(roomFor(workspaceId));
    expect(r?.room).not.toBe(oldRoom);
    expect(await asQuery(t, DEE, "desk:roomAccess")).toBeNull();
    expect(await asQuery(t, null, "desk:roomAccess")).toBeNull();
  });

  it("the full meeting to item flow works on the new desk, and sealed stays sealed there", async () => {
    const t = newT();
    await demoWorld(t);
    const { workspaceId } = await resetDesk(t, ANA);
    const m = (await asMutation(t, BEN, "desk:saveMeeting", { workspaceId, title: "New week", notes: "Notes." })) as { id: string; workspaceId: string };
    expect(m.workspaceId).toBe(workspaceId);
    const [p1, p2] = (await asMutation(t, BEN, "desk:saveProposals", { meetingId: m.id, proposals: [proposal(), sealedProposal()] })) as Array<{ id: string }>;
    const std = (await asMutation(t, BEN, "desk:acceptProposal", { proposalId: p1.id })) as { id: string; workspaceId: string };
    const sea = (await asMutation(t, BEN, "desk:acceptProposal", { proposalId: p2.id })) as { id: string; sealed: boolean };
    expect(std.workspaceId).toBe(workspaceId);
    expect(sea.sealed).toBe(true);
    expect(((await asQuery(t, ANA, "desk:listItems", { workspaceId })) as Array<{ id: string }>).map((i) => i.id)).toEqual([std.id]);
    expect(await codeOf(asQuery(t, ANA, "desk:getItem", { itemId: sea.id }))).toBe("NotFound");
    expect(await asQuery(t, ANA, "desk:listMeetings", { workspaceId })).toEqual([]);
    expect(((await asMutation(t, CY, "desk:moveItem", { itemId: std.id, status: "done" })) as { status: string }).status).toBe("done");
  });
});

describe("review fixes", () => {
  it("M1: a reset without expected is refused and changes nothing", async () => {
    const t = newT();
    const w = await demoWorld(t);
    const before = await allRows(t);
    await expect(asMutation(t, ANA, "demo:resetDesk", {})).rejects.toThrow();
    expect(await allRows(t)).toEqual(before);
    expect(await demoIds(t)).toEqual([w.wsId]);
  });

  it("M3: saving a meeting on an archived desk is Conflict and stores nothing", async () => {
    const t = newT();
    const w = await demoWorld(t);
    await resetDesk(t, ANA);
    const before = await allRows(t);
    expect(await codeOf(asMutation(t, BEN, "desk:saveMeeting", { workspaceId: w.wsId, title: "Late", notes: "Ben will send it by Friday." }))).toBe("Conflict");
    expect(await allRows(t)).toEqual(before);
  });
});
