/// <reference types="vite/client" />
// R-Tier 1 tests for convex/admin.ts (contract A1 to A4 in its header), written before the implementation.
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

// Actors. ANA joins first and owns the demo desk; BEN and CY are plain members. DEE is signed in and never joined.
const ANA = "ana";
const BEN = "ben";
const CY = "cy";
const DEE = "dee";
// Display names come from the Clerk name claim. They sort differently from the subjects (ben before cy, but "Cy Moore" before "Zack Ben"),
// so a sort by userId cannot pass the name order tests.
const NAMES: Record<string, string> = { [ANA]: "Ana Ortiz", [BEN]: "Zack Ben", [CY]: "Cy Moore", [DEE]: "Dee Park" };

const as = (t: T, actor: string | null) => (actor === null ? t : t.withIdentity({ subject: actor, name: NAMES[actor] ?? actor }));
const asQuery = (t: T, actor: string | null, name: string, args: Record<string, unknown> = {}) =>
  as(t, actor).query(makeFunctionReference<"query">(name), args);
const asMutation = (t: T, actor: string | null, name: string, args: Record<string, unknown> = {}) =>
  as(t, actor).mutation(makeFunctionReference<"mutation">(name), args);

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

type Person = { userId: string; name: string; role: "owner" | "member"; you: boolean };
type Desk = { workspaceId: string; name: string; role: string; generation: number };
const setRole = (t: T, actor: string | null, userId: string, role: string) => asMutation(t, actor, "admin:setRole", { userId, role });
const renameDesk = (t: T, actor: string | null, name: string) => asMutation(t, actor, "admin:renameDesk", { name }) as Promise<{ name: string }>;
const deskPeople = (t: T, actor: string | null) => asQuery(t, actor, "admin:deskPeople") as Promise<Person[]>;
const currentDesk = (t: T, actor: string | null) => asQuery(t, actor, "demo:currentDesk") as Promise<Desk | null>;
const join = (t: T, actor: string) => asMutation(t, actor, "desk:joinDemo", {}) as Promise<{ id: string; name: string; ownerId: string }>;
const resetDesk = (t: T, actor: string, expected: string) => asMutation(t, actor, "demo:resetDesk", { expected }) as Promise<{ workspaceId: string }>;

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
  const standard = (await asMutation(t, ANA, "desk:acceptProposal", { proposalId: stored[0].id })) as { id: string };
  const sealed = (await asMutation(t, ANA, "desk:acceptProposal", { proposalId: stored[1].id })) as { id: string };
  await asMutation(t, ANA, "desk:inviteToItem", { itemId: sealed.id, userId: CY });
  await asMutation(t, CY, "desk:acceptInvite", { itemId: sealed.id });
  await asMutation(t, BEN, "desk:moveItem", { itemId: standard.id, status: "in_progress" });
  await asMutation(t, BEN, "desk:saveMeeting", { workspaceId: ws.id, title: "Ben's sync", notes: "Ben notes." });
  return { wsId: ws.id, name: ws.name };
}

const TABLES = ["users", "workspaces", "members", "meetings", "proposals", "items", "invites", "events"] as const;
const CONTENT = ["users", "meetings", "proposals", "items", "invites", "events"] as const;

/** Every row of every table, by table. */
const allRows = (t: T) => t.run(async (ctx) => {
  const out: Record<string, Array<Record<string, unknown>>> = {};
  for (const name of TABLES) out[name] = (await ctx.db.query(name).collect()) as unknown as Array<Record<string, unknown>>;
  return out;
});

const membersOf = (t: T, wsId: string) => t.run(async (ctx) => {
  const id = ctx.db.normalizeId("workspaces", wsId)!;
  const rows = await ctx.db.query("members").withIndex("by_ws_user", (q) => q.eq("workspaceId", id)).collect();
  return rows.map((m) => ({ userId: m.userId, role: m.role })).sort((a, b) => a.userId.localeCompare(b.userId));
});
const memberRowsOf = (t: T, wsId: string) => t.run(async (ctx) => {
  const id = ctx.db.normalizeId("workspaces", wsId)!;
  return ctx.db.query("members").withIndex("by_ws_user", (q) => q.eq("workspaceId", id)).collect();
});
const workspace = (t: T, wsId: string) => t.run(async (ctx) => ctx.db.get(ctx.db.normalizeId("workspaces", wsId)!));
/** Test setup only: write a members row directly (bypasses the functions under test). */
const putMember = (t: T, wsId: string, userId: string, role: "owner" | "member") => t.run(async (ctx) => {
  const id = ctx.db.normalizeId("workspaces", wsId)!;
  const m = await ctx.db.query("members").withIndex("by_ws_user", (q) => q.eq("workspaceId", id).eq("userId", userId)).first();
  if (m) await ctx.db.patch(m._id, { role });
  else await ctx.db.insert("members", { workspaceId: id, userId, role });
});

