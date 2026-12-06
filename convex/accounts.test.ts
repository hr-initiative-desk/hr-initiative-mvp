/// <reference types="vite/client" />
// R-Tier 1 tests for convex/accounts.ts (contract AC1 to AC9 in its header), written before the implementation.
// Every call goes through convex-test's mock backend with one identity per actor; identity only from ctx.auth.
import { describe, it, expect } from "vitest";
import { convexTest } from "convex-test";
import { makeFunctionReference } from "convex/server";
import { ConvexError } from "convex/values";
import schema from "./schema";
import * as accountsModule from "./accounts";
import { proposal } from "@/lib/data/contract";

const modules = import.meta.glob("./**/*.ts");
const newT = () => convexTest(schema, modules);
type T = ReturnType<typeof newT>;

// The limits are exported by convex/accounts.ts. Until it exists they read as undefined, so fall back to the planned values.
const exported = accountsModule as unknown as { MAX_OWNED_ACCOUNTS?: number; MAX_DESKS_PER_ACCOUNT?: number };
const MAX_OWNED = exported.MAX_OWNED_ACCOUNTS ?? 5;
const MAX_DESKS = exported.MAX_DESKS_PER_ACCOUNT ?? 50;

// Actors. ANA owns account A. BEN is a plain account member. CY owns another account. DEE is signed in and in no account.
const ANA = "ana";
const BEN = "ben";
const CY = "cy";
const DEE = "dee";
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

/** True when the call rejected with any error (validator errors included). */
async function rejects(p: Promise<unknown>): Promise<boolean> {
  try { await p; return false; } catch { return true; }
}

type Created = { accountId: string; name: string; region: string; role: string; desk: { id: string; name: string; ownerId: string } };
type Account = { id: string; name: string; region: string; role: string };
type AccountDesk = { id: string; name: string; role: string };
type Desk = { id: string; name: string; ownerId: string };

const createAccount = (t: T, actor: string | null, args: Record<string, unknown>) => asMutation(t, actor, "accounts:createAccount", args) as Promise<Created>;
const myAccounts = (t: T, actor: string | null) => asQuery(t, actor, "accounts:myAccounts") as Promise<Account[]>;
const accountDesks = (t: T, actor: string | null, accountId: string) => asQuery(t, actor, "accounts:accountDesks", { accountId }) as Promise<AccountDesk[]>;
const createDesk = (t: T, actor: string | null, accountId: string, name: string) => asMutation(t, actor, "accounts:createDesk", { accountId, name }) as Promise<Desk>;

// Rows in the tables convex/accounts.ts adds. The schema does not have them yet, so the table names are cast here.
type Row = Record<string, unknown>;
const rowsOf = (t: T, table: string) => t.run(async (ctx) => (await ctx.db.query(table as "users").collect()) as unknown as Row[]);
const addAccountMember = (t: T, accountId: string, userId: string, role: "owner" | "admin" | "member") =>
  t.run(async (ctx) => { await ctx.db.insert("accountMembers" as "users", { accountId, userId, role } as never); });
const addDeskMemberRow = (t: T, workspaceId: string, userId: string) =>
  t.run(async (ctx) => { await ctx.db.insert("members", { workspaceId: workspaceId as never, userId, role: "member" }); });
const membersOf = (t: T, workspaceId: string) =>
  t.run(async (ctx) => (await ctx.db.query("members").collect()).filter((m) => m.workspaceId === workspaceId).map((m) => ({ userId: m.userId, role: m.role })));

/** Account A owned by ANA, with BEN as a plain account member. */
async function accountA(t: T) {
  const a = await createAccount(t, ANA, { name: "Acme", deskName: "People team" });
  await addAccountMember(t, a.accountId, BEN, "member");
  return a;
}

/** Account A with one meeting, one accepted item and one open proposal on its first desk. */
async function accountWithContent(t: T) {
  const a = await accountA(t);
  const meeting = (await asMutation(t, ANA, "desk:saveMeeting", { workspaceId: a.desk.id, title: "Kickoff", notes: "Priya will send the benefits guide to managers by Friday." })) as { id: string };
  const stored = (await asMutation(t, ANA, "desk:saveProposals", {
    meetingId: meeting.id,
    proposals: [proposal(), proposal({ temp_id: "i2", title: "Book the training room", source_quote: "Book the training room." })],
  })) as Array<{ id: string }>;
  const item = (await asMutation(t, ANA, "desk:acceptProposal", { proposalId: stored[0].id })) as { id: string };
  return { a, meetingId: meeting.id, itemId: item.id };
}

