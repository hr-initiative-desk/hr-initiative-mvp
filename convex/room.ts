// Live room invites ("join the room"), R-Tier 1. Contract:
// R1 Only a signed-in member of the team desk can send, and only to other members of that desk. Anyone else: AccessDenied.
// R2 1 to 20 people per send, never yourself, no duplicates; a scheduled start is between 5 minutes ago and 60 days ahead. Otherwise Invalid.
// R3 At most CALLS_PER_HOUR invites sent per person per hour (RateLimited), so the feature cannot be used to spam a teammate.
// R4 A person reads only invites sent to them, and only while they are still a member; answering someone else's invite is NotFound.
// R5 An invite carries the sender's display name and times only. No notes, no card, nothing sealed.
// The room itself is the one LiveKit room of the team desk (desk:roomAccess), so an invite needs no room id.
import { mutation, query, type QueryCtx } from "./_generated/server";
import { v } from "convex/values";
import { fail, isMember, load, who, whoMaybe } from "./lib/access";

export const CALLS_PER_HOUR = 30;
const HOUR = 3_600_000;
const MAX_TO = 20;
/** An invite to join now shows for 2 hours; a scheduled one from 24 hours before its start until an hour after it. */
export const NOW_WINDOW = 2 * HOUR;

const teamDesk = (ctx: QueryCtx) => ctx.db.query("workspaces").withIndex("by_demo", (q) => q.eq("demo", true)).first();

export const invite = mutation({
  args: { to: v.array(v.string()), startsAt: v.optional(v.union(v.number(), v.null())) },
  handler: async (ctx, { to, startsAt = null }) => {
    const me = await who(ctx);
    const ws = await teamDesk(ctx);
    if (!ws || !(await isMember(ctx, me, ws._id))) return fail("AccessDenied");
    const ids = [...new Set(to)];
    if (!ids.length || ids.length > MAX_TO || ids.length !== to.length || ids.includes(me)) return fail("Invalid");
    const now = Date.now();
    if (startsAt !== null && (!Number.isFinite(startsAt) || startsAt < now - 5 * 60_000 || startsAt > now + 60 * 24 * HOUR)) return fail("Invalid");
    for (const id of ids) if (id.length > 200 || !(await isMember(ctx, id, ws._id))) return fail("Invalid");
    const recent = await ctx.db.query("roomCalls").withIndex("by_from_at", (q) => q.eq("from", me).gte("at", now - HOUR)).collect();
    if (recent.length + ids.length > CALLS_PER_HOUR) return fail("RateLimited");
    const fromName = ((await ctx.db.query("users").withIndex("by_subject", (q) => q.eq("subject", me)).first())?.name ?? "").slice(0, 120) || "A teammate";
    for (const id of ids) await ctx.db.insert("roomCalls", { workspaceId: ws._id, from: me, fromName, to: id, at: now, startsAt, answeredAt: null });
    await ctx.db.insert("auditLog", { workspaceId: ws._id, actor: me, action: "room.invite", ref: String(ids.length), at: now });
    return { sent: ids.length };
  },
});

/** Invites waiting for me, newest first, at most 5. */
export const mine = query({
  args: {},
  handler: async (ctx) => {
    const me = await whoMaybe(ctx);
    if (!me) return [];
    const now = Date.now();
    const rows = await ctx.db.query("roomCalls").withIndex("by_to_at", (q) => q.eq("to", me).gte("at", now - 60 * 24 * HOUR)).order("desc").take(100);
    const live = rows.filter((r) => r.answeredAt === null && (r.startsAt === null ? r.at > now - NOW_WINDOW : r.startsAt - 24 * HOUR < now && now < r.startsAt + HOUR));
    const out = [];
    for (const r of live) {
      if (!(await isMember(ctx, me, r.workspaceId))) continue;
      out.push({ id: String(r._id), from: r.fromName, at: r.at, startsAt: r.startsAt });
      if (out.length === 5) break;
    }
    return out;
  },
});

/** Join or Later: either way the invite is answered and stops showing everywhere. */
export const answer = mutation({
  args: { id: v.string() },
  handler: async (ctx, { id }) => {
    const me = await who(ctx);
    const row = await load(ctx, "roomCalls", id);
    if (row.to !== me) return fail("NotFound");
    if (row.answeredAt === null) await ctx.db.patch(row._id, { answeredAt: Date.now() });
    return null;
  },
});