describe("A1 setRole: who may call it", () => {
  it("the owner promotes a member to owner and demotes them back", async () => {
    const t = newT();
    const w = await demoWorld(t);
    await setRole(t, ANA, BEN, "owner");
    expect(await membersOf(t, w.wsId)).toContainEqual({ userId: BEN, role: "owner" });
    expect((await currentDesk(t, BEN))!.role).toBe("owner");
    await setRole(t, ANA, BEN, "member");
    expect(await membersOf(t, w.wsId)).toEqual([{ userId: ANA, role: "owner" }, { userId: BEN, role: "member" }, { userId: CY, role: "member" }]);
    expect((await currentDesk(t, BEN))!.role).toBe("member");
  });

  it("signed out, a plain member and a non-member (even one who owns another workspace) get AccessDenied and nothing changes", async () => {
    const t = newT();
    await demoWorld(t);
    await asMutation(t, DEE, "desk:createWorkspace", { name: "Dee's own" });
    const before = await allRows(t);
    for (const actor of [null, BEN, CY, DEE]) {
      expect(await codeOf(setRole(t, actor, CY, "owner")), `actor ${actor} promote`).toBe("AccessDenied");
      expect(await codeOf(setRole(t, actor, ANA, "member")), `actor ${actor} demote owner`).toBe("AccessDenied");
      expect(await codeOf(setRole(t, actor, actor ?? BEN, "owner")), `actor ${actor} self promote`).toBe("AccessDenied");
    }
    expect(await allRows(t)).toEqual(before);
  });

  it("with no demo desk at all, a signed-in user gets AccessDenied and nothing is written", async () => {
    const t = newT();
    expect(await codeOf(setRole(t, DEE, DEE, "owner"))).toBe("AccessDenied");
    const rows = await allRows(t);
    for (const name of TABLES) expect(rows[name], name).toEqual([]);
  });

  it("a target who is not a member of the desk is NotFound and nothing changes", async () => {
    const t = newT();
    await demoWorld(t);
    // DEE is signed in and known to the app (owns a workspace) but is not on the demo desk.
    await asMutation(t, DEE, "desk:createWorkspace", { name: "Dee's own" });
    const before = await allRows(t);
    expect(await codeOf(setRole(t, ANA, DEE, "owner"))).toBe("NotFound");
    expect(await codeOf(setRole(t, ANA, "zed", "owner"))).toBe("NotFound");
    expect(await codeOf(setRole(t, ANA, "zed", "member"))).toBe("NotFound");
    expect(await codeOf(setRole(t, ANA, "", "member"))).toBe("NotFound");
    expect(await allRows(t)).toEqual(before);
  });

  it("a userId longer than 200 characters is AccessDenied, even for the owner; 200 is a plain NotFound", async () => {
    const t = newT();
    await demoWorld(t);
    const before = await allRows(t);
    expect(await codeOf(setRole(t, ANA, "x".repeat(201), "owner"))).toBe("AccessDenied");
    expect(await codeOf(setRole(t, ANA, "x".repeat(5000), "member"))).toBe("AccessDenied");
    expect(await codeOf(setRole(t, ANA, "x".repeat(200), "owner"))).toBe("NotFound");
    expect(await allRows(t)).toEqual(before);
  });
});

