// R-Tier 1. The weekly Monday brief email. Same identity rules as desk.ts: identity only from ctx.auth, fail closed.
// Contract:
// B1 Only an owner of the current desk can read or change the setup, send one now, or turn it off. Members get
//    { owner: false } from mySetup and AccessDenied from every change. Signed out: AccessDenied (mySetup: { owner: false }).
// B2 Nothing is emailed until an owner saves an address (save turns it on). Recipients are only that one typed address:
//    never a member list, never a card owner, never anything a model wrote. A changed address gets a new unsubscribe token.
//    An address that turned the email off from its own link cannot be switched back on by an owner (Conflict), unless that
//    owner is signed in with that same email. Send now works only while the email is on.
// B3 The email is built by src/lib/brief/email.ts from the desk's items with sealed === false, then the sensitivity net
//    drops anything flagged (E1). Sealed items are never read into the email, even the caller's own.
// B4 The scheduled send runs from the hourly cron (convex/crons.ts): Monday 8 to 11 AM in the saved time zone, once per local
//    Monday (lastWeek), only while enabled, and only while the person who set it up is still an owner of the live desk.
// B5 Without RESEND_API_KEY on the Convex deployment, every send is a dry run: written, logged as dry_run, delivered nowhere.
// B6 sendNow is limited to 3 per hour and 10 per day per desk (RateLimited), checked and reserved in one transaction. Each send writes one briefMailLog row:
//    kind, status, address, card counts, time. Never card text.
// B7 unsubscribe(token) turns the email off for whoever holds the link, and does nothing else. An unknown token answers ok: false.
import { action, internalAction, internalMutation, internalQuery, mutation, query, type QueryCtx } from "./_generated/server";
import { makeFunctionReference } from "convex/server";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { fail, whoMaybe } from "./lib/access";
import { currentDemo } from "./admin";
import { liveDesk } from "./mcp";
import type { Item } from "../src/lib/data/types";
import { buildBriefEmail, cleanEmail, isDue, localNow, localParts, nextMonday } from "../src/lib/brief/email";

export const LIMIT = { perHour: 3, perDay: 10, history: 12, tz: 64 };
export const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const DEFAULT_FROM = "HR Initiative Desk <onboarding@resend.dev>";
export const site = () => (process.env.SITE_URL ?? "https://hr-initiative-mvp.vercel.app").replace(/\/+$/, "");
export const sendingLive = () => typeof process.env.RESEND_API_KEY === "string" && process.env.RESEND_API_KEY.length > 0;

