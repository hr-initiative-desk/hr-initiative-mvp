// Live room invites ("join the room"), R-Tier 1. Contract:
// R1 Only a signed-in member of the team desk can send, and only to other members of that desk. Anyone else: AccessDenied.
// R2 1 to 20 people per send, never yourself, no duplicates; a scheduled start is between 5 minutes ago and 60 days ahead. Otherwise Invalid.
// R3 At most CALLS_PER_HOUR invites sent per person per hour (RateLimited), so the feature cannot be used to spam a teammate.
// R3b At most OPEN_PER_PERSON open invites per recipient from everyone, and asking the same person again refreshes one invite.
// R4 A person reads only open invites sent to them on the current desk, from senders still on it; answering someone else's is NotFound.
// R5 An invite carries the sender's display name and times only. No notes, no card, nothing sealed.
// The room itself is the one LiveKit room of the team desk (desk:roomAccess), so an invite needs no room id.
import { mutation, query, type QueryCtx } from "./_generated/server";
import { v } from "convex/values";
import { fail, isMember, load, who, whoMaybe } from "./lib/access";

export const CALLS_PER_HOUR = 30;
/** Open invites one person can be holding from everyone at once; more is spam, whoever sends it. */
export const OPEN_PER_PERSON = 10;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const MAX_TO = 20;

const teamDesk = (ctx: QueryCtx) => ctx.db.query("workspaces").withIndex("by_demo", (q) => q.eq("demo", true)).first();
/** Past its showing window (the same windows the client uses): nobody can see it to answer it, so it no longer counts as open. */
export const stale = (r: { at: number; startsAt: number | null }, now: number) => (r.startsAt === null ? r.at < now - 2 * HOUR : r.startsAt < now - HOUR);
/** Open invites one sender can have waiting with one person. */
const PER_PAIR = 2;
const openTo = (ctx: QueryCtx, to: string) => ctx.db.query("roomCalls").withIndex("by_to_open_at", (q) => q.eq("to", to).eq("answeredAt", null));

export const invite = mutation({
  args: { to: v.array(v.string()), startsAt: v.optional(v.union(v.number(), v.null())) },
  handler: async (ctx, { to, startsAt = null }) => {
    const me = await who(ctx);
    if (!to.length || to.length > MAX_TO || to.some((id) => id.length > 200)) return fail("Invalid");
    const ws = await teamDesk(ctx);
    if (!ws || !(await isMember(ctx, me, ws._id))) return fail("AccessDenied");
    const ids = [...new Set(to)];
    if (ids.length !== to.length || ids.includes(me)) return fail("Invalid");
    const now = Date.now();
    if (startsAt !== null && (!Number.isFinite(startsAt) || startsAt < now - 5 * 60_000 || startsAt > now + 60 * DAY)) return fail("Invalid");
    // The rate limit comes before any check on the people, so nobody can probe ids without limit.
    // Counted from the audit log, so a resend (which refreshes a row rather than adding one) counts too.
    const recent = (await ctx.db.query("auditLog").withIndex("by_actor_at", (q) => q.eq("actor", me).gte("at", now - HOUR)).collect())
      .filter((r) => r.action === "room.invite").reduce((n, r) => n + (Number(r.ref) || 0), 0);
    if (recent + ids.length > CALLS_PER_HOUR) return fail("RateLimited");
    for (const id of ids) if (!(await isMember(ctx, id, ws._id))) return fail("Invalid");
    const fromName = ((await ctx.db.query("users").withIndex("by_subject", (q) => q.eq("subject", me)).first())?.name ?? "").slice(0, 120) || "A teammate";
    for (const id of ids) {
      // Invites past their window are closed here, so stale ones can never fill a person's cap.
      const all = await openTo(ctx, id).take(50);
      for (const r of all) if (stale(r, now)) await ctx.db.patch(r._id, { answeredAt: now });
      const open = all.filter((r) => !stale(r, now));
      // Asking the same person again for the same start refreshes the one invite instead of stacking another.
      const same = open.find((r) => r.from === me && r.workspaceId === ws._id && r.startsAt === startsAt);
      if (same) { if (same.at < now - 60_000) await ctx.db.patch(same._id, { at: now, fromName }); continue; }
      if (open.length >= OPEN_PER_PERSON || open.filter((r) => r.from === me).length >= PER_PAIR) return fail("RateLimited");
      await ctx.db.insert("roomCalls", { workspaceId: ws._id, from: me, fromName, to: id, at: now, startsAt, answeredAt: null });
    }
    await ctx.db.insert("auditLog", { workspaceId: ws._id, actor: me, action: "room.invite", ref: String(ids.length), at: now });
    return { sent: ids.length };
  },
});

/** Open invites for me on the current team desk, from people still on it. The client decides which are showing now (it has a
 *  clock; a cached Convex query does not re-run as time passes), so this returns every open one, newest first, at most 20. */
export const mine = query({
  args: {},
  handler: async (ctx) => {
    const me = await whoMaybe(ctx);
    if (!me) return [];
    const ws = await teamDesk(ctx);
    if (!ws || !(await isMember(ctx, me, ws._id))) return [];
    const now = Date.now();
    const rows = (await openTo(ctx, me).order("desc").take(50)).filter((r) => !stale(r, now));
    const out = [];
    for (const r of rows) {
      if (r.workspaceId !== ws._id || !(await isMember(ctx, r.from, ws._id))) continue;
      out.push({ id: String(r._id), from: r.fromName, at: r.at, startsAt: r.startsAt });
      if (out.length === 20) break;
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
