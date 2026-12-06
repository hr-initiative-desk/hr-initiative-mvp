/// <reference types="vite/client" />
// R-Tier 1 tests for convex/accounts.ts part 2 (contract AC10 to AC15 in its header), written before the implementation.
// Every call goes through convex-test's mock backend with one identity per actor; identity only from ctx.auth.
// Tables beyond those the contract names are unknown here: the tests use the public functions and read "accountInvites" generically.
import { describe, it, expect, afterEach, vi } from "vitest";
import { convexTest } from "convex-test";
import { makeFunctionReference } from "convex/server";
import { ConvexError } from "convex/values";
import schema from "./schema";
import * as m from "./accounts";

const modules = import.meta.glob("./**/*.ts");
const newT = () => convexTest(schema, modules);
type T = ReturnType<typeof newT>;

// The limits are exported by convex/accounts.ts. Until they exist they read as undefined, so fall back to the planned values.
const exported = m as unknown as { MAX_OPEN_ACCOUNT_INVITES?: number; ACCOUNT_INVITE_DAYS?: number };
const MAX_INVITES = exported.MAX_OPEN_ACCOUNT_INVITES ?? 20;
const INVITE_DAYS = exported.ACCOUNT_INVITE_DAYS ?? 7;
const DAY_MS = 24 * 60 * 60 * 1000;
const TOKEN_SHAPE = /^acc_[A-Za-z0-9_-]{43}$/;

// Actors (fictional). ANA owns account A. ADA is an account admin. BEN is a plain account member. CY owns another account.
// DEE is signed in and in no account. EVE is signed in and in no account (a second outsider for used tokens).
const ANA = "ana";
const ADA = "ada";
const BEN = "ben";
const CY = "cy";
const DEE = "dee";
const EVE = "eve";
const NAMES: Record<string, string> = { [ANA]: "Ana Ortiz", [ADA]: "Ada Quill", [BEN]: "Zack Ben", [CY]: "Cy Moore", [DEE]: "Dee Park", [EVE]: "Eve Lark" };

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
type Invite = { id: string; token: string };
type Accepted = { accountId: string; deskId: string; role: string };
type Listed = { id: string; role: string; deskId: string; deskName: string; createdAt: unknown; expiresAt: unknown };
type Person = { userId: string; name: string; role: string };

const createAccount = (t: T, actor: string | null, args: Record<string, unknown>) => asMutation(t, actor, "accounts:createAccount", args) as Promise<Created>;
const myAccounts = (t: T, actor: string | null) => asQuery(t, actor, "accounts:myAccounts") as Promise<Account[]>;
const accountDesks = (t: T, actor: string | null, accountId: string) => asQuery(t, actor, "accounts:accountDesks", { accountId }) as Promise<AccountDesk[]>;
const createDesk = (t: T, actor: string | null, accountId: string, name: string) => asMutation(t, actor, "accounts:createDesk", { accountId, name }) as Promise<Desk>;
const createInvite = (t: T, actor: string | null, accountId: string, deskId: string, role: string) =>
  asMutation(t, actor, "accounts:createAccountInvite", { accountId, deskId, role }) as Promise<Invite>;
const acceptInvite = (t: T, actor: string | null, token: string) => asMutation(t, actor, "accounts:acceptAccountInvite", { token }) as Promise<Accepted>;
const listInvites = (t: T, actor: string | null, accountId: string) => asQuery(t, actor, "accounts:listAccountInvites", { accountId }) as Promise<Listed[]>;
const revokeInvite = (t: T, actor: string | null, inviteId: string) => asMutation(t, actor, "accounts:revokeAccountInvite", { inviteId }) as Promise<null>;
const accountPeople = (t: T, actor: string | null, accountId: string) => asQuery(t, actor, "accounts:accountPeople", { accountId }) as Promise<Person[]>;

type Row = Record<string, unknown>;
const rowsOf = (t: T, table: string) => t.run(async (ctx) => (await ctx.db.query(table as "users").collect()) as unknown as Row[]);
const invitesRows = (t: T) => rowsOf(t, "accountInvites");
const addAccountMember = (t: T, accountId: string, userId: string, role: "owner" | "admin" | "member") =>
  t.run(async (ctx) => { await ctx.db.insert("accountMembers", { accountId: accountId as never, userId, role }); });
const accountRoleOf = (t: T, accountId: string, userId: string) =>
  t.run(async (ctx) => (await ctx.db.query("accountMembers").collect()).filter((r) => r.accountId === accountId && r.userId === userId).map((r) => r.role));