describe("A1 setRole: the last owner", () => {
  it("the only owner cannot demote themself: Conflict, nothing changes", async () => {
    const t = newT();
    const w = await demoWorld(t);
    const before = await allRows(t);
    expect(await codeOf(setRole(t, ANA, ANA, "member"))).toBe("Conflict");
    expect(await allRows(t)).toEqual(before);
    expect((await currentDesk(t, ANA))!.role).toBe("owner");
    expect(await membersOf(t, w.wsId)).toContainEqual({ userId: ANA, role: "owner" });
  });

  it("with two owners, one may demote the other; then the remaining owner cannot demote themself", async () => {
    const t = newT();
    const w = await demoWorld(t);
    await setRole(t, ANA, BEN, "owner");
    await setRole(t, BEN, ANA, "member");
    expect(await membersOf(t, w.wsId)).toEqual([{ userId: ANA, role: "member" }, { userId: BEN, role: "owner" }, { userId: CY, role: "member" }]);
    // ANA is now a plain member and loses the power.
    expect(await codeOf(setRole(t, ANA, BEN, "member"))).toBe("AccessDenied");
    const before = await allRows(t);
    expect(await codeOf(setRole(t, BEN, BEN, "member"))).toBe("Conflict");
    expect(await allRows(t)).toEqual(before);
  });

  it("with two owners, an owner may demote themself", async () => {
    const t = newT();
    const w = await demoWorld(t);
    await setRole(t, ANA, CY, "owner");
    await setRole(t, ANA, ANA, "member");
    expect(await membersOf(t, w.wsId)).toEqual([{ userId: ANA, role: "member" }, { userId: BEN, role: "member" }, { userId: CY, role: "owner" }]);
    expect((await currentDesk(t, ANA))!.role).toBe("member");
  });
});

describe("A1 setRole: no-op and ownerId", () => {
  it("a change that changes nothing returns null and writes nothing", async () => {
    const t = newT();
    await demoWorld(t);
    const before = await allRows(t);
    expect(await setRole(t, ANA, BEN, "member")).toBeNull();
    expect(await setRole(t, ANA, ANA, "owner")).toBeNull();
    expect(await allRows(t)).toEqual(before);
  });

  it("ws.ownerId is never changed, even when the opener is demoted", async () => {
    const t = newT();
    const w = await demoWorld(t);
    const ws0 = (await workspace(t, w.wsId))!;
    await setRole(t, ANA, BEN, "owner");
    await setRole(t, BEN, ANA, "member");
    const ws1 = (await workspace(t, w.wsId))!;
    expect(ws1.ownerId).toBe(ANA);
    expect(ws1).toEqual(ws0);
  });

  it("changes exactly one members row and only its role", async () => {
    const t = newT();
    await demoWorld(t);
    const before = await allRows(t);
    await setRole(t, ANA, CY, "owner");
    const after = await allRows(t);
    for (const name of TABLES) if (name !== "members") expect(after[name], name).toEqual(before[name]);
    expect(after.members.length).toBe(before.members.length);
    const changed = after.members.filter((m) => !before.members.some((b) => JSON.stringify(b) === JSON.stringify(m)));
    expect(changed.length).toBe(1);
    const old = before.members.find((b) => b._id === changed[0]._id)!;
    expect({ ...old, role: "owner" }).toEqual(changed[0]);
  });
});

describe("A2 renameDesk", () => {
  it("the owner renames the desk; it returns { name } and currentDesk shows it to every member", async () => {
    const t = newT();
    const w = await demoWorld(t);
    const r = await renameDesk(t, ANA, "People Ops desk");
    expect(r).toEqual({ name: "People Ops desk" });
    expect((await currentDesk(t, ANA))!.name).toBe("People Ops desk");
    expect((await currentDesk(t, BEN))!.name).toBe("People Ops desk");
    expect((await workspace(t, w.wsId))!.name).toBe("People Ops desk");
  });

  it("trims and removes control characters and angle brackets", async () => {
    const t = newT();
    await demoWorld(t);
    expect(await renameDesk(t, ANA, "  People <Ops>\u0007 desk\u0000  ")).toEqual({ name: "People Ops desk" });
    expect((await currentDesk(t, BEN))!.name).toBe("People Ops desk");
    expect(await renameDesk(t, ANA, "\tA\u001fB<script>C\n")).toEqual({ name: "ABscriptC" });
  });

  it("empty after cleaning, or over 60 characters after cleaning, is AccessDenied and nothing changes; exactly 60 is fine", async () => {
    const t = newT();
    const w = await demoWorld(t);
    const before = await allRows(t);
    for (const bad of ["", "   ", "<>", " \u0001\u0002<<>> ", "y".repeat(61), "  " + "y".repeat(61) + "  "]) {
      expect(await codeOf(renameDesk(t, ANA, bad)), JSON.stringify(bad)).toBe("AccessDenied");
    }
    expect(await allRows(t)).toEqual(before);
    expect((await currentDesk(t, ANA))!.name).toBe(w.name);
    expect(await renameDesk(t, ANA, "z".repeat(60))).toEqual({ name: "z".repeat(60) });
    // 61 before cleaning, 60 after: the limit applies after cleaning.
    expect(await renameDesk(t, ANA, "<" + "q".repeat(60))).toEqual({ name: "q".repeat(60) });
  });

  it("signed out, a plain member and a non-member get AccessDenied and nothing changes", async () => {
    const t = newT();
    const w = await demoWorld(t);
    await asMutation(t, DEE, "desk:createWorkspace", { name: "Dee's own" });
    const before = await allRows(t);
    for (const actor of [null, BEN, CY, DEE]) {
      expect(await codeOf(renameDesk(t, actor, "Taken over")), `actor ${actor}`).toBe("AccessDenied");
    }
    expect(await allRows(t)).toEqual(before);
    expect((await currentDesk(t, ANA))!.name).toBe(w.name);
  });

  it("a promoted owner may rename", async () => {
    const t = newT();
    await demoWorld(t);
    await setRole(t, ANA, BEN, "owner");
    expect(await renameDesk(t, BEN, "Ben's desk")).toEqual({ name: "Ben's desk" });
    expect((await currentDesk(t, CY))!.name).toBe("Ben's desk");
  });
});