describe("AC1 createAccount", () => {
  it("signed out is AccessDenied and writes nothing", async () => {
    const t = newT();
    expect(await codeOf(createAccount(t, null, { name: "Acme", deskName: "People team" }))).toBe("AccessDenied");
    const ws = await t.run(async (ctx) => (await ctx.db.query("workspaces").collect()).length);
    expect(ws).toBe(0);
  });

  it("returns the account and its first desk, region us by default, caller owner of both", async () => {
    const t = newT();
    const a = await createAccount(t, ANA, { name: "Acme", deskName: "People team" });
    expect(typeof a.accountId).toBe("string");
    expect(a).toEqual({ accountId: a.accountId, name: "Acme", region: "us", role: "owner", desk: { id: a.desk.id, name: "People team", ownerId: ANA } });
    expect(await myAccounts(t, ANA)).toEqual([{ id: a.accountId, name: "Acme", region: "us", role: "owner" }]);
    expect(await asQuery(t, ANA, "desk:myRole", { workspaceId: a.desk.id })).toBe("owner");
    expect(await membersOf(t, a.desk.id)).toEqual([{ userId: ANA, role: "owner" }]);
    const ws = await t.run(async (ctx) => (await ctx.db.query("workspaces").collect()).find((w) => w._id === a.desk.id) as unknown as Row);
    expect(ws.accountId).toBe(a.accountId);
  });

  it("accepts region eu and rejects any other region", async () => {
    const t = newT();
    const eu = await createAccount(t, ANA, { name: "Euro Co", deskName: "HR", region: "eu" });
    expect(eu.region).toBe("eu");
    expect((await myAccounts(t, ANA))[0].region).toBe("eu");
    for (const region of ["asia", "US", "", "uk"]) {
      expect(await rejects(createAccount(t, CY, { name: "Other", deskName: "HR", region })), region).toBe(true);
    }
    expect(await myAccounts(t, CY)).toEqual([]);
  });

  it("cleans name and deskName: control and format characters and < > removed, trimmed", async () => {
    const t = newT();
    const a = await createAccount(t, ANA, { name: "  Ac\u0007me <Co>​  ", deskName: "\tPeople\u0000 <b>team</b> " });
    expect(a.name).toBe("Acme Co");
    expect(a.desk.name).toBe("People bteam/b");
    expect((await myAccounts(t, ANA))[0].name).toBe("Acme Co");
  });

  it("empty, symbol only or longer than 60 characters is Invalid, for name and deskName", async () => {
    const t = newT();
    const bad = ["", "   ", "<<>>", "!!!", "\u0001\u0002", "x".repeat(61)];
    for (const b of bad) {
      expect(await codeOf(createAccount(t, ANA, { name: b, deskName: "People team" })), `name ${JSON.stringify(b)}`).toBe("Invalid");
      expect(await codeOf(createAccount(t, ANA, { name: "Acme", deskName: b })), `deskName ${JSON.stringify(b)}`).toBe("Invalid");
    }
    expect(await myAccounts(t, ANA)).toEqual([]);
    const ok = await createAccount(t, ANA, { name: "y".repeat(60), deskName: "z".repeat(60) });
    expect(ok.name).toBe("y".repeat(60));
    expect(ok.desk.name).toBe("z".repeat(60));
  });

  it("owning more than MAX_OWNED_ACCOUNTS accounts is RateLimited", async () => {
    const t = newT();
    expect(exported.MAX_OWNED_ACCOUNTS).toBe(5);
    for (let i = 0; i < MAX_OWNED; i++) await createAccount(t, ANA, { name: `Co ${i}`, deskName: "HR" });
    expect(await codeOf(createAccount(t, ANA, { name: "One more", deskName: "HR" }))).toBe("RateLimited");
    expect((await myAccounts(t, ANA)).length).toBe(MAX_OWNED);
    // The limit is per owner: another user is unaffected.
    expect((await createAccount(t, CY, { name: "Cy Co", deskName: "HR" })).role).toBe("owner");
  });
});

