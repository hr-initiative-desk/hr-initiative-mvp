// R-Tier 1. Demo desk controls on Convex. Same identity rules as desk.ts: identity only from ctx.auth, fail closed.
// Contract:
// D1 currentDesk (query) returns { workspaceId, name, role, generation } (generation: 0 for the first desk, +1 per reset) for the current shared demo desk when the caller is a member of it, else null.
//    Signed out: null. It never returns another workspace's id to a non-member.
// D2 resetDesk (mutation) is for owners of the current demo desk only (members row with role "owner"). Signed out, non-members and plain members: AccessDenied.
//    It never deletes anything. It archives the current desk (demo cleared, archivedAt set, replacedBy set to the new desk) and creates a new
//    empty demo desk with the same name, ownerId and the same members with the same roles. Meetings, proposals, items, invites and events of the
//    old desk stay exactly as they were, and every desk.ts rule still holds for them (members can still read them; sealed stays sealed).
//    The new desk holds no meetings, proposals, items, invites or events.
//    Returns { workspaceId } of the new desk. args.expected is required: when it is not the current demo desk the reset throws Conflict and changes nothing,
//    so two owners pressing Reset at once make one new desk, not two. Owner check comes first, so a non-owner learns nothing from the error.
//    desk:saveMeeting on an archived desk throws Conflict, so a client that has not followed the reset yet saves nothing there.
// D3 After a reset, desk:joinDemo for an existing member returns the new desk; for a brand new user it adds them to the new desk as a member.
// D4 roomAccess and every desk.ts function keep working for the new desk with no other change.
import { mutation, query, type QueryCtx } from "./_generated/server";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { fail, whoMaybe, who } from "./lib/access";

const currentDemo = (ctx: QueryCtx) => ctx.db.query("workspaces").withIndex("by_demo", (q) => q.eq("demo", true)).first();
const membership = (ctx: QueryCtx, wsId: Id<"workspaces">, userId: string) =>
  ctx.db.query("members").withIndex("by_ws_user", (q) => q.eq("workspaceId", wsId).eq("userId", userId)).first();

export const currentDesk = query({
  args: {},
  handler: async (ctx) => {
    const me = await whoMaybe(ctx);
    if (!me) return null;
    const ws = await currentDemo(ctx);
    if (!ws) return null;
    const m = await membership(ctx, ws._id, me);
    if (!m) return null;
    return { workspaceId: ws._id as string, name: ws.name, role: m.role, generation: ws.generation ?? 0 };
  },
});

export const resetDesk = mutation({
  args: { expected: v.string() },
  handler: async (ctx, { expected }) => {
    const me = await who(ctx);
    const ws = await currentDemo(ctx);
    if (!ws) return fail("AccessDenied");
    const m = await membership(ctx, ws._id, me);
    if (!m || m.role !== "owner") return fail("AccessDenied");
    // Two owners pressing Reset at once: the second sees a new current desk and changes nothing.
    if (expected !== (ws._id as string)) return fail("Conflict");
    const id = await ctx.db.insert("workspaces", { name: ws.name, ownerId: ws.ownerId, demo: true, generation: (ws.generation ?? 0) + 1, ...(ws.company ? { company: ws.company } : {}) });
    const members = await ctx.db.query("members").withIndex("by_ws_user", (q) => q.eq("workspaceId", ws._id)).collect();
    for (const row of members) await ctx.db.insert("members", { workspaceId: id, userId: row.userId, role: row.role });
    // Archive, never delete: the old desk and everything on it stay readable under the same rules.
    await ctx.db.patch(ws._id, { demo: false, archivedAt: new Date().toISOString(), replacedBy: id });
    return { workspaceId: id as string };
  },
});