describe("A3 only the current demo desk, and no content tables", () => {
  it("setRole and renameDesk never touch users, meetings, proposals, items, invites or events", async () => {
    const t = newT();
    await demoWorld(t);
    const before = await allRows(t);
    await setRole(t, ANA, BEN, "owner");
    await renameDesk(t, BEN, "Renamed");
    await setRole(t, BEN, ANA, "member");
    expect(await codeOf(setRole(t, BEN, BEN, "member"))).toBe("Conflict");
    const after = await allRows(t);
    for (const name of CONTENT) expect(after[name], name).toEqual(before[name]);
    expect(after.members.length).toBe(before.members.length);
    expect(after.workspaces.length).toBe(before.workspaces.length);
  });

  it("renameDesk changes only the name of the current desk and no members row", async () => {
    const t = newT();
    const w = await demoWorld(t);
    const before = await allRows(t);
    const ws0 = (await workspace(t, w.wsId))!;
    await renameDesk(t, ANA, "Renamed");
    const after = await allRows(t);
    for (const name of TABLES) if (name !== "workspaces") expect(after[name], name).toEqual(before[name]);
    expect(await workspace(t, w.wsId)).toEqual({ ...ws0, name: "Renamed" });
  });

  it("after a reset, setRole and renameDesk act on the new desk only; the archived desk's members rows and name are untouched", async () => {
    const t = newT();
    const w = await demoWorld(t);
    const { workspaceId } = await resetDesk(t, ANA, w.wsId);
    const oldMembers = await memberRowsOf(t, w.wsId);
    const oldWs = (await workspace(t, w.wsId))!;
    const before = await allRows(t);
    await setRole(t, ANA, BEN, "owner");
    expect(await renameDesk(t, ANA, "Fresh desk")).toEqual({ name: "Fresh desk" });
    expect(await membersOf(t, workspaceId)).toEqual([{ userId: ANA, role: "owner" }, { userId: BEN, role: "owner" }, { userId: CY, role: "member" }]);
    expect((await workspace(t, workspaceId))!.name).toBe("Fresh desk");
    expect(await memberRowsOf(t, w.wsId)).toEqual(oldMembers);
    expect(await workspace(t, w.wsId)).toEqual(oldWs);
    expect(oldWs.name).toBe(w.name);
    const after = await allRows(t);
    for (const name of CONTENT) expect(after[name], name).toEqual(before[name]);
  });

  it("an owner of the archived desk only is a plain member now: AccessDenied; a member of the archived desk only is NotFound as a target", async () => {
    const t = newT();
    const w = await demoWorld(t);
    await resetDesk(t, ANA, w.wsId);
    // Test setup: CY becomes owner on the archived desk only, and "fred" a member of the archived desk only.
    await putMember(t, w.wsId, CY, "owner");
    await putMember(t, w.wsId, "fred", "member");
    const before = await allRows(t);
    expect(await codeOf(setRole(t, CY, BEN, "owner"))).toBe("AccessDenied");
    expect(await codeOf(renameDesk(t, CY, "Old power"))).toBe("AccessDenied");
    expect(await codeOf(setRole(t, ANA, "fred", "owner"))).toBe("NotFound");
    expect(await allRows(t)).toEqual(before);
  });
});