const deskRoleOf = (t: T, workspaceId: string, userId: string) =>
  t.run(async (ctx) => (await ctx.db.query("members").collect()).filter((r) => r.workspaceId === workspaceId && r.userId === userId).map((r) => r.role));
const workspaceRow = (t: T, id: string) => t.run(async (ctx) => (await ctx.db.get(id as never)) as unknown as Row | null);
const patchRow = (t: T, id: string, patch: Row) => t.run(async (ctx) => { await ctx.db.patch(id as never, patch as never); });
const deleteRow = (t: T, id: string) => t.run(async (ctx) => { await ctx.db.delete(id as never); });
/** Counts of the rows an accept may write. */
const joinCounts = (t: T) => t.run(async (ctx) => ({
  accountMembers: (await ctx.db.query("accountMembers").collect()).length,
  members: (await ctx.db.query("members").collect()).length,
}));

async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
const ms = (x: unknown) => (typeof x === "number" ? x : new Date(String(x)).getTime());

/** Account A owned by ANA, with ADA as admin and BEN as a plain member. */
async function accountA(t: T) {
  const a = await createAccount(t, ANA, { name: "Acme", deskName: "People team" });
  await addAccountMember(t, a.accountId, ADA, "admin");
  await addAccountMember(t, a.accountId, BEN, "member");
  // Ada is on the first desk too: invites are only for desks the inviter belongs to (AC11).
  await t.run(async (ctx) => { await ctx.db.insert("members", { workspaceId: a.desk.id as never, userId: ADA, role: "member" }); });
  return a;
}

describe("AC11 and AC13 desk membership of the inviter", () => {
  it("an admin cannot invite into a desk they are not on, and does not see its invites", async () => {
    const t = newT();
    const a = await accountA(t);
    const other = await createDesk(t, ANA, a.accountId, "Payroll");
    expect(await codeOf(createInvite(t, ADA, a.accountId, other.id, "member"))).toBe("AccessDenied");
    await createInvite(t, ANA, a.accountId, other.id, "member");
    await createInvite(t, ANA, a.accountId, a.desk.id, "member");
    expect((await listInvites(t, ADA, a.accountId)).map((i) => i.deskName)).toEqual(["People team"]);
    expect((await listInvites(t, ANA, a.accountId)).map((i) => i.deskName).sort()).toEqual(["Payroll", "People team"]);
  });

  it("an owner removed from a desk cannot invite into it", async () => {
    const t = newT();
    const a = await accountA(t);
    await t.run(async (ctx) => {
      for (const m of await ctx.db.query("members").collect()) if (m.userId === ANA && (m.workspaceId as string) === a.desk.id) await ctx.db.delete(m._id);
    });
    expect(await codeOf(createInvite(t, ANA, a.accountId, a.desk.id, "member"))).toBe("AccessDenied");
  });
});

afterEach(() => { vi.useRealTimers(); });

describe("AC10 desks carry the account name as company", () => {
  it("createAccount and createDesk set company to the account name", async () => {
    const t = newT();
    const a = await createAccount(t, ANA, { name: "  Acme <Co> ", deskName: "People team" });
    expect((await workspaceRow(t, a.desk.id))?.company).toBe("Acme Co");
    const d = await createDesk(t, ANA, a.accountId, "Recruiting");
    expect((await workspaceRow(t, d.id))?.company).toBe("Acme Co");
  });

  it("a desk keeps its company when the account row is later renamed", async () => {
    const t = newT();
    const a = await createAccount(t, ANA, { name: "Acme", deskName: "People team" });
    await patchRow(t, a.accountId, { name: "Acme Renamed" });
    expect((await workspaceRow(t, a.desk.id))?.company).toBe("Acme");
    const d = await createDesk(t, ANA, a.accountId, "Payroll");
    expect((await workspaceRow(t, d.id))?.company).toBe("Acme Renamed");
  });

  it("legacy desks from desk:createWorkspace are unchanged (no company)", async () => {
    const t = newT();
    const ws = (await asMutation(t, ANA, "desk:createWorkspace", { name: "Old desk" })) as { id: string };
    expect((await workspaceRow(t, ws.id))?.company).toBeUndefined();
  });
});

