// R-Tier 1. The weekly Monday brief posted to one Slack channel. Same identity rules as briefMail.ts.
// Contract:
// K1 Only an owner of the current desk can read or change the setup, post one now, or turn it off. Members and signed-out
//    callers get { owner: false } from mySlack and AccessDenied from every change.
// K2 Nothing is posted until an owner pastes a Slack incoming webhook link and turns it on. Only hooks.slack.com/services links
//    are accepted (src/lib/brief/slack.ts S3), so the server never posts anywhere else.
// K3 The webhook link is a secret: it is stored on the server and never returned. mySlack gives only the label and its last 4 characters.
// K4 The post is built by src/lib/brief/slack.ts from shared items only (sealed === false), then the sensitivity net holds anything flagged.
// K5 Scheduled post: hourly cron, Monday 8 to 11 AM in the saved time zone, once per local Monday, only while on and only while the
//    person who set it up is still an owner of the live desk.
// K6 postNow: 3 per hour, 10 per day per desk, reserved in one transaction. Each post writes one briefMailLog row with channel "slack":
//    kind, status, the label, card counts, time. Never card text, never the link.
// K7 Slack answering 404 or 410 (link removed) turns the setup off, so a dead link is not retried every week.
import { action, internalAction, internalMutation, internalQuery, mutation, query, type QueryCtx } from "./_generated/server";
import { makeFunctionReference } from "convex/server";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { fail, whoMaybe } from "./lib/access";
import { liveDesk } from "./mcp";
import { isOwner, ownerDesk, shareable, site } from "./briefMail";
import { isDue, localNow, localParts, nextMonday } from "../src/lib/brief/email";
import { buildBriefSlack, cleanLabel, cleanWebhook } from "../src/lib/brief/slack";

export const LIMIT = { perHour: 3, perDay: 10, history: 12, tz: 64 };

async function slackFor(ctx: QueryCtx, ws: Id<"workspaces">): Promise<Doc<"briefSlack"> | null> {
  const direct = await ctx.db.query("briefSlack").withIndex("by_ws", (q) => q.eq("workspaceId", ws)).first();
  if (direct) return direct;
  for (const row of await ctx.db.query("briefSlack").collect()) if ((await liveDesk(ctx, row.workspaceId))?._id === ws) return row;
  return null;
}

function compose(ws: Doc<"workspaces">, items: Awaited<ReturnType<typeof shareable>>, row: Doc<"briefSlack">, at: Date) {
  const l = localParts(at, row.tz, row.offsetMinutes);
  const m = buildBriefSlack({ items, now: localNow(l), deskName: ws.name, deskUrl: `${site()}/` });
  return { text: m.text, blocks: JSON.stringify(m.blocks), cards: m.count, held: m.held, ymd: l.ymd };
}

export const mySlack = query({
  args: {},
  handler: async (ctx) => {
    const ws = await ownerDesk(ctx, await whoMaybe(ctx));
    if (!ws) return { owner: false as const };
    const row = await slackFor(ctx, ws._id);
    const logs = (await ctx.db.query("briefMailLog").withIndex("by_ws_at", (q) => q.eq("workspaceId", ws._id)).order("desc").take(LIMIT.history * 3)).filter((g) => g.channel === "slack").slice(0, LIMIT.history);
    return {
      owner: true as const,
      setup: row ? { label: row.label, last4: row.webhook.slice(-4), enabled: row.enabled, tz: row.tz, next: row.enabled ? nextMonday(localParts(new Date(), row.tz, row.offsetMinutes), row.lastWeek) : null } : null,
      history: logs.map((g) => ({ id: g._id, kind: g.kind, status: g.status, label: g.email, cards: g.cards, held: g.held, at: new Date(g.at).toISOString() })),
    };
  },
});