describe("A4 deskPeople", () => {
  it("a member gets every member with you true only for themself, owners first then by name", async () => {
    const t = newT();
    await demoWorld(t);
    expect(await deskPeople(t, BEN)).toEqual([
      { userId: ANA, name: "Ana Ortiz", role: "owner", you: false },
      { userId: CY, name: "Cy Moore", role: "member", you: false },
      { userId: BEN, name: "Zack Ben", role: "member", you: true },
    ]);
    const forAna = await deskPeople(t, ANA);
    expect(forAna.filter((p) => p.you).map((p) => p.userId)).toEqual([ANA]);
    // Owners sort by name among themselves too.
    await setRole(t, ANA, BEN, "owner");
    expect((await deskPeople(t, CY)).map((p) => [p.userId, p.role, p.you])).toEqual([
      [ANA, "owner", false],
      [BEN, "owner", false],
      [CY, "member", true],
    ]);
  });

  it("each entry has exactly the keys userId, name, role, you: no email, no counts, no scores", async () => {
    const t = newT();
    await demoWorld(t);
    const people = await deskPeople(t, ANA);
    expect(people.length).toBe(3);
    for (const p of people) {
      expect(Object.keys(p).sort()).toEqual(["name", "role", "userId", "you"]);
      expect(typeof p.you).toBe("boolean");
    }
  });

  it("signed out, a non-member, and anyone when no demo desk exists get []", async () => {
    const t = newT();
    expect(await deskPeople(t, DEE)).toEqual([]);
    expect(await deskPeople(t, null)).toEqual([]);
    await demoWorld(t);
    await asMutation(t, DEE, "desk:createWorkspace", { name: "Dee's own" });
    expect(await deskPeople(t, null)).toEqual([]);
    expect(await deskPeople(t, DEE)).toEqual([]);
  });

  it("after a reset it lists the new desk's members and roles", async () => {
    const t = newT();
    const w = await demoWorld(t);
    await resetDesk(t, ANA, w.wsId);
    await setRole(t, ANA, CY, "owner");
    await putMember(t, w.wsId, "fred", "member"); // archived desk only: must not show
    expect((await deskPeople(t, BEN)).map((p) => [p.userId, p.role])).toEqual([
      [ANA, "owner"],
      [CY, "owner"],
      [BEN, "member"],
    ]);
  });
});

describe("review fixes", () => {
  it("M1: a demoted desk opener loses addMember; a promoted owner gains it", async () => {
    const t = newT();
    await join(t, ANA); await join(t, BEN);
    const ws = (await asQuery(t, ANA, "demo:currentDesk", {})) as { workspaceId: string };
    await asMutation(t, ANA, "admin:setRole", { userId: BEN, role: "owner" });
    await asMutation(t, BEN, "admin:setRole", { userId: ANA, role: "member" });
    expect(await codeOf(asMutation(t, ANA, "desk:addMember", { workspaceId: ws.workspaceId, userId: "zed" }))).toBe("AccessDenied");
    await asMutation(t, BEN, "desk:addMember", { workspaceId: ws.workspaceId, userId: "zed" });
    const people = (await asQuery(t, BEN, "admin:deskPeople", {})) as { userId: string; name: string }[];
    expect(people.find((p) => p.userId === "zed")?.name).toBe("Teammate");
  });

  it("M2: invisible, direction and letterless names are refused; NFC applied", async () => {
    const t = newT();
    await join(t, ANA);
    for (const bad of ["\u200b", "\u202e", "\u00ad", "\u200d\u2066", "!!!", "\u0085"]) {
      expect(await codeOf(asMutation(t, ANA, "admin:renameDesk", { name: bad })), JSON.stringify(bad)).toBe("AccessDenied");
    }
    const r = (await asMutation(t, ANA, "admin:renameDesk", { name: "\u202eCafe\u0301 team\u200b" })) as { name: string };
    expect(r.name).toBe("Caf\u00e9 team");
  });
});
