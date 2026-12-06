// R-Tier 1. Company accounts (SaaS task F1, part 1). A company account sits above desks (workspaces): every desk made through
// this file belongs to one account, and only that account's members can ever reach it. Same identity rules as desk.ts:
// identity only from ctx.auth, fail closed. Part 1 is additive: the demo desk and desks made before accounts (no accountId)
// behave exactly as before, and nothing in the app calls these functions yet. Part 2 moves sign-in onto them.
// Contract:
// AC1 createAccount({ name, deskName, region? }) makes a company account and its first desk for the signed-in caller.
//     Signed out: AccessDenied. name and deskName are cleaned like admin:renameDesk (NFC, control, format and < > characters
//     removed, trimmed) and must be 1 to 60 characters with at least one letter or digit, else Invalid. region is "us" or "eu"
//     (the validator refuses anything else) and defaults to "us". The caller becomes the account's "owner" and the desk's
//     "owner". A caller may own at most MAX_OWNED_ACCOUNTS accounts: one more is RateLimited.
//     Returns { accountId, name, region, role: "owner", desk: { id, name, ownerId } }.
// AC2 myAccounts() returns the accounts the caller is a member of: [{ id, name, region, role }] sorted by name. Signed out: [].
// AC3 accountDesks({ accountId }) returns, for a member of that account, the account's desks the caller is a member of,
//     not archived: [{ id, name, role }] sorted by name. A non-member, a malformed id or an unknown account: [] (no leak).
// AC4 createDesk({ accountId, name }) lets an account "owner" or "admin" add a desk; the caller becomes its desk "owner".
//     A plain account member, a non-member, a malformed or unknown id, or signed out: AccessDenied (one answer, no leak).
//     name is cleaned as in AC1, else Invalid. An account may hold at most MAX_DESKS_PER_ACCOUNT desks: one more is RateLimited.
//     Returns { id, name, ownerId }.
// AC5 Isolation (convex/lib/access.ts isMember): a desk with an accountId counts the caller as a member only when the caller
//     has BOTH a members row for that desk AND an accountMembers row for that account. So every desk function (listItems,
//     saveMeeting, getItem, listEvents, boardShareable, ...) treats anyone outside the account as a non-member, even if a
//     members row for the desk exists.
// AC6 Desks without an accountId (the demo desk and older desks) behave exactly as before; every existing test still passes.
// AC7 desk:addMember on a desk with an accountId only adds a user who is already a member of that account; anyone else is
//     AccessDenied, and nothing is written.
// AC8 An account's region is set once at creation; no function changes it.
// AC9 accountMembers roles are "owner", "admin" or "member". These functions never store an email, a score or a note.
// Part 2 (company screens, behind NEXT_PUBLIC_COMPANIES):
// AC10 Every desk made by createAccount or createDesk carries the account's name as its `company` (so documents print it and
//      the company ask never shows). A desk keeps that value if the account is later renamed (no rename function exists yet).
// AC11 createAccountInvite({ accountId, deskId, role }) lets an account "owner" or "admin" make a single-use join link for one
//      desk of that account. role is "member" or "admin" (the validator refuses anything else); only an account "owner" may make
//      an "admin" invite. A plain member, a non-member, signed out, a malformed or unknown id, a desk of another account or
//      without an account, an archived desk, or a desk the caller is not a member of (so nobody, admins included, can invite
//      themselves into a desk they were never added to): AccessDenied (one answer, nothing written). An account may hold at most
//      MAX_OPEN_ACCOUNT_INVITES open invites (not used, not revoked, not expired): one more is RateLimited.
//      Returns { id, token }. token matches /^acc_[A-Za-z0-9_-]{43}$/; only its SHA-256 (hex) is stored. Expires
//      ACCOUNT_INVITE_DAYS days after creation. No email, name or note is stored.
// AC12 acceptAccountInvite({ token }): signed out is AccessDenied. A malformed, unknown, used, revoked or expired token, or one
//      whose desk is archived or whose account is gone: NotFound (one answer, nothing written). Otherwise the caller joins the
//      account with the invite's role (never a demotion: an owner or admin keeps their role, a member invited as admin becomes
//      admin) and the invite's desk as a desk "member" (an existing desk role is kept). The invite is then used: a second
//      accept, by anyone, is NotFound. Returns { accountId, deskId, role } where role is the caller's account role after joining.
// AC13 listAccountInvites({ accountId }) returns, for an account owner or admin, the open invites newest first:
//      [{ id, role, deskId, deskName, createdAt, expiresAt }], only for desks the caller is a member of. Never the token or its
//      hash. Anyone else: [].
// AC14 revokeAccountInvite({ inviteId }) lets an owner or admin of the invite's account close an open invite; it can never be
//      accepted after. Anyone else, a malformed or unknown id: AccessDenied. Revoking a closed invite is a no-op. Returns null.
// AC15 accountPeople({ accountId }) returns, for any member of the account, [{ userId, name, role }] sorted by name, where name
//      is the users table name, or the userId when there is none. Anyone else, a malformed or unknown id: [].
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { fail, loadMaybe, who, whoMaybe } from "./lib/access";
import { hashInviteToken } from "../src/lib/team/invite";