/** Convex seeds crypto in mutations; fine here because this token can only turn the email off (B7). */
function newToken(): string {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function isOwner(ctx: QueryCtx, userId: string, ws: Id<"workspaces">) {
  const row = await ctx.db.query("members").withIndex("by_ws_user", (q) => q.eq("workspaceId", ws).eq("userId", userId)).first();
  return row?.role === "owner";
}

/** B1: the current desk, if `me` is an owner of it. */
export async function ownerDesk(ctx: QueryCtx, me: string | null): Promise<Doc<"workspaces"> | null> {
  if (!me) return null;
  const ws = await currentDemo(ctx);
  return ws && ws.archivedAt === undefined && (await isOwner(ctx, me, ws._id)) ? ws : null;
}

/** The setup row for a desk, following desks that were reset into it. */
async function setupFor(ctx: QueryCtx, ws: Id<"workspaces">): Promise<Doc<"briefMail"> | null> {
  const direct = await ctx.db.query("briefMail").withIndex("by_ws", (q) => q.eq("workspaceId", ws)).first();
  if (direct) return direct;
  for (const row of await ctx.db.query("briefMail").collect()) if ((await liveDesk(ctx, row.workspaceId))?._id === ws) return row;
  return null;
}

/** B3: shared items only, as plain domain objects. */
export async function shareable(ctx: QueryCtx, ws: Id<"workspaces">): Promise<Item[]> {
  const rows = await ctx.db.query("items").withIndex("by_ws", (q) => q.eq("workspaceId", ws)).collect();
  return rows.filter((r) => r.sealed === false).map((r) => ({
    id: r._id, workspaceId: r.workspaceId, createdBy: r.createdBy, proposalId: r.proposalId, title: r.title, detail: r.detail,
    status: r.status, ownerName: r.ownerName, dueDate: r.dueDate, hrFunction: r.hrFunction, sealed: false, sourceQuote: r.sourceQuote,
    project: r.project ?? null,
  }));
}

function compose(ws: Doc<"workspaces">, items: Item[], row: Doc<"briefMail">, at: Date) {
  const l = localParts(at, row.tz, row.offsetMinutes);
  const mail = buildBriefEmail({ items, now: localNow(l), deskName: ws.name, deskUrl: `${site()}/`, unsubscribeUrl: `${site()}/api/brief/unsubscribe?t=${row.token}` });
  return { subject: mail.subject, html: mail.html, text: mail.text, cards: mail.count, held: mail.held, ymd: l.ymd };
}

// ---- Settings ----

export const mySetup = query({
  args: {},
  handler: async (ctx) => {
    const id = await ctx.auth.getUserIdentity();
    const ws = await ownerDesk(ctx, id?.subject ?? null);
    if (!ws) return { owner: false as const };
    const row = await setupFor(ctx, ws._id);
    const logs = (await ctx.db.query("briefMailLog").withIndex("by_ws_at", (q) => q.eq("workspaceId", ws._id)).order("desc").take(LIMIT.history * 3)).filter((g) => g.channel !== "slack").slice(0, LIMIT.history);
    const myEmail = typeof id?.email === "string" ? cleanEmail(id.email) : null;
    return {
      owner: true as const,
      live: sendingLive(),
      myEmail,
      setup: row ? { email: row.email, enabled: row.enabled, tz: row.tz, next: row.enabled ? nextMonday(localParts(new Date(), row.tz, row.offsetMinutes), row.lastWeek) : null } : null,
      history: logs.map((g) => ({ id: g._id, kind: g.kind, status: g.status, email: g.email, cards: g.cards, held: g.held, at: new Date(g.at).toISOString() })),
    };
  },
});

export const save = mutation({
  args: { email: v.string(), tz: v.string(), offsetMinutes: v.number() },
  handler: async (ctx, a) => {
    const ident = await ctx.auth.getUserIdentity();
    const me = ident?.subject ?? null;
    const ws = await ownerDesk(ctx, me);
    if (!ws || !me) return fail("AccessDenied");
    const email = cleanEmail(a.email);
    const tz = a.tz.trim();
    if (!email || tz.length === 0 || tz.length > LIMIT.tz || !/^[A-Za-z0-9_+\-/]+$/.test(tz) || !Number.isInteger(a.offsetMinutes) || Math.abs(a.offsetMinutes) > 840) return fail("Invalid");
    const row = await setupFor(ctx, ws._id);
    const mine = typeof ident?.email === "string" && cleanEmail(ident.email) === email;
    if (row?.optedOut?.includes(email) && !mine) return fail("Conflict");
    const at = new Date().toISOString();
    const optedOut = (row?.optedOut ?? []).filter((x) => x !== email);
    if (row) await ctx.db.patch(row._id, { workspaceId: ws._id, email, enabled: true, tz, offsetMinutes: a.offsetMinutes, setBy: me, updatedAt: at, optedOut, token: row.email === email && !row.optedOut?.includes(email) ? row.token : newToken() });
    else await ctx.db.insert("briefMail", { workspaceId: ws._id, email, enabled: true, tz, offsetMinutes: a.offsetMinutes, token: newToken(), setBy: me, updatedAt: at, lastWeek: null });
    await ctx.db.insert("auditLog", { workspaceId: ws._id, actor: me, action: "briefMail.on", ref: "", at: Date.now() });
    return { email };
  },
});

export const turnOff = mutation({
  args: {},
  handler: async (ctx) => {
    const me = await whoMaybe(ctx);
    const ws = await ownerDesk(ctx, me);
    if (!ws || !me) return fail("AccessDenied");
    const row = await setupFor(ctx, ws._id);
    if (!row || !row.enabled) return null;
    await ctx.db.patch(row._id, { enabled: false, updatedAt: new Date().toISOString() });
    await ctx.db.insert("briefMailLog", { workspaceId: ws._id, kind: "off", status: "off", email: row.email, cards: 0, held: 0, at: Date.now(), actor: me, error: null });
    return null;
  },
});

/** B7: the link in each email. Turns it off and nothing else. */
export const unsubscribe = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    if (!TOKEN.test(token)) return { ok: false };
    const row = await ctx.db.query("briefMail").withIndex("by_token", (q) => q.eq("token", token)).first();
    if (!row) return { ok: false };
    if (row.enabled) {
      await ctx.db.patch(row._id, { enabled: false, updatedAt: new Date().toISOString(), optedOut: [...new Set([...(row.optedOut ?? []), row.email])] });
      await ctx.db.insert("briefMailLog", { workspaceId: row.workspaceId, kind: "off", status: "off", email: row.email, cards: 0, held: 0, at: Date.now(), actor: "unsubscribe link", error: null });
    }
    return { ok: true };
  },
});

