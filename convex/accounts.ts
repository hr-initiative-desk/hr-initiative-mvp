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
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { fail, loadMaybe, who, whoMaybe } from "./lib/access";

export const MAX_OWNED_ACCOUNTS = 5;
export const MAX_DESKS_PER_ACCOUNT = 50;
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

async function addDesk(ctx: MutationCtx, me: string, accountId: Id<"accounts">, name: string) {
  const id = await ctx.db.insert("workspaces", { name, ownerId: me, accountId });
  await ctx.db.insert("members", { workspaceId: id, userId: me, role: "owner" });
  return { id: id as string, name, ownerId: me };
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
    const desk = await addDesk(ctx, me, accountId, deskName);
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
    return addDesk(ctx, me, found.acc._id, name);
  },
});
