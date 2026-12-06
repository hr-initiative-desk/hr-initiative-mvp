// R-Tier 1. The sealed lane on Convex. Convex has no row level security, so every function in desk.ts reads and writes
// through these helpers. Identity comes only from ctx.auth (the Clerk JWT subject). Every helper fails closed.
import { ConvexError } from "convex/values";
import type { QueryCtx } from "../_generated/server";
import type { Doc, Id, TableNames } from "../_generated/dataModel";

export type Code = "AccessDenied" | "NotFound" | "Conflict" | "Invalid" | "RateLimited";
export const fail = (code: Code): never => { throw new ConvexError({ code }); };

/** The signed-in subject, or null. */
export async function whoMaybe(ctx: QueryCtx): Promise<string | null> {
  const id = await ctx.auth.getUserIdentity();
  return id?.subject ?? null;
}

/** The signed-in subject; AccessDenied when signed out. */
export async function who(ctx: QueryCtx): Promise<string> {
  return (await whoMaybe(ctx)) ?? fail("AccessDenied");
}

/** Resolve a string id to a row of `table`. Malformed ids, ids from another table and missing rows are all NotFound. */
export async function load<T extends TableNames>(ctx: QueryCtx, table: T, raw: string): Promise<Doc<T>> {
  const id = ctx.db.normalizeId(table, raw);
  if (!id) return fail("NotFound");
  const row = await ctx.db.get(id);
  return (row as Doc<T> | null) ?? fail("NotFound");
}

/** Like load, but null instead of throwing. */
export async function loadMaybe<T extends TableNames>(ctx: QueryCtx, table: T, raw: string): Promise<Doc<T> | null> {
  const id = ctx.db.normalizeId(table, raw);
  if (!id) return null;
  return (await ctx.db.get(id)) as Doc<T> | null;
}

/** F1 AC5: on a desk that belongs to a company account, a members row counts only while the user is also in that account. */
async function inAccountOf(ctx: QueryCtx, userId: string, workspaceId: Id<"workspaces">): Promise<boolean> {
  const ws = await ctx.db.get(workspaceId);
  if (!ws) return false;
  if (ws.accountId === undefined) return true;
  const am = await ctx.db.query("accountMembers").withIndex("by_account_user", (q) => q.eq("accountId", ws.accountId!).eq("userId", userId)).first();
  return am !== null;
}

/** The caller's members row for a desk, or null. Every role check goes through here so the company rule (AC5) cannot be skipped. */
export async function memberRow(ctx: QueryCtx, userId: string, workspaceId: Id<"workspaces">): Promise<Doc<"members"> | null> {
  const m = await ctx.db.query("members").withIndex("by_ws_user", (q) => q.eq("workspaceId", workspaceId).eq("userId", userId)).first();
  if (!m || !(await inAccountOf(ctx, userId, workspaceId))) return null;
  return m;
}

export async function isMember(ctx: QueryCtx, userId: string, workspaceId: Id<"workspaces">): Promise<boolean> {
  return (await memberRow(ctx, userId, workspaceId)) !== null;
}

/** Every members row of a desk that counts (AC5): on a company desk, only people who are also in the company. */
export async function deskMemberRows(ctx: QueryCtx, workspaceId: Id<"workspaces">, limit?: number): Promise<Doc<"members">[]> {
  const q = ctx.db.query("members").withIndex("by_ws_user", (q) => q.eq("workspaceId", workspaceId));
  const rows = limit === undefined ? await q.collect() : await q.take(limit);
  const ws = await ctx.db.get(workspaceId);
  if (!ws) return [];
  const accountId = ws.accountId;
  if (accountId === undefined) return rows;
  const out: Doc<"members">[] = [];
  for (const m of rows) {
    const am = await ctx.db.query("accountMembers").withIndex("by_account_user", (q) => q.eq("accountId", accountId).eq("userId", m.userId)).first();
    if (am) out.push(m);
  }
  return out;
}

/** The workspace, if the caller is a member. Unknown workspace or non-member: AccessDenied (R1). */
export async function memberWorkspace(ctx: QueryCtx, userId: string, raw: string): Promise<Doc<"workspaces">> {
  const ws = await loadMaybe(ctx, "workspaces", raw);
  if (!ws || !(await isMember(ctx, userId, ws._id))) return fail("AccessDenied");
  return ws;
}

/** R3 and R4: a sealed item is readable only by its creator and users with an accepted invite. */
export async function canRead(ctx: QueryCtx, userId: string, item: Doc<"items">): Promise<boolean> {
  if (!(await isMember(ctx, userId, item.workspaceId))) return false;
  if (!item.sealed || item.createdBy === userId) return true;
  const inv = await ctx.db.query("invites").withIndex("by_item_user", (q) => q.eq("itemId", item._id).eq("userId", userId)).first();
  return inv !== null && inv.acceptedAt !== null;
}

/** An item the caller can read; anything else is NotFound so existence never leaks. */
export async function readableItem(ctx: QueryCtx, userId: string, raw: string): Promise<Doc<"items">> {
  const item = await load(ctx, "items", raw);
  if (!(await canRead(ctx, userId, item))) return fail("NotFound");
  return item;
}