describe("AC2 myAccounts", () => {
  it("signed out is []", async () => {
    const t = newT();
    await createAccount(t, ANA, { name: "Acme", deskName: "HR" });
    expect(await myAccounts(t, null)).toEqual([]);
  });

  it("lists only the caller's accounts, sorted by name, with the caller's role", async () => {
    const t = newT();
    const zeta = await createAccount(t, ANA, { name: "Zeta", deskName: "HR" });
    const alpha = await createAccount(t, ANA, { name: "Alpha", deskName: "HR" });
    const cyCo = await createAccount(t, CY, { name: "Beta", deskName: "HR" });
    await addAccountMember(t, cyCo.accountId, ANA, "admin");
    await addAccountMember(t, zeta.accountId, BEN, "member");
    expect(await myAccounts(t, ANA)).toEqual([
      { id: alpha.accountId, name: "Alpha", region: "us", role: "owner" },
      { id: cyCo.accountId, name: "Beta", region: "us", role: "admin" },
      { id: zeta.accountId, name: "Zeta", region: "us", role: "owner" },
    ]);
    expect(await myAccounts(t, BEN)).toEqual([{ id: zeta.accountId, name: "Zeta", region: "us", role: "member" }]);
    expect(await myAccounts(t, CY)).toEqual([{ id: cyCo.accountId, name: "Beta", region: "us", role: "owner" }]);
    expect(await myAccounts(t, DEE)).toEqual([]);
  });
});

describe("AC3 accountDesks", () => {
  it("lists, for a member, the account's desks they belong to, sorted by name", async () => {
    const t = newT();
    const a = await createAccount(t, ANA, { name: "Acme", deskName: "Payroll" });
    const b = await createDesk(t, ANA, a.accountId, "Benefits");
    const c = await createDesk(t, ANA, a.accountId, "Culture");
    expect(await accountDesks(t, ANA, a.accountId)).toEqual([
      { id: b.id, name: "Benefits", role: "owner" },
      { id: c.id, name: "Culture", role: "owner" },
      { id: a.desk.id, name: "Payroll", role: "owner" },
    ]);
    // BEN is in the account and on one desk only.
    await addAccountMember(t, a.accountId, BEN, "member");
    expect(await accountDesks(t, BEN, a.accountId)).toEqual([]);
    await asMutation(t, ANA, "desk:addMember", { workspaceId: c.id, userId: BEN });
    expect(await accountDesks(t, BEN, a.accountId)).toEqual([{ id: c.id, name: "Culture", role: "member" }]);
  });

  it("leaves out archived desks", async () => {
    const t = newT();
    const a = await createAccount(t, ANA, { name: "Acme", deskName: "Payroll" });
    const b = await createDesk(t, ANA, a.accountId, "Benefits");
    await t.run(async (ctx) => { await ctx.db.patch(b.id as never, { archivedAt: "2026-12-01T00:00:00.000Z" } as never); });
    expect((await accountDesks(t, ANA, a.accountId)).map((d) => d.name)).toEqual(["Payroll"]);
  });

  it("non-member, desk member outside the account, malformed id, unknown id or signed out: []", async () => {
    const t = newT();
    const a = await createAccount(t, ANA, { name: "Acme", deskName: "Payroll" });
    const other = await createAccount(t, CY, { name: "Other", deskName: "HR" });
    expect(await accountDesks(t, DEE, a.accountId)).toEqual([]);
    expect(await accountDesks(t, CY, a.accountId)).toEqual([]);
    await addDeskMemberRow(t, a.desk.id, DEE);
    expect(await accountDesks(t, DEE, a.accountId)).toEqual([]);
    expect(await accountDesks(t, ANA, "not-an-id")).toEqual([]);
    expect(await accountDesks(t, ANA, "")).toEqual([]);
    // A real id from another table is not an account.
    expect(await accountDesks(t, ANA, a.desk.id)).toEqual([]);
    // An account id that no longer exists.
    await t.run(async (ctx) => { await ctx.db.delete(other.accountId as never); });
    expect(await accountDesks(t, CY, other.accountId)).toEqual([]);
    expect(await accountDesks(t, null, a.accountId)).toEqual([]);
  });
});