describe("AC11 createAccountInvite", () => {
  it("owner makes member and admin invites; admin makes member invites", async () => {
    const t = newT();
    const a = await accountA(t);
    for (const [actor, role] of [[ANA, "member"], [ANA, "admin"], [ADA, "member"]] as const) {
      const inv = await createInvite(t, actor, a.accountId, a.desk.id, role);
      expect(Object.keys(inv).sort(), `${actor} ${role}`).toEqual(["id", "token"]);
      expect(typeof inv.id).toBe("string");
      expect(inv.token).toMatch(TOKEN_SHAPE);
    }
    expect((await invitesRows(t)).length).toBe(3);
  });

  it("tokens are distinct across invites", async () => {
    const t = newT();
    const a = await accountA(t);
    const tokens = new Set<string>();
    for (let i = 0; i < 5; i++) tokens.add((await createInvite(t, ANA, a.accountId, a.desk.id, "member")).token);
    expect(tokens.size).toBe(5);
  });

  it("admin asking for an admin invite is AccessDenied and nothing is written", async () => {
    const t = newT();
    const a = await accountA(t);
    expect(await codeOf(createInvite(t, ADA, a.accountId, a.desk.id, "admin"))).toBe("AccessDenied");
    expect(await invitesRows(t)).toEqual([]);
  });

  it("the validator refuses roles other than member or admin", async () => {
    const t = newT();
    const a = await accountA(t);
    for (const role of ["owner", "Member", "", "boss"]) {
      expect(await rejects(createInvite(t, ANA, a.accountId, a.desk.id, role)), role).toBe(true);
    }
    expect(await invitesRows(t)).toEqual([]);
  });

  it("plain member, non-member, other account owner and signed out are AccessDenied; nothing written", async () => {
    const t = newT();
    const a = await accountA(t);
    await createAccount(t, CY, { name: "Other Co", deskName: "HR" });
    for (const actor of [BEN, DEE, CY, null]) {
      for (const role of ["member", "admin"]) {
        expect(await codeOf(createInvite(t, actor, a.accountId, a.desk.id, role)), `${actor} ${role}`).toBe("AccessDenied");
      }
    }
    expect(await invitesRows(t)).toEqual([]);
  });

  it("malformed or unknown account or desk ids are AccessDenied; nothing written", async () => {
    const t = newT();
    const a = await accountA(t);
    const gone = await createAccount(t, ANA, { name: "Gone Co", deskName: "Gone desk" });
    const goneDesk = await createDesk(t, ANA, a.accountId, "Temp desk");
    await deleteRow(t, gone.accountId);
    await deleteRow(t, goneDesk.id);
    const cases: Array<[string, string]> = [
      ["not-an-id", a.desk.id],
      ["", a.desk.id],
      [a.accountId, "not-an-id"],
      [a.accountId, ""],
      [a.desk.id, a.desk.id],
      [a.accountId, a.accountId],
      [gone.accountId, a.desk.id],
      [gone.accountId, gone.desk.id],
      [a.accountId, goneDesk.id],
    ];
    for (const [accountId, deskId] of cases) {
      expect(await codeOf(createInvite(t, ANA, accountId, deskId, "member")), `${accountId} ${deskId}`).toBe("AccessDenied");
    }
    expect(await invitesRows(t)).toEqual([]);
  });

  it("a desk of another account, a legacy desk and an archived desk are AccessDenied; nothing written", async () => {
    const t = newT();
    const a = await accountA(t);
    const own2 = await createAccount(t, ANA, { name: "Second Co", deskName: "Second desk" });
    const other = await createAccount(t, CY, { name: "Other Co", deskName: "HR" });
    const legacy = (await asMutation(t, ANA, "desk:createWorkspace", { name: "Old desk" })) as { id: string };
    const archived = await createDesk(t, ANA, a.accountId, "Archived desk");
    await patchRow(t, archived.id, { archivedAt: "2026-12-01T00:00:00.000Z" });
    for (const deskId of [own2.desk.id, other.desk.id, legacy.id, archived.id]) {
      expect(await codeOf(createInvite(t, ANA, a.accountId, deskId, "member")), deskId).toBe("AccessDenied");
    }
    expect(await invitesRows(t)).toEqual([]);
  });

  it("stores only the SHA-256 hex of the token, never the token, and no email, name or note", async () => {
    const t = newT();
    const a = await accountA(t);
    const inv = await createInvite(t, ANA, a.accountId, a.desk.id, "admin");
    const rows = await invitesRows(t);
    expect(rows.length).toBe(1);
    const row = rows[0];
    expect(row._id).toBe(inv.id);
    for (const [k, v] of Object.entries(row)) {
      expect(v, k).not.toBe(inv.token);
      expect(JSON.stringify(v) ?? "", k).not.toContain(inv.token);
      expect(JSON.stringify(v) ?? "", k).not.toContain(inv.token.slice(4));
    }
    expect(JSON.stringify(row)).not.toContain(inv.token.slice(4));
    expect(row.tokenHash).toBe(await sha256Hex(inv.token));
    for (const k of ["email", "name", "note", "token"]) expect(Object.keys(row), k).not.toContain(k);
  });

  it("expires ACCOUNT_INVITE_DAYS days after creation", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-06T10:00:00.000Z"));
    const t = newT();
    const a = await accountA(t);
    await createInvite(t, ANA, a.accountId, a.desk.id, "member");
    const [l] = await listInvites(t, ANA, a.accountId);
    // convex-test moves its clock forward a millisecond per call, so the creation time is the frozen time give or take a second.
    expect(Math.abs(ms(l.createdAt) - new Date("2026-12-06T10:00:00.000Z").getTime())).toBeLessThan(1000);
    expect(ms(l.expiresAt) - ms(l.createdAt)).toBe(INVITE_DAYS * DAY_MS);
  });

  it(`at most MAX_OPEN_ACCOUNT_INVITES (${MAX_INVITES}) open invites; one more is RateLimited; revoking frees a slot`, async () => {
    const t = newT();
    const a = await accountA(t);
    const made: Invite[] = [];
    for (let i = 0; i < MAX_INVITES; i++) made.push(await createInvite(t, i % 2 ? ADA : ANA, a.accountId, a.desk.id, "member"));
    expect(await codeOf(createInvite(t, ANA, a.accountId, a.desk.id, "member"))).toBe("RateLimited");
    expect(await codeOf(createInvite(t, ADA, a.accountId, a.desk.id, "member"))).toBe("RateLimited");
    expect((await invitesRows(t)).length).toBe(MAX_INVITES);
    await revokeInvite(t, ANA, made[0].id);
    const again = await createInvite(t, ANA, a.accountId, a.desk.id, "member");
    expect(again.token).toMatch(TOKEN_SHAPE);
    expect(await codeOf(createInvite(t, ANA, a.accountId, a.desk.id, "member"))).toBe("RateLimited");
  });

  it("used and expired invites do not count toward the cap; the cap is per account", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-06T10:00:00.000Z"));
    const t = newT();
    const a = await accountA(t);
    const other = await createAccount(t, CY, { name: "Other Co", deskName: "HR" });
    const made: Invite[] = [];
    for (let i = 0; i < MAX_INVITES; i++) made.push(await createInvite(t, ANA, a.accountId, a.desk.id, "member"));
    expect(await codeOf(createInvite(t, ANA, a.accountId, a.desk.id, "member"))).toBe("RateLimited");
    // Another account is unaffected.
    expect((await createInvite(t, CY, other.accountId, other.desk.id, "member")).token).toMatch(TOKEN_SHAPE);
    // A used invite frees a slot.
    await acceptInvite(t, DEE, made[0].token);
    await createInvite(t, ANA, a.accountId, a.desk.id, "member");
    expect(await codeOf(createInvite(t, ANA, a.accountId, a.desk.id, "member"))).toBe("RateLimited");
    // Once they expire, none count.
    vi.setSystemTime(new Date("2026-12-06T10:00:00.000Z").getTime() + INVITE_DAYS * DAY_MS + 60_000);
    expect((await createInvite(t, ANA, a.accountId, a.desk.id, "member")).token).toMatch(TOKEN_SHAPE);
  });
});