/** Connect or update. `webhook` may be empty to keep the saved link (label or time zone change only). */
export const save = mutation({
  args: { webhook: v.string(), label: v.string(), tz: v.string(), offsetMinutes: v.number() },
  handler: async (ctx, a) => {
    const me = await whoMaybe(ctx);
    const ws = await ownerDesk(ctx, me);
    if (!ws || !me) return fail("AccessDenied");
    const label = cleanLabel(a.label);
    const tz = a.tz.trim();
    if (!label || tz.length === 0 || tz.length > LIMIT.tz || !/^[A-Za-z0-9_+\-/]+$/.test(tz) || !Number.isInteger(a.offsetMinutes) || Math.abs(a.offsetMinutes) > 840) return fail("Invalid");
    const row = await slackFor(ctx, ws._id);
    const webhook = a.webhook.trim() === "" ? row?.webhook ?? null : cleanWebhook(a.webhook);
    if (!webhook) return fail("Invalid");
    const at = new Date().toISOString();
    if (row) await ctx.db.patch(row._id, { workspaceId: ws._id, webhook, label, enabled: true, tz, offsetMinutes: a.offsetMinutes, setBy: me, updatedAt: at });
    else await ctx.db.insert("briefSlack", { workspaceId: ws._id, webhook, label, enabled: true, tz, offsetMinutes: a.offsetMinutes, setBy: me, updatedAt: at, lastWeek: null });
    await ctx.db.insert("auditLog", { workspaceId: ws._id, actor: me, action: "briefSlack.on", ref: "", at: Date.now() });
    return { label };
  },
});

export const turnOff = mutation({
  args: {},
  handler: async (ctx) => {
    const me = await whoMaybe(ctx);
    const ws = await ownerDesk(ctx, me);
    if (!ws || !me) return fail("AccessDenied");
    const row = await slackFor(ctx, ws._id);
    if (!row || !row.enabled) return null;
    await ctx.db.patch(row._id, { enabled: false, updatedAt: new Date().toISOString() });
    await ctx.db.insert("briefMailLog", { channel: "slack", workspaceId: ws._id, kind: "off", status: "off", email: row.label, cards: 0, held: 0, at: Date.now(), actor: me, error: null });
    return null;
  },
});

type Post = { rowId: Id<"briefSlack">; workspaceId: Id<"workspaces">; webhook: string; label: string; text: string; blocks: string; cards: number; held: number; ymd: string };

export const reserveNow = internalMutation({
  args: { me: v.string() },
  handler: async (ctx, { me }): Promise<{ ok: true; post: Post; logId: Id<"briefMailLog"> } | { ok: false; code: "AccessDenied" | "NotOn" | "RateLimited" }> => {
    const ws = await ownerDesk(ctx, me);
    if (!ws) return { ok: false, code: "AccessDenied" };
    const row = await slackFor(ctx, ws._id);
    if (!row || !row.enabled) return { ok: false, code: "NotOn" };
    const now = Date.now();
    const recent = await ctx.db.query("briefMailLog").withIndex("by_ws_at", (q) => q.eq("workspaceId", ws._id).gt("at", now - 86_400_000)).collect();
    const posts = recent.filter((g) => g.kind === "now" && g.channel === "slack");
    if (posts.filter((g) => g.at > now - 3_600_000).length >= LIMIT.perHour || posts.length >= LIMIT.perDay) return { ok: false, code: "RateLimited" };
    const m = compose(ws, await shareable(ctx, ws._id), row, new Date(now));
    const logId = await ctx.db.insert("briefMailLog", { channel: "slack", workspaceId: ws._id, kind: "now", status: "pending", email: row.label, cards: m.cards, held: m.held, at: now, actor: me, error: null });
    return { ok: true, logId, post: { rowId: row._id, workspaceId: ws._id, webhook: row.webhook, label: row.label, ...m } };
  },
});

export const duePosts = internalQuery({
  args: {},
  handler: async (ctx): Promise<Post[]> => {
    const out: Post[] = [];
    const at = new Date();
    for (const row of await ctx.db.query("briefSlack").withIndex("by_enabled", (q) => q.eq("enabled", true)).collect()) {
      const ws = await liveDesk(ctx, row.workspaceId);
      if (!ws || !(await isOwner(ctx, row.setBy, ws._id))) continue;
      if (!isDue(localParts(at, row.tz, row.offsetMinutes), row.lastWeek)) continue;
      out.push({ rowId: row._id, workspaceId: ws._id, webhook: row.webhook, label: row.label, ...compose(ws, await shareable(ctx, ws._id), row, at) });
    }
    return out;
  },
});