describe("AC4 createDesk", () => {
  it("an owner or admin adds a desk and becomes its owner", async () => {
    const t = newT();
    const a = await accountA(t);
    const d = await createDesk(t, ANA, a.accountId, "  Benefits <x> ");
    expect(d).toEqual({ id: d.id, name: "Benefits x", ownerId: ANA });
    expect(await asQuery(t, ANA, "desk:myRole", { workspaceId: d.id })).toBe("owner");
    await addAccountMember(t, a.accountId, CY, "admin");
    const e = await createDesk(t, CY, a.accountId, "Recruiting");
    expect(e.ownerId).toBe(CY);
    expect(await asQuery(t, CY, "desk:myRole", { workspaceId: e.id })).toBe("owner");
    const ws = await t.run(async (ctx) => (await ctx.db.query("workspaces").collect()).find((w) => w._id === e.id) as unknown as Row);
    expect(ws.accountId).toBe(a.accountId);
  });

  it("plain member, non-member, malformed or unknown id, signed out: AccessDenied and nothing written", async () => {
    const t = newT();
    const a = await accountA(t);
    const other = await createAccount(t, CY, { name: "Other", deskName: "HR" });
    await t.run(async (ctx) => { await ctx.db.delete(other.accountId as never); });
    const before = await t.run(async (ctx) => (await ctx.db.query("workspaces").collect()).length);
    expect(await codeOf(createDesk(t, BEN, a.accountId, "Nope"))).toBe("AccessDenied");
    expect(await codeOf(createDesk(t, DEE, a.accountId, "Nope"))).toBe("AccessDenied");
    expect(await codeOf(createDesk(t, ANA, "not-an-id", "Nope"))).toBe("AccessDenied");
    expect(await codeOf(createDesk(t, ANA, a.desk.id, "Nope"))).toBe("AccessDenied");
    expect(await codeOf(createDesk(t, CY, other.accountId, "Nope"))).toBe("AccessDenied");
    expect(await codeOf(createDesk(t, null, a.accountId, "Nope"))).toBe("AccessDenied");
    // A desk member who is not in the account is still a non-member of the account.
    await addDeskMemberRow(t, a.desk.id, DEE);
    expect(await codeOf(createDesk(t, DEE, a.accountId, "Nope"))).toBe("AccessDenied");
    expect(await t.run(async (ctx) => (await ctx.db.query("workspaces").collect()).length)).toBe(before);
  });

  it("a bad name is Invalid", async () => {
    const t = newT();
    const a = await accountA(t);
    for (const b of ["", "  ", "<>", "...", "x".repeat(61)]) {
      expect(await codeOf(createDesk(t, ANA, a.accountId, b)), JSON.stringify(b)).toBe("Invalid");
    }
    expect((await accountDesks(t, ANA, a.accountId)).length).toBe(1);
  });

  it("an account holds at most MAX_DESKS_PER_ACCOUNT desks; one more is RateLimited", async () => {
    const t = newT();
    expect(exported.MAX_DESKS_PER_ACCOUNT).toBe(50);
    const a = await accountA(t);
    // The first desk came with the account.
    for (let i = 1; i < MAX_DESKS; i++) await createDesk(t, ANA, a.accountId, `Desk ${String(i).padStart(2, "0")}`);
    expect(await codeOf(createDesk(t, ANA, a.accountId, "One more"))).toBe("RateLimited");
    expect((await accountDesks(t, ANA, a.accountId)).length).toBe(MAX_DESKS);
  });
});

