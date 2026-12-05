// R-Tier 1. Desk admin for the Settings page. Same identity rules as desk.ts: identity only from ctx.auth, fail closed.
// Contract:
// A1 setRole(userId, role) lets an owner of the CURRENT demo desk make another member an "owner" or a "member".
//    Signed out, non-members, plain members: AccessDenied. Target not a member of that desk: NotFound. userId longer than 200: AccessDenied.
//    The last owner can never be demoted (Conflict), including an owner demoting themself. A change that changes nothing returns null and writes nothing.
//    ws.ownerId is not changed (it records who opened the desk).
// A2 renameDesk(name) lets an owner of the current demo desk rename it. Name is NFC normalized, control and format characters
//    (zero-width, direction overrides) and < > removed, then trimmed; 1 to 60 characters after cleaning and at least one letter or digit (else AccessDenied). Plain members, non-members, signed out: AccessDenied. Returns { name }.
// A3 Neither function touches meetings, proposals, items, invites or events, and neither works on an archived desk (the current demo desk only).
// A4 deskPeople() returns, for a member of the current demo desk, [{ userId, name, role, you }] sorted owners first then by name; else [].
//    It returns no email, no counts and no scores about any person. userId is the sign-in subject, which desk:listMembers already shares with members;
//    a member with no stored name shows as "Teammate", never as the subject.
// Owner power everywhere (including desk:addMember) comes from the members role, not ws.ownerId.
import { mutation, query, type QueryCtx } from "./_generated/server";
import { v } from "convex/values";
import { fail, who, whoMaybe } from "./lib/access";

export const currentDemo = (ctx: QueryCtx) => ctx.db.query("workspaces").withIndex("by_demo", (q) => q.eq("demo", true)).first();

/** The current demo desk and the caller's members row there, or AccessDenied unless the caller is an owner of it. */
export async function ownerOfCurrent(ctx: QueryCtx) {
  const me = await who(ctx);
  const ws = await currentDemo(ctx);
  if (!ws) return fail("AccessDenied");
  const row = await ctx.db.query("members").withIndex("by_ws_user", (q) => q.eq("workspaceId", ws._id).eq("userId", me)).first();
  if (!row || row.role !== "owner") return fail("AccessDenied");
  return { me, ws };
}

export const setRole = mutation({
  args: { userId: v.string(), role: v.union(v.literal("owner"), v.literal("member")) },
  handler: async (ctx, { userId, role }) => {
    const { ws } = await ownerOfCurrent(ctx);
    if (userId.length > 200) return fail("AccessDenied");
    const target = await ctx.db.query("members").withIndex("by_ws_user", (q) => q.eq("workspaceId", ws._id).eq("userId", userId)).first();
    if (!target) return fail("NotFound");
    if (target.role === role) return null;
    if (role === "member") {
      const all = await ctx.db.query("members").withIndex("by_ws_user", (q) => q.eq("workspaceId", ws._id)).collect();
      if (all.filter((m) => m.role === "owner").length <= 1) return fail("Conflict"); // never leave a desk with no owner
    }
    await ctx.db.patch(target._id, { role });
    return null;
  },
});

export const renameDesk = mutation({
  args: { name: v.string() },
  handler: async (ctx, { name }) => {
    const { ws } = await ownerOfCurrent(ctx);
    const clean = name.normalize("NFC").replace(/[\p{Cc}\p{Cf}\u2028\u2029<>]/gu, "").trim();
    if (clean.length < 1 || clean.length > 60 || !/[\p{L}\p{N}]/u.test(clean)) return fail("AccessDenied");
    if (clean !== ws.name) await ctx.db.patch(ws._id, { name: clean });
    return { name: clean };
  },
});

export const deskPeople = query({
  args: {},
  handler: async (ctx) => {
    const me = await whoMaybe(ctx);
    if (!me) return [];
    const ws = await currentDemo(ctx);
    if (!ws) return [];
    const rows = await ctx.db.query("members").withIndex("by_ws_user", (q) => q.eq("workspaceId", ws._id)).collect();
    if (!rows.some((m) => m.userId === me)) return [];
    const out = await Promise.all(rows.map(async (m) => {
      const u = await ctx.db.query("users").withIndex("by_subject", (q) => q.eq("subject", m.userId)).first();
      return { userId: m.userId, name: u?.name ?? "Teammate", role: m.role, you: m.userId === me };
    }));
    return out.sort((a, b) => (a.role === b.role ? a.name.localeCompare(b.name) : a.role === "owner" ? -1 : 1));
  },
});