/** Writes the outcome: settles a reserved row (post now) or adds a scheduled row, and applies K5 and K7. */
export const settle = internalMutation({
  args: { logId: v.union(v.id("briefMailLog"), v.null()), rowId: v.id("briefSlack"), workspaceId: v.id("workspaces"), label: v.string(), cards: v.number(), held: v.number(), ymd: v.string(), status: v.union(v.literal("sent"), v.literal("failed")), error: v.union(v.string(), v.null()), gone: v.boolean() },
  handler: async (ctx, a) => {
    if (a.logId) await ctx.db.patch(a.logId, { status: a.status, error: a.error });
    else {
      await ctx.db.insert("briefMailLog", { channel: "slack", workspaceId: a.workspaceId, kind: "scheduled", status: a.status, email: a.label, cards: a.cards, held: a.held, at: Date.now(), actor: "schedule", error: a.error });
      if (a.status === "sent") await ctx.db.patch(a.rowId, { lastWeek: a.ymd });
    }
    if (a.gone) await ctx.db.patch(a.rowId, { enabled: false, updatedAt: new Date().toISOString() });
  },
});

/** Posts to the webhook. Never throws; returns a status, a short error code, and whether Slack says the link is gone. */
async function deliver(p: Post): Promise<{ status: "sent" | "failed"; error: string | null; gone: boolean }> {
  if (!cleanWebhook(p.webhook)) return { status: "failed", error: "bad_link", gone: true };
  try {
    const res = await fetch(p.webhook, { method: "POST", redirect: "error", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: p.text, blocks: JSON.parse(p.blocks), unfurl_links: false, unfurl_media: false }) });
    if (res.ok) return { status: "sent", error: null, gone: false };
    let code = `http_${res.status}`;
    try { const t = (await res.text()).trim(); if (/^[a-z_]{2,40}$/.test(t)) code = t; } catch { /* keep the status */ }
    return { status: "failed", error: code, gone: res.status === 404 || res.status === 410 };
  } catch { return { status: "failed", error: "network", gone: false }; }
}

const ref = {
  reserveNow: makeFunctionReference<"mutation", { me: string }, { ok: true; post: Post; logId: Id<"briefMailLog"> } | { ok: false; code: "AccessDenied" | "NotOn" | "RateLimited" }>("briefSlack:reserveNow"),
  duePosts: makeFunctionReference<"query", Record<string, never>, Post[]>("briefSlack:duePosts"),
  settle: makeFunctionReference<"mutation">("briefSlack:settle"),
};

export const postNow = action({
  args: {},
  handler: async (ctx): Promise<{ status: "sent" | "failed"; cards: number }> => {
    const id = await ctx.auth.getUserIdentity();
    if (!id) return fail("AccessDenied");
    const r = await ctx.runMutation(ref.reserveNow, { me: id.subject });
    if (!r.ok) return fail(r.code === "NotOn" ? "Invalid" : r.code);
    const d = await deliver(r.post);
    const p = r.post;
    await ctx.runMutation(ref.settle, { logId: r.logId, rowId: p.rowId, workspaceId: p.workspaceId, label: p.label, cards: p.cards, held: p.held, ymd: p.ymd, status: d.status, error: d.error, gone: d.gone });
    return { status: d.status, cards: p.cards };
  },
});

export const tick = internalAction({
  args: {},
  handler: async (ctx): Promise<number> => {
    const due = await ctx.runQuery(ref.duePosts, {});
    for (const p of due) {
      const d = await deliver(p);
      await ctx.runMutation(ref.settle, { logId: null, rowId: p.rowId, workspaceId: p.workspaceId, label: p.label, cards: p.cards, held: p.held, ymd: p.ymd, status: d.status, error: d.error, gone: d.gone });
    }
    return due.length;
  },
});