describe("AC5 isolation: a members row without an accountMembers row is not membership", () => {
  it("every desk function treats a stranger with a stray members row as a non-member", async () => {
    const t = newT();
    const { a, itemId } = await accountWithContent(t);
    await addDeskMemberRow(t, a.desk.id, DEE);
    const ws = a.desk.id;
    expect(await asQuery(t, DEE, "desk:listItems", { workspaceId: ws })).toEqual([]);
    expect(await asQuery(t, DEE, "desk:listMeetings", { workspaceId: ws })).toEqual([]);
    expect(await asQuery(t, DEE, "desk:listProposals", { workspaceId: ws })).toEqual([]);
    expect(await asQuery(t, DEE, "desk:boardShareable", { workspaceId: ws })).toEqual([]);
    expect(await asQuery(t, DEE, "desk:listMembers", { workspaceId: ws })).toEqual([]);
    expect(await asQuery(t, DEE, "desk:listEvents", { itemId })).toEqual([]);
    expect(await codeOf(asQuery(t, DEE, "desk:getItem", { itemId }))).toBe("NotFound");
    expect(await codeOf(asMutation(t, DEE, "desk:saveMeeting", { workspaceId: ws, title: "x", notes: "y" }))).toBe("AccessDenied");
    expect(["AccessDenied", "NotFound"]).toContain(await codeOf(asMutation(t, DEE, "desk:moveItem", { itemId, status: "done" })));
    // Nothing DEE tried was written.
    const meetings = await t.run(async (ctx) => (await ctx.db.query("meetings").collect()).filter((m) => m.createdBy === DEE).length);
    expect(meetings).toBe(0);
    const item = await t.run(async (ctx) => (await ctx.db.get(itemId as never)) as unknown as Row);
    expect(item.status).toBe("open");
  });

  it("an owner of another account with a stray members row is also a non-member", async () => {
    const t = newT();
    const { a, itemId } = await accountWithContent(t);
    await createAccount(t, CY, { name: "Other", deskName: "HR" });
    await addDeskMemberRow(t, a.desk.id, CY);
    expect(await asQuery(t, CY, "desk:listItems", { workspaceId: a.desk.id })).toEqual([]);
    expect(await codeOf(asQuery(t, CY, "desk:getItem", { itemId }))).toBe("NotFound");
    expect(await codeOf(asMutation(t, CY, "desk:saveMeeting", { workspaceId: a.desk.id, title: "x", notes: "y" }))).toBe("AccessDenied");
  });

  it("removing a user's accountMembers row cuts them off every desk of the account", async () => {
    const t = newT();
    const { a, itemId } = await accountWithContent(t);
    await asMutation(t, ANA, "desk:addMember", { workspaceId: a.desk.id, userId: BEN });
    expect((await asQuery(t, BEN, "desk:listItems", { workspaceId: a.desk.id }) as unknown[]).length).toBe(1);
    await t.run(async (ctx) => {
      const rows = (await ctx.db.query("accountMembers" as "users").collect()) as unknown as Array<{ _id: string; userId: string }>;
      for (const r of rows) if (r.userId === BEN) await ctx.db.delete(r._id as never);
    });
    expect(await asQuery(t, BEN, "desk:listItems", { workspaceId: a.desk.id })).toEqual([]);
    expect(await codeOf(asQuery(t, BEN, "desk:getItem", { itemId }))).toBe("NotFound");
  });

  it("a real account member on the desk reads it as before", async () => {
    const t = newT();
    const { a, itemId } = await accountWithContent(t);
    expect((await asQuery(t, ANA, "desk:listItems", { workspaceId: a.desk.id }) as unknown[]).length).toBe(1);
    expect(((await asQuery(t, ANA, "desk:getItem", { itemId })) as { id: string }).id).toBe(itemId);
    expect((await asQuery(t, ANA, "desk:listMeetings", { workspaceId: a.desk.id }) as unknown[]).length).toBe(1);
  });
});

describe("AC6 desks without an accountId behave as before", () => {
  it("the demo desk still works for its members", async () => {
    const t = newT();
    const ws = (await asMutation(t, ANA, "desk:joinDemo", {})) as { id: string };
    await asMutation(t, BEN, "desk:joinDemo", {});
    const m = (await asMutation(t, BEN, "desk:saveMeeting", { workspaceId: ws.id, title: "Sync", notes: "Priya will send the benefits guide to managers by Friday." })) as { id: string };
    const [p] = (await asMutation(t, BEN, "desk:saveProposals", { meetingId: m.id, proposals: [proposal()] })) as Array<{ id: string }>;
    await asMutation(t, BEN, "desk:acceptProposal", { proposalId: p.id });
    expect((await asQuery(t, ANA, "desk:listItems", { workspaceId: ws.id }) as unknown[]).length).toBe(1);
    expect(await asQuery(t, DEE, "desk:listItems", { workspaceId: ws.id })).toEqual([]);
  });

  it("a legacy desk from desk:createWorkspace still works for its owner and added members", async () => {
    const t = newT();
    const ws = (await asMutation(t, ANA, "desk:createWorkspace", { name: "Old desk" })) as { id: string };
    await asMutation(t, ANA, "desk:saveMeeting", { workspaceId: ws.id, title: "t", notes: "n" });
    expect((await asQuery(t, ANA, "desk:listMeetings", { workspaceId: ws.id }) as unknown[]).length).toBe(1);
    expect(await asQuery(t, ANA, "desk:myRole", { workspaceId: ws.id })).toBe("owner");
    // addMember on a legacy desk needs no account.
    expect(await codeOf(asMutation(t, ANA, "desk:addMember", { workspaceId: ws.id, userId: DEE }))).toBeNull();
    expect(await asQuery(t, DEE, "desk:myRole", { workspaceId: ws.id })).toBe("member");
    expect(await asQuery(t, DEE, "desk:listItems", { workspaceId: ws.id })).toEqual([]);
    expect(await codeOf(asMutation(t, DEE, "desk:saveMeeting", { workspaceId: ws.id, title: "d", notes: "n" }))).toBeNull();
  });
});

