// Live room invites ("join the room"), R-Tier 1. Contract:
// R1 Only a signed-in member of the team desk can send, and only to other members of that desk. Anyone else: AccessDenied.
// R2 1 to 20 people per send, never yourself, no duplicates; a scheduled start is between 5 minutes ago and 60 days ahead. Otherwise Invalid.
// R3 At most CALLS_PER_HOUR invites sent per person per hour (RateLimited), so the feature cannot be used to spam a teammate.
// R3b At most OPEN_PER_PERSON open invites per recipient from everyone, and asking the same person again refreshes one invite.
// R4 A person reads only open invites sent to them on the current desk, from senders still on it; answering someone else's is NotFound.
// R5 An invite carries the sender's display name and times only. No notes, no card, nothing sealed.
// R6 Email (optional per send): only to recipients whose verified sign-in email room:hello recorded and who have not turned it off
//    from the email's link; only for a new invite (a refresh sends nothing); at most one email per person per EMAIL_GAP and
//    EMAILS_PER_DAY a day, from everyone (the in-app invite still goes past those). Without RESEND_API_KEY on Convex it is a dry run.
//    Sent with the same Convex settings as the Monday brief (RESEND_API_KEY, BRIEF_FROM, SITE_URL). Each email writes an auditLog
//    row ("room.email", ref "queued") with no address or name.
// The room itself is the one LiveKit room of the team desk (desk:roomAccess), so an invite needs no room id.
import { internalAction, mutation, query, type QueryCtx } from "./_generated/server";
import { makeFunctionReference } from "convex/server";
import { buildInviteEmail, ROOM_TOKEN } from "../src/lib/room/inviteEmail";
import { site } from "./briefMail";
import { v } from "convex/values";
import { fail, isMember, load, who, whoMaybe } from "./lib/access";

export const CALLS_PER_HOUR = 30;
export const EMAIL_GAP = 15 * 60_000;
export const EMAILS_PER_DAY = 5;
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
  args: { to: v.array(v.string()), startsAt: v.optional(v.union(v.number(), v.null())), email: v.optional(v.boolean()), tz: v.optional(v.string()) },
  handler: async (ctx, { to, startsAt = null, email = false, tz }) => {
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
    // Control characters and runs of spaces never reach an email subject.
    const fromName = ((await ctx.db.query("users").withIndex("by_subject", (q) => q.eq("subject", me)).first())?.name ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 60) || "A teammate";
    let emailed = 0;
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
      if (email) {
        const box = await ctx.db.query("roomEmails").withIndex("by_user", (q) => q.eq("userId", id)).first();
        const day = new Date(now).toISOString().slice(0, 10);
        const count = box?.day === day ? (box.dayCount ?? 0) : 0;
        if (box && !box.off && (box.lastEmailAt ?? 0) < now - EMAIL_GAP && count < EMAILS_PER_DAY) {
          await ctx.db.patch(box._id, { lastEmailAt: now, day, dayCount: count + 1 });
          emailed++;
          await ctx.scheduler.runAfter(0, sendEmail, { to: box.email, token: box.token, fromName, startsAt, tz: (tz ?? "").slice(0, 64) });
          await ctx.db.insert("auditLog", { workspaceId: ws._id, actor: me, action: "room.email", ref: "queued", at: now });
        }
      }
    }
    await ctx.db.insert("auditLog", { workspaceId: ws._id, actor: me, action: "room.invite", ref: String(ids.length), at: now });
    return { sent: ids.length, emailed };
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

/** Records where I get room invite emails: my verified sign-in email. Called once a session by the app. */
export const hello = mutation({
  args: {},
  handler: async (ctx) => {
    const ident = await ctx.auth.getUserIdentity();
    if (!ident) return null;
    const email = typeof ident.email === "string" ? ident.email.trim().toLowerCase() : "";
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || ident.emailVerified !== true) return null;
    // Only people on the team desk are kept; nobody else can be invited, so nobody else needs an address on file.
    const ws = await teamDesk(ctx);
    if (!ws || !(await isMember(ctx, ident.subject, ws._id))) return null;
    const row = await ctx.db.query("roomEmails").withIndex("by_user", (q) => q.eq("userId", ident.subject)).first();
    if (!row) await ctx.db.insert("roomEmails", { userId: ident.subject, email, token: newToken(), off: false, updatedAt: Date.now() });
    // A new address starts on (it is a new inbox); the same address keeps its choice.
    else if (row.email !== email) await ctx.db.patch(row._id, { email, token: newToken(), off: false, updatedAt: Date.now() });
    return null;
  },
});

/** The link in the email: turns room invite emails off for whoever holds it, and does nothing else. */
export const unsubscribe = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    if (!ROOM_TOKEN.test(token)) return { ok: false };
    const row = await ctx.db.query("roomEmails").withIndex("by_token", (q) => q.eq("token", token)).first();
    if (!row) return { ok: false };
    if (!row.off) await ctx.db.patch(row._id, { off: true, updatedAt: Date.now() });
    return { ok: true };
  },
});

function newToken(): string {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const DEFAULT_FROM = "HR Initiative Desk <onboarding@resend.dev>";
const sendEmail = makeFunctionReference<"action", { to: string; token: string; fromName: string; startsAt: number | null; tz: string }>("room:deliver");

export const deliver = internalAction({
  args: { to: v.string(), token: v.string(), fromName: v.string(), startsAt: v.union(v.number(), v.null()), tz: v.string() },
  handler: async (_ctx, a) => {
    const key = process.env.RESEND_API_KEY;
    if (!key) return { status: "dry_run" as const };
    const m = buildInviteEmail({ fromName: a.fromName, startsAt: a.startsAt, tz: a.tz, site: site(), token: a.token });
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: process.env.BRIEF_FROM || DEFAULT_FROM, to: [a.to], subject: m.subject, html: m.html, text: m.text,
          headers: { "List-Unsubscribe": `<${m.unsubscribe}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } }),
      });
      return { status: res.ok ? ("sent" as const) : ("failed" as const) };
    } catch { return { status: "failed" as const }; }
  },
});