describe("AC12 acceptAccountInvite", () => {
  it("signed out is AccessDenied and nothing is written", async () => {
    const t = newT();
    const a = await accountA(t);
    const inv = await createInvite(t, ANA, a.accountId, a.desk.id, "member");
    const before = await joinCounts(t);
    expect(await codeOf(acceptInvite(t, null, inv.token))).toBe("AccessDenied");
    expect(await joinCounts(t)).toEqual(before);
    // Still usable afterwards.
    expect((await acceptInvite(t, DEE, inv.token)).role).toBe("member");
  });

  it("malformed and unknown tokens are NotFound and nothing is written", async () => {
    const t = newT();
    const a = await accountA(t);
    const inv = await createInvite(t, ANA, a.accountId, a.desk.id, "member");
    const before = await joinCounts(t);
    const flip = inv.token.slice(0, -1) + (inv.token.endsWith("A") ? "B" : "A");
    for (const token of ["", "acc_", "acc_short", "xyz", inv.token + "x", inv.token.slice(4), `acc_${"A".repeat(43)}`, flip, await sha256Hex(inv.token)]) {
      expect(await codeOf(acceptInvite(t, DEE, token)), token).toBe("NotFound");
    }
    expect(await joinCounts(t)).toEqual(before);
  });

  it("joins with the invite's role, adds a desk member row, returns { accountId, deskId, role }", async () => {
    const t = newT();
    const a = await accountA(t);
    const inv = await createInvite(t, ANA, a.accountId, a.desk.id, "member");
    const res = await acceptInvite(t, DEE, inv.token);
    expect(res).toEqual({ accountId: a.accountId, deskId: a.desk.id, role: "member" });
    expect(await accountRoleOf(t, a.accountId, DEE)).toEqual(["member"]);
    expect(await deskRoleOf(t, a.desk.id, DEE)).toEqual(["member"]);
    expect(await asQuery(t, DEE, "desk:listItems", { workspaceId: a.desk.id })).toEqual([]);
    expect(await asQuery(t, DEE, "desk:myRole", { workspaceId: a.desk.id })).toBe("member");
    expect(await accountDesks(t, DEE, a.accountId)).toEqual([{ id: a.desk.id, name: "People team", role: "member" }]);
    expect(await myAccounts(t, DEE)).toEqual([{ id: a.accountId, name: "Acme", region: "us", role: "member" }]);
  });

  it("after joining, the person can read the desk's items", async () => {
    const t = newT();
    const a = await accountA(t);
    const meeting = (await asMutation(t, ANA, "desk:saveMeeting", { workspaceId: a.desk.id, title: "Kickoff", notes: "Priya will send the guide by Friday." })) as { id: string };
    expect(typeof meeting.id).toBe("string");
    const inv = await createInvite(t, ANA, a.accountId, a.desk.id, "member");
    expect(await asQuery(t, DEE, "desk:listMeetings", { workspaceId: a.desk.id }).catch(() => [])).toEqual([]);
    await acceptInvite(t, DEE, inv.token);
    expect(Array.isArray(await asQuery(t, DEE, "desk:listItems", { workspaceId: a.desk.id }))).toBe(true);
    expect((await accountDesks(t, DEE, a.accountId)).map((d) => d.id)).toEqual([a.desk.id]);
  });

  it("an admin invite makes a newcomer admin", async () => {
    const t = newT();
    const a = await accountA(t);
    const inv = await createInvite(t, ANA, a.accountId, a.desk.id, "admin");
    expect(await acceptInvite(t, DEE, inv.token)).toEqual({ accountId: a.accountId, deskId: a.desk.id, role: "admin" });
    expect(await accountRoleOf(t, a.accountId, DEE)).toEqual(["admin"]);
    expect(await deskRoleOf(t, a.desk.id, DEE)).toEqual(["member"]);
    expect((await myAccounts(t, DEE))[0].role).toBe("admin");
  });

  it("a member accepting an admin invite becomes admin (one row, no duplicate)", async () => {
    const t = newT();
    const a = await accountA(t);
    const inv = await createInvite(t, ANA, a.accountId, a.desk.id, "admin");
    expect(await acceptInvite(t, BEN, inv.token)).toEqual({ accountId: a.accountId, deskId: a.desk.id, role: "admin" });
    expect(await accountRoleOf(t, a.accountId, BEN)).toEqual(["admin"]);
    expect(await deskRoleOf(t, a.desk.id, BEN)).toEqual(["member"]);
  });

  it("never demotes: an owner accepting a member invite stays owner; an admin stays admin", async () => {
    const t = newT();
    const a = await accountA(t);
    const adaDesk = await createDesk(t, ADA, a.accountId, "Ada desk");
    const forAna = await createInvite(t, ADA, a.accountId, adaDesk.id, "member");
    expect(await acceptInvite(t, ANA, forAna.token)).toEqual({ accountId: a.accountId, deskId: adaDesk.id, role: "owner" });
    expect(await accountRoleOf(t, a.accountId, ANA)).toEqual(["owner"]);
    expect(await deskRoleOf(t, adaDesk.id, ANA)).toEqual(["member"]);
    const forAda = await createInvite(t, ANA, a.accountId, a.desk.id, "member");
    expect(await acceptInvite(t, ADA, forAda.token)).toEqual({ accountId: a.accountId, deskId: a.desk.id, role: "admin" });
    expect(await accountRoleOf(t, a.accountId, ADA)).toEqual(["admin"]);
  });

  it("an existing desk owner keeps the desk owner role (one row, no duplicate)", async () => {
    const t = newT();
    const a = await accountA(t);
    const inv = await createInvite(t, ANA, a.accountId, a.desk.id, "admin");
    expect(await acceptInvite(t, ANA, inv.token)).toEqual({ accountId: a.accountId, deskId: a.desk.id, role: "owner" });
    expect(await deskRoleOf(t, a.desk.id, ANA)).toEqual(["owner"]);
    expect(await accountRoleOf(t, a.accountId, ANA)).toEqual(["owner"]);
  });

  it("an existing desk member keeps one desk row", async () => {
    const t = newT();
    const a = await accountA(t);
    await t.run(async (ctx) => { await ctx.db.insert("members", { workspaceId: a.desk.id as never, userId: BEN, role: "member" }); });
    const inv = await createInvite(t, ANA, a.accountId, a.desk.id, "member");
    expect(await acceptInvite(t, BEN, inv.token)).toEqual({ accountId: a.accountId, deskId: a.desk.id, role: "member" });
    expect(await deskRoleOf(t, a.desk.id, BEN)).toEqual(["member"]);
    expect(await accountRoleOf(t, a.accountId, BEN)).toEqual(["member"]);
  });

  it("a used token is NotFound for the same person and for anyone else; nothing more written", async () => {
    const t = newT();
    const a = await accountA(t);
    const inv = await createInvite(t, ANA, a.accountId, a.desk.id, "member");
    await acceptInvite(t, DEE, inv.token);
    const before = await joinCounts(t);
    expect(await codeOf(acceptInvite(t, DEE, inv.token))).toBe("NotFound");
    expect(await codeOf(acceptInvite(t, EVE, inv.token))).toBe("NotFound");
    expect(await joinCounts(t)).toEqual(before);
    expect(await myAccounts(t, EVE)).toEqual([]);
  });

  it("a revoked token is NotFound and nothing is written", async () => {
    const t = newT();
    const a = await accountA(t);
    const inv = await createInvite(t, ANA, a.accountId, a.desk.id, "admin");
    await revokeInvite(t, ADA, inv.id);
    const before = await joinCounts(t);
    expect(await codeOf(acceptInvite(t, DEE, inv.token))).toBe("NotFound");
    expect(await codeOf(acceptInvite(t, BEN, inv.token))).toBe("NotFound");
    expect(await joinCounts(t)).toEqual(before);
    expect(await accountRoleOf(t, a.accountId, BEN)).toEqual(["member"]);
  });

  it("an expired token is NotFound and nothing is written; just before expiry it works", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const start = new Date("2026-12-06T10:00:00.000Z").getTime();
    vi.setSystemTime(start);
    const t = newT();
    const a = await accountA(t);
    const late = await createInvite(t, ANA, a.accountId, a.desk.id, "member");
    const early = await createInvite(t, ANA, a.accountId, a.desk.id, "member");
    vi.setSystemTime(start + INVITE_DAYS * DAY_MS - 60_000);
    expect((await acceptInvite(t, EVE, early.token)).role).toBe("member");
    vi.setSystemTime(start + INVITE_DAYS * DAY_MS + 60_000);
    const before = await joinCounts(t);
    expect(await codeOf(acceptInvite(t, DEE, late.token))).toBe("NotFound");
    expect(await joinCounts(t)).toEqual(before);
    expect(await myAccounts(t, DEE)).toEqual([]);
  });

  it("a desk archived after the invite is NotFound and nothing is written", async () => {
    const t = newT();
    const a = await accountA(t);
    const inv = await createInvite(t, ANA, a.accountId, a.desk.id, "member");
    await patchRow(t, a.desk.id, { archivedAt: "2026-12-06T00:00:00.000Z" });
    const before = await joinCounts(t);
    expect(await codeOf(acceptInvite(t, DEE, inv.token))).toBe("NotFound");
    expect(await joinCounts(t)).toEqual(before);
  });

  it("an account deleted after the invite is NotFound and nothing is written", async () => {
    const t = newT();
    const a = await accountA(t);
    const inv = await createInvite(t, ANA, a.accountId, a.desk.id, "member");
    await deleteRow(t, a.accountId);
    const before = await joinCounts(t);
    expect(await codeOf(acceptInvite(t, DEE, inv.token))).toBe("NotFound");
    expect(await joinCounts(t)).toEqual(before);
  });

  it("a desk deleted after the invite is NotFound and nothing is written", async () => {
    const t = newT();
    const a = await accountA(t);
    const d = await createDesk(t, ANA, a.accountId, "Short lived");
    const inv = await createInvite(t, ANA, a.accountId, d.id, "member");
    await deleteRow(t, d.id);
    const before = await joinCounts(t);
    expect(await codeOf(acceptInvite(t, DEE, inv.token))).toBe("NotFound");
    expect(await joinCounts(t)).toEqual(before);
  });

  it("joins only the invite's desk, not the account's other desks", async () => {
    const t = newT();
    const a = await accountA(t);
    const second = await createDesk(t, ANA, a.accountId, "Second desk");
    const inv = await createInvite(t, ANA, a.accountId, second.id, "member");
    await acceptInvite(t, DEE, inv.token);
    expect(await accountDesks(t, DEE, a.accountId)).toEqual([{ id: second.id, name: "Second desk", role: "member" }]);
    expect(await deskRoleOf(t, a.desk.id, DEE)).toEqual([]);
  });
});