export const MAX_OWNED_ACCOUNTS = 5;
export const MAX_DESKS_PER_ACCOUNT = 50;
export const MAX_OPEN_ACCOUNT_INVITES = 20;
export const ACCOUNT_INVITE_DAYS = 7;
const ACCOUNT_TOKEN = /^acc_[A-Za-z0-9_-]{43}$/;
const DAY = 24 * 60 * 60 * 1000;
const RANK = { member: 0, admin: 1, owner: 2 } as const;
const region = v.union(v.literal("us"), v.literal("eu"));
const now = () => new Date().toISOString();
const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name);

/** AC1 cleaning, the same rule as admin:renameDesk. Null when the result is unusable. */
export function cleanName(raw: string): string | null {
  const clean = raw.normalize("NFC").replace(/[\p{Cc}\p{Cf}\u2028\u2029<>]/gu, "").trim();
  return clean.length >= 1 && clean.length <= 60 && /[\p{L}\p{N}]/u.test(clean) ? clean : null;
}

/** The caller's row in an account, or null (malformed, unknown or not a member: one answer). */
async function accountRow(ctx: QueryCtx, me: string, raw: string): Promise<{ acc: Doc<"accounts">; row: Doc<"accountMembers"> } | null> {
  const acc = await loadMaybe(ctx, "accounts", raw);
  if (!acc) return null;
  const row = await ctx.db.query("accountMembers").withIndex("by_account_user", (q) => q.eq("accountId", acc._id).eq("userId", me)).first();
  return row ? { acc, row } : null;
}

async function addDesk(ctx: MutationCtx, me: string, accountId: Id<"accounts">, name: string, company: string) {
  // AC10: the desk prints the company's name on documents, so the one-time company ask never shows.
  const id = await ctx.db.insert("workspaces", { name, ownerId: me, accountId, company });
  await ctx.db.insert("members", { workspaceId: id, userId: me, role: "owner" });
  return { id: id as string, name, ownerId: me };
}

/** Keeps the users table name current, so people lists show names (same rule as desk.ts upsertUser). */
async function rememberName(ctx: MutationCtx, me: string) {
  const ident = await ctx.auth.getUserIdentity();
  const name = (typeof ident?.name === "string" && ident.name.trim()) || me;
  const u = await ctx.db.query("users").withIndex("by_subject", (q) => q.eq("subject", me)).first();
  if (!u) await ctx.db.insert("users", { subject: me, name: name.slice(0, 80) });
  else if (u.name !== name && name !== me && !u.chosen) await ctx.db.patch(u._id, { name: name.slice(0, 80) });
}

const onDesk = async (ctx: QueryCtx, me: string, deskId: Id<"workspaces">) =>
  (await ctx.db.query("members").withIndex("by_ws_user", (q) => q.eq("workspaceId", deskId).eq("userId", me)).first()) !== null;
const managers = (row: Doc<"accountMembers">) => row.role === "owner" || row.role === "admin";
const isOpen = (i: Doc<"accountInvites">, now: number) => i.usedAt === undefined && i.revokedAt === undefined && i.expiresAt > now;