describe("AC7 desk:addMember on an account desk", () => {
  it("a user outside the account is AccessDenied and no members row is written", async () => {
    const t = newT();
    const { a } = await accountWithContent(t);
    expect(await codeOf(asMutation(t, ANA, "desk:addMember", { workspaceId: a.desk.id, userId: DEE }))).toBe("AccessDenied");
    expect(await membersOf(t, a.desk.id)).toEqual([{ userId: ANA, role: "owner" }]);
  });

  it("a user already in the account is added and can then read the desk", async () => {
    const t = newT();
    const { a } = await accountWithContent(t);
    await addAccountMember(t, a.accountId, CY, "member");
    expect(await codeOf(asMutation(t, ANA, "desk:addMember", { workspaceId: a.desk.id, userId: CY }))).toBeNull();
    expect((await membersOf(t, a.desk.id)).map((m) => m.userId).sort()).toEqual([ANA, CY]);
    expect((await asQuery(t, CY, "desk:listItems", { workspaceId: a.desk.id }) as unknown[]).length).toBe(1);
  });

  it("a desk owner removed from the account can no longer add anyone", async () => {
    const t = newT();
    const { a } = await accountWithContent(t);
    await addAccountMember(t, a.accountId, CY, "member");
    await t.run(async (ctx) => {
      const rows = await ctx.db.query("accountMembers").collect();
      for (const r of rows) if (r.userId === ANA) await ctx.db.delete(r._id);
    });
    expect(await codeOf(asMutation(t, ANA, "desk:addMember", { workspaceId: a.desk.id, userId: CY }))).toBe("AccessDenied");
    expect(await membersOf(t, a.desk.id)).toEqual([{ userId: ANA, role: "owner" }]);
  });

  it("a member's listMembers leaves out a stranger who has a stray members row", async () => {
    const t = newT();
    const { a } = await accountWithContent(t);
    await addAccountMember(t, a.accountId, CY, "member");
    await asMutation(t, ANA, "desk:addMember", { workspaceId: a.desk.id, userId: CY });
    await addDeskMemberRow(t, a.desk.id, DEE);
    const ids = ((await asQuery(t, CY, "desk:listMembers", { workspaceId: a.desk.id })) as { userId: string }[]).map((m) => m.userId).sort();
    expect(ids).toEqual([ANA, CY]);
  });
});

describe("AC8 region is set once", () => {
  it("createDesk and later calls never change the region", async () => {
    const t = newT();
    const a = await createAccount(t, ANA, { name: "Euro Co", deskName: "HR", region: "eu" });
    await createDesk(t, ANA, a.accountId, "Benefits");
    await createDesk(t, ANA, a.accountId, "Payroll");
    // Extra arguments cannot sneak a region change in.
    expect(await rejects(asMutation(t, ANA, "accounts:createDesk", { accountId: a.accountId, name: "Sneaky", region: "us" }))).toBe(true);
    expect((await myAccounts(t, ANA))[0].region).toBe("eu");
    const row = (await rowsOf(t, "accounts"))[0];
    expect(row.region).toBe("eu");
  });
});

describe("AC9 stored rows", () => {
  it("accountMembers roles are owner, admin or member; no email, score or note is stored", async () => {
    const t = newT();
    const a = await createAccount(t, ANA, { name: "Acme", deskName: "HR" });
    await createDesk(t, ANA, a.accountId, "Benefits");
    const members = await rowsOf(t, "accountMembers");
    expect(members.map((m) => ({ accountId: m.accountId, userId: m.userId, role: m.role }))).toEqual([{ accountId: a.accountId, userId: ANA, role: "owner" }]);
    const accounts = await rowsOf(t, "accounts");
    expect(accounts.length).toBe(1);
    expect(accounts[0]).toMatchObject({ name: "Acme", ownerId: ANA, region: "us" });
    expect(typeof accounts[0].createdAt).toBe("string");
    for (const r of [...members, ...accounts]) {
      const keys = Object.keys(r).filter((k) => !k.startsWith("_"));
      for (const banned of ["email", "score", "note", "notes"]) expect(keys, banned).not.toContain(banned);
      expect(JSON.stringify(r)).not.toMatch(/@/);
    }
    // The validator refuses any other role.
    expect(await rejects(t.run(async (ctx) => { await ctx.db.insert("accountMembers" as "users", { accountId: a.accountId, userId: BEN, role: "boss" } as never); }))).toBe(true);
  });
});