describe("AC13 listAccountInvites", () => {
  it("owner and admin see open invites newest first with exactly the listed keys", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const start = new Date("2026-12-06T10:00:00.000Z").getTime();
    vi.setSystemTime(start);
    const t = newT();
    const a = await accountA(t);
    const second = await createDesk(t, ANA, a.accountId, "Second desk");
    await t.run(async (ctx) => { await ctx.db.insert("members", { workspaceId: second.id as never, userId: ADA, role: "member" }); });
    const i1 = await createInvite(t, ANA, a.accountId, a.desk.id, "member");
    vi.setSystemTime(start + 60_000);
    const i2 = await createInvite(t, ADA, a.accountId, second.id, "member");
    vi.setSystemTime(start + 120_000);
    const i3 = await createInvite(t, ANA, a.accountId, a.desk.id, "admin");
    for (const actor of [ANA, ADA]) {
      const list = await listInvites(t, actor, a.accountId);
      expect(list.map((l) => l.id), actor).toEqual([i3.id, i2.id, i1.id]);
      for (const l of list) {
        expect(Object.keys(l).sort()).toEqual(["createdAt", "deskId", "deskName", "expiresAt", "id", "role"]);
        const s = JSON.stringify(l);
        for (const inv of [i1, i2, i3]) {
          expect(s).not.toContain(inv.token.slice(4));
          expect(s).not.toContain(await sha256Hex(inv.token));
        }
      }
      expect(list.map((l) => [l.role, l.deskId, l.deskName])).toEqual([
        ["admin", a.desk.id, "People team"],
        ["member", second.id, "Second desk"],
        ["member", a.desk.id, "People team"],
      ]);
    }
  });

  it("used, revoked and expired invites are not listed", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const start = new Date("2026-12-06T10:00:00.000Z").getTime();
    vi.setSystemTime(start);
    const t = newT();
    const a = await accountA(t);
    const old = await createInvite(t, ANA, a.accountId, a.desk.id, "member");
    vi.setSystemTime(start + 2 * DAY_MS);
    const used = await createInvite(t, ANA, a.accountId, a.desk.id, "member");
    const revoked = await createInvite(t, ANA, a.accountId, a.desk.id, "member");
    const open = await createInvite(t, ANA, a.accountId, a.desk.id, "member");
    await acceptInvite(t, DEE, used.token);
    await revokeInvite(t, ANA, revoked.id);
    expect((await listInvites(t, ANA, a.accountId)).map((l) => l.id)).toEqual([open.id, old.id]);
    vi.setSystemTime(start + INVITE_DAYS * DAY_MS + 60_000);
    expect((await listInvites(t, ANA, a.accountId)).map((l) => l.id)).toEqual([open.id]);
  });

  it("only lists the asked account's invites", async () => {
    const t = newT();
    const a = await accountA(t);
    const other = await createAccount(t, CY, { name: "Other Co", deskName: "HR" });
    await createInvite(t, CY, other.accountId, other.desk.id, "member");
    const mine = await createInvite(t, ANA, a.accountId, a.desk.id, "member");
    expect((await listInvites(t, ANA, a.accountId)).map((l) => l.id)).toEqual([mine.id]);
  });

  it("plain member, non-member, other account owner, signed out and malformed or unknown ids get []", async () => {
    const t = newT();
    const a = await accountA(t);
    await createAccount(t, CY, { name: "Other Co", deskName: "HR" });
    await createInvite(t, ANA, a.accountId, a.desk.id, "member");
    for (const actor of [BEN, DEE, CY, null]) expect(await listInvites(t, actor, a.accountId), String(actor)).toEqual([]);
    const gone = await createAccount(t, ANA, { name: "Gone Co", deskName: "Gone" });
    await deleteRow(t, gone.accountId);
    for (const id of ["not-an-id", "", a.desk.id, gone.accountId]) expect(await listInvites(t, ANA, id), id).toEqual([]);
  });
});