function newAccountToken(): string {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return `acc_${btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;
}

export const createAccount = mutation({
  args: { name: v.string(), deskName: v.string(), region: v.optional(region) },
  handler: async (ctx, a) => {
    const me = await who(ctx);
    const name = cleanName(a.name);
    const deskName = cleanName(a.deskName);
    if (!name || !deskName) return fail("Invalid");
    const owned = await ctx.db.query("accounts").withIndex("by_owner", (q) => q.eq("ownerId", me)).take(MAX_OWNED_ACCOUNTS + 1);
    if (owned.length >= MAX_OWNED_ACCOUNTS) return fail("RateLimited");
    const r = a.region ?? "us";
    const accountId = await ctx.db.insert("accounts", { name, ownerId: me, region: r, createdAt: now() });
    await ctx.db.insert("accountMembers", { accountId, userId: me, role: "owner" });
    await rememberName(ctx, me);
    const desk = await addDesk(ctx, me, accountId, deskName, name);
    return { accountId: accountId as string, name, region: r, role: "owner" as const, desk };
  },
});

export const myAccounts = query({
  args: {},
  handler: async (ctx) => {
    const me = await whoMaybe(ctx);
    if (!me) return [];
    const rows = await ctx.db.query("accountMembers").withIndex("by_user", (q) => q.eq("userId", me)).take(200);
    const out: { id: string; name: string; region: "us" | "eu"; role: Doc<"accountMembers">["role"] }[] = [];
    for (const r of rows) {
      const acc = await ctx.db.get(r.accountId);
      if (acc) out.push({ id: acc._id as string, name: acc.name, region: acc.region, role: r.role });
    }
    return out.sort(byName);
  },
});

export const accountDesks = query({
  args: { accountId: v.string() },
  handler: async (ctx, { accountId }) => {
    const me = await whoMaybe(ctx);
    if (!me) return [];
    const found = await accountRow(ctx, me, accountId);
    if (!found) return [];
    const desks = await ctx.db.query("workspaces").withIndex("by_account", (q) => q.eq("accountId", found.acc._id)).take(MAX_DESKS_PER_ACCOUNT + 50);
    const out: { id: string; name: string; role: "owner" | "member" }[] = [];
    for (const w of desks) {
      if (w.archivedAt !== undefined) continue;
      const m = await ctx.db.query("members").withIndex("by_ws_user", (q) => q.eq("workspaceId", w._id).eq("userId", me)).first();
      if (m) out.push({ id: w._id as string, name: w.name, role: m.role });
    }
    return out.sort(byName);
  },
});

export const createDesk = mutation({
  args: { accountId: v.string(), name: v.string() },
  handler: async (ctx, a) => {
    const me = await who(ctx);
    const found = await accountRow(ctx, me, a.accountId);
    if (!found || (found.row.role !== "owner" && found.row.role !== "admin")) return fail("AccessDenied");
    const name = cleanName(a.name);
    if (!name) return fail("Invalid");
    const desks = await ctx.db.query("workspaces").withIndex("by_account", (q) => q.eq("accountId", found.acc._id)).take(MAX_DESKS_PER_ACCOUNT + 1);
    if (desks.length >= MAX_DESKS_PER_ACCOUNT) return fail("RateLimited");
    return addDesk(ctx, me, found.acc._id, name, found.acc.name);
  },
});

export const createAccountInvite = mutation({
  args: { accountId: v.string(), deskId: v.string(), role: v.union(v.literal("member"), v.literal("admin")) },
  handler: async (ctx, a) => {
    const me = await who(ctx);
    const found = await accountRow(ctx, me, a.accountId);
    if (!found || !managers(found.row) || (a.role === "admin" && found.row.role !== "owner")) return fail("AccessDenied");
    const ws = await loadMaybe(ctx, "workspaces", a.deskId);
    if (!ws || ws.accountId !== found.acc._id || ws.archivedAt !== undefined) return fail("AccessDenied");
    if (!(await onDesk(ctx, me, ws._id))) return fail("AccessDenied");
    const now = Date.now();
    const all = await ctx.db.query("accountInvites").withIndex("by_account", (q) => q.eq("accountId", found.acc._id)).collect();
    if (all.filter((i) => isOpen(i, now)).length >= MAX_OPEN_ACCOUNT_INVITES) return fail("RateLimited");
    const token = newAccountToken();
    const id = await ctx.db.insert("accountInvites", {
      accountId: found.acc._id, deskId: ws._id, role: a.role, tokenHash: await hashInviteToken(token), createdBy: me,
      createdAt: now, expiresAt: now + ACCOUNT_INVITE_DAYS * DAY,
    });
    return { id: id as string, token };
  },
});

export const acceptAccountInvite = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const me = await who(ctx);
    if (!ACCOUNT_TOKEN.test(token)) return fail("NotFound");
    const tokenHash = await hashInviteToken(token);
    const inv = await ctx.db.query("accountInvites").withIndex("by_hash", (q) => q.eq("tokenHash", tokenHash)).first();
    const now = Date.now();
    if (!inv || !isOpen(inv, now)) return fail("NotFound");
    const acc = await ctx.db.get(inv.accountId);
    const ws = await ctx.db.get(inv.deskId);
    if (!acc || !ws || ws.archivedAt !== undefined || ws.accountId !== acc._id) return fail("NotFound");
    // AC12: never a demotion, in the account or on the desk.
    const row = await ctx.db.query("accountMembers").withIndex("by_account_user", (q) => q.eq("accountId", acc._id).eq("userId", me)).first();
    let role: Doc<"accountMembers">["role"] = inv.role;
    if (!row) await ctx.db.insert("accountMembers", { accountId: acc._id, userId: me, role });
    else if (RANK[inv.role] > RANK[row.role]) await ctx.db.patch(row._id, { role });
    else role = row.role;
    const m = await ctx.db.query("members").withIndex("by_ws_user", (q) => q.eq("workspaceId", ws._id).eq("userId", me)).first();
    if (!m) await ctx.db.insert("members", { workspaceId: ws._id, userId: me, role: "member" });
    await ctx.db.patch(inv._id, { usedBy: me, usedAt: now });
    await rememberName(ctx, me);
    return { accountId: acc._id as string, deskId: ws._id as string, role };
  },
});

export const listAccountInvites = query({
  args: { accountId: v.string() },
  handler: async (ctx, { accountId }) => {
    const me = await whoMaybe(ctx);
    if (!me) return [];
    const found = await accountRow(ctx, me, accountId);
    if (!found || !managers(found.row)) return [];
    const now = Date.now();
    const open = (await ctx.db.query("accountInvites").withIndex("by_account", (q) => q.eq("accountId", found.acc._id)).collect())
      .filter((i) => isOpen(i, now))
      .sort((x, y) => y.createdAt - x.createdAt || (y._creationTime - x._creationTime));
    const out: { id: string; role: "member" | "admin"; deskId: string; deskName: string; createdAt: number; expiresAt: number }[] = [];
    for (const i of open) {
      if (!(await onDesk(ctx, me, i.deskId))) continue;
      const ws = await ctx.db.get(i.deskId);
      out.push({ id: i._id as string, role: i.role, deskId: i.deskId as string, deskName: ws?.name ?? "", createdAt: i.createdAt, expiresAt: i.expiresAt });
    }
    return out;
  },
});

export const revokeAccountInvite = mutation({
  args: { inviteId: v.string() },
  handler: async (ctx, { inviteId }) => {
    const me = await who(ctx);
    const inv = await loadMaybe(ctx, "accountInvites", inviteId);
    if (!inv) return fail("AccessDenied");
    const found = await accountRow(ctx, me, inv.accountId as string);
    if (!found || !managers(found.row)) return fail("AccessDenied");
    if (inv.usedAt === undefined && inv.revokedAt === undefined) await ctx.db.patch(inv._id, { revokedAt: Date.now() });
    return null;
  },
});

export const accountPeople = query({
  args: { accountId: v.string() },
  handler: async (ctx, { accountId }) => {
    const me = await whoMaybe(ctx);
    if (!me) return [];
    const found = await accountRow(ctx, me, accountId);
    if (!found) return [];
    const rows = await ctx.db.query("accountMembers").withIndex("by_account_user", (q) => q.eq("accountId", found.acc._id)).take(1000);
    const out: { userId: string; name: string; role: Doc<"accountMembers">["role"] }[] = [];
    for (const r of rows) {
      const u = await ctx.db.query("users").withIndex("by_subject", (q) => q.eq("subject", r.userId)).first();
      out.push({ userId: r.userId, name: u?.name ?? r.userId, role: r.role });
    }
    return out.sort(byName);
  },
});