// ---- Sending ----

type Mail = { rowId: Id<"briefMail">; workspaceId: Id<"workspaces">; email: string; subject: string; html: string; text: string; cards: number; held: number; ymd: string; token: string };

/** For sendNow: checks the owner, that it is on, and the rate limit, and reserves a log row, all in one transaction (B6). */
export const reserveNow = internalMutation({
  args: { me: v.string() },
  handler: async (ctx, { me }): Promise<{ ok: true; mail: Mail; logId: Id<"briefMailLog"> } | { ok: false; code: "AccessDenied" | "NoAddress" | "RateLimited" }> => {
    const ws = await ownerDesk(ctx, me);
    if (!ws) return { ok: false, code: "AccessDenied" };
    const row = await setupFor(ctx, ws._id);
    if (!row || !row.enabled) return { ok: false, code: "NoAddress" };
    const now = Date.now();
    const recent = await ctx.db.query("briefMailLog").withIndex("by_ws_at", (q) => q.eq("workspaceId", ws._id).gt("at", now - 86_400_000)).collect();
    const sends = recent.filter((g) => g.kind === "now" && g.channel !== "slack");
    if (sends.filter((g) => g.at > now - 3_600_000).length >= LIMIT.perHour || sends.length >= LIMIT.perDay) return { ok: false, code: "RateLimited" };
    const m = compose(ws, await shareable(ctx, ws._id), row, new Date(now));
    const logId = await ctx.db.insert("briefMailLog", { workspaceId: ws._id, kind: "now", status: "pending", email: row.email, cards: m.cards, held: m.held, at: now, actor: me, error: null });
    return { ok: true, logId, mail: { rowId: row._id, workspaceId: ws._id, email: row.email, token: row.token, ...m } };
  },
});

export const settle = internalMutation({
  args: { logId: v.id("briefMailLog"), status: v.union(v.literal("sent"), v.literal("dry_run"), v.literal("failed")), error: v.union(v.string(), v.null()) },
  handler: async (ctx, a) => { await ctx.db.patch(a.logId, { status: a.status, error: a.error }); },
});

/** B4: every desk whose Monday brief is due this hour. */
export const duePayloads = internalQuery({
  args: {},
  handler: async (ctx): Promise<Mail[]> => {
    const out: Mail[] = [];
    const at = new Date();
    for (const row of await ctx.db.query("briefMail").withIndex("by_enabled", (q) => q.eq("enabled", true)).collect()) {
      const ws = await liveDesk(ctx, row.workspaceId);
      if (!ws || !(await isOwner(ctx, row.setBy, ws._id))) continue;
      if (!isDue(localParts(at, row.tz, row.offsetMinutes), row.lastWeek)) continue;
      const m = compose(ws, await shareable(ctx, ws._id), row, at);
      out.push({ rowId: row._id, workspaceId: ws._id, email: row.email, token: row.token, ...m });
    }
    return out;
  },
});