describe("AC14 revokeAccountInvite", () => {
  it("owner and admin can revoke; returns null; revoking twice is a no-op", async () => {
    const t = newT();
    const a = await accountA(t);
    const i1 = await createInvite(t, ANA, a.accountId, a.desk.id, "member");
    const i2 = await createInvite(t, ANA, a.accountId, a.desk.id, "admin");
    expect(await revokeInvite(t, ANA, i1.id)).toBeNull();
    expect(await revokeInvite(t, ADA, i2.id)).toBeNull();
    expect(await revokeInvite(t, ANA, i1.id)).toBeNull();
    expect(await revokeInvite(t, ADA, i1.id)).toBeNull();
    expect(await listInvites(t, ANA, a.accountId)).toEqual([]);
    expect(await codeOf(acceptInvite(t, DEE, i1.token))).toBe("NotFound");
    expect(await codeOf(acceptInvite(t, DEE, i2.token))).toBe("NotFound");
  });

  it("revoking a used invite is a no-op and leaves the person in", async () => {
    const t = newT();
    const a = await accountA(t);
    const inv = await createInvite(t, ANA, a.accountId, a.desk.id, "member");
    await acceptInvite(t, DEE, inv.token);
    expect(await revokeInvite(t, ANA, inv.id)).toBeNull();
    expect(await accountRoleOf(t, a.accountId, DEE)).toEqual(["member"]);
    expect(await deskRoleOf(t, a.desk.id, DEE)).toEqual(["member"]);
  });

  it("plain member, non-member, other account owner, signed out, malformed and unknown ids are AccessDenied", async () => {
    const t = newT();
    const a = await accountA(t);
    await createAccount(t, CY, { name: "Other Co", deskName: "HR" });
    const inv = await createInvite(t, ANA, a.accountId, a.desk.id, "member");
    for (const actor of [BEN, DEE, CY, null]) expect(await codeOf(revokeInvite(t, actor, inv.id)), String(actor)).toBe("AccessDenied");
    const gone = await createInvite(t, ANA, a.accountId, a.desk.id, "member");
    await deleteRow(t, gone.id);
    for (const id of ["not-an-id", "", a.accountId, a.desk.id, gone.id]) expect(await codeOf(revokeInvite(t, ANA, id)), id).toBe("AccessDenied");
    // The invite is still open and usable after the refused revokes.
    expect((await listInvites(t, ANA, a.accountId)).map((l) => l.id)).toEqual([inv.id]);
    expect((await acceptInvite(t, DEE, inv.token)).role).toBe("member");
  });
});