export const record = internalMutation({
  args: { rowId: v.id("briefMail"), workspaceId: v.id("workspaces"), kind: v.literal("scheduled"), status: v.union(v.literal("sent"), v.literal("dry_run"), v.literal("failed")), email: v.string(), cards: v.number(), held: v.number(), ymd: v.string(), actor: v.string(), error: v.union(v.string(), v.null()) },
  handler: async (ctx, a) => {
    await ctx.db.insert("briefMailLog", { workspaceId: a.workspaceId, kind: a.kind, status: a.status, email: a.email, cards: a.cards, held: a.held, at: Date.now(), actor: a.actor, error: a.error });
    // A failed scheduled send is retried next hour (until 11 AM); a sent or dry-run one is done for the week.
    if (a.status !== "failed") await ctx.db.patch(a.rowId, { lastWeek: a.ymd });
  },
});

/** B5: Resend when the key is set, else a dry run. Never throws; returns a status and a short error code. */
async function deliver(m: Mail, idem: string | null): Promise<{ status: "sent" | "dry_run" | "failed"; error: string | null }> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { status: "dry_run", error: null };
  const unsub = `${site()}/api/brief/unsubscribe?t=${m.token}`;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...(idem ? { "Idempotency-Key": idem } : {}) },
      body: JSON.stringify({
        from: process.env.BRIEF_FROM || DEFAULT_FROM, to: [m.email], subject: m.subject, html: m.html, text: m.text,
        headers: { "List-Unsubscribe": `<${unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
      }),
    });
    if (res.ok) return { status: "sent", error: null };
    let name = `http_${res.status}`;
    try { const j = (await res.json()) as { name?: unknown }; if (typeof j.name === "string") name = j.name.slice(0, 60); } catch { /* keep the status */ }
    return { status: "failed", error: name };
  } catch { return { status: "failed", error: "network" }; }
}

const ref = {
  reserveNow: makeFunctionReference<"mutation", { me: string }, { ok: true; mail: Mail; logId: Id<"briefMailLog"> } | { ok: false; code: "AccessDenied" | "NoAddress" | "RateLimited" }>("briefMail:reserveNow"),
  settle: makeFunctionReference<"mutation">("briefMail:settle"),
  duePayloads: makeFunctionReference<"query", Record<string, never>, Mail[]>("briefMail:duePayloads"),
  record: makeFunctionReference<"mutation">("briefMail:record"),
};

export const sendNow = action({
  args: {},
  handler: async (ctx): Promise<{ status: "sent" | "dry_run" | "failed"; cards: number }> => {
    const id = await ctx.auth.getUserIdentity();
    if (!id) return fail("AccessDenied");
    const p = await ctx.runMutation(ref.reserveNow, { me: id.subject });
    if (!p.ok) return fail(p.code === "NoAddress" ? "Invalid" : p.code);
    const r = await deliver(p.mail, `brief-now-${p.logId}`);
    await ctx.runMutation(ref.settle, { logId: p.logId, status: r.status, error: r.error });
    return { status: r.status, cards: p.mail.cards };
  },
});

/** The hourly cron. */
export const tick = internalAction({
  args: {},
  handler: async (ctx): Promise<number> => {
    const due = await ctx.runQuery(ref.duePayloads, {});
    for (const m of due) {
      const r = await deliver(m, `brief-${m.rowId}-${m.ymd}`);
      await ctx.runMutation(ref.record, { rowId: m.rowId, workspaceId: m.workspaceId, kind: "scheduled", status: r.status, email: m.email, cards: m.cards, held: m.held, ymd: m.ymd, actor: "schedule", error: r.error });
    }
    return due.length;
  },
});