describe("AC15 accountPeople", () => {
  it("members see people sorted by name, names from users, userId when there is no users row", async () => {
    const t = newT();
    const a = await accountA(t);
    await addAccountMember(t, a.accountId, "zed-no-row", "member");
    await t.run(async (ctx) => {
      await ctx.db.insert("users", { subject: ANA, name: "Ana Ortiz" });
      await ctx.db.insert("users", { subject: ADA, name: "Ada Quill", chosen: true });
      await ctx.db.insert("users", { subject: BEN, name: "Zack Ben" });
      await ctx.db.insert("users", { subject: CY, name: "Cy Moore" });
    });
    const expected = [
      { userId: ADA, name: "Ada Quill", role: "admin" },
      { userId: ANA, name: "Ana Ortiz", role: "owner" },
      { userId: BEN, name: "Zack Ben", role: "member" },
      { userId: "zed-no-row", name: "zed-no-row", role: "member" },
    ].sort((x, y) => x.name.localeCompare(y.name));
    for (const actor of [ANA, ADA, BEN]) expect(await accountPeople(t, actor, a.accountId), actor).toEqual(expected);
  });

  it("a person who signed in through desk functions gets their users name; a joiner shows up", async () => {
    const t = newT();
    const a = await accountA(t);
    await asMutation(t, DEE, "desk:joinDemo", {});
    const inv = await createInvite(t, ANA, a.accountId, a.desk.id, "member");
    await acceptInvite(t, DEE, inv.token);
    const people = await accountPeople(t, BEN, a.accountId);
    expect(people.find((p) => p.userId === DEE)).toEqual({ userId: DEE, name: "Dee Park", role: "member" });
    expect(people.map((p) => p.userId).sort()).toEqual([ADA, ANA, BEN, DEE].sort());
    const names = people.map((p) => p.name);
    expect(names).toEqual([...names].sort((x, y) => x.localeCompare(y)));
  });

  it("non-member, other account owner, signed out, malformed and unknown ids get []", async () => {
    const t = newT();
    const a = await accountA(t);
    await createAccount(t, CY, { name: "Other Co", deskName: "HR" });
    for (const actor of [DEE, CY, null]) expect(await accountPeople(t, actor, a.accountId), String(actor)).toEqual([]);
    const gone = await createAccount(t, ANA, { name: "Gone Co", deskName: "Gone" });
    await deleteRow(t, gone.accountId);
    for (const id of ["not-an-id", "", a.desk.id, gone.accountId]) expect(await accountPeople(t, ANA, id), id).toEqual([]);
  });
});
