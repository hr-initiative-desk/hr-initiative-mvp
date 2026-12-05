// R-Tier 1. The desk as an MCP server: personal access tokens and the token-authenticated reads and proposals behind /api/mcp.
// Contract:
// M1 Tokens. createToken stores only the SHA-256 hash of the token the browser made (hrid_ plus 43 url-safe characters) with a
//    display prefix, a label and a scope ("read" or "propose"). Signed-in members of the desk only; at most 10 live tokens per person
//    per desk. The token itself is never stored and never returned. revokeToken works only on the caller's own token; a revoked
//    token stops working on the next call. myTokens and myCalls show only the caller's own rows on that desk.
// M2 Identity. Every token call (begin, propose, finish) finds the token by hash, refuses a revoked one, follows the desk to its
//    replacement after a reset, and checks again that the token's person is still a member. Failures return { ok: false, code } and
//    never say whether a token, desk or item exists.
// M3 The sealed lane. Token calls never return or count a sealed item or a sealed proposal, not even the caller's own: begin hands
//    back only items the person can read (canRead) that are not sealed, blockers only when they are readable and not sealed, and
//    open proposals of the person's own that are standard. AI callers outside the desk get the shared board and nothing more.
// M4 Writes. The only write a token can make is propose: a new meeting and proposals in "Needs your yes", created by the token's
//    person, each passed through desk:serverNet (Zod gate and sensitivity net, which can only raise to sealed). Nothing here can
//    approve, reject, seal, unseal, move, invite, link or send. Read-only tokens cannot propose.
// M5 Limits. 60 calls a minute per token, and 20 proposals runs an hour per token. Inputs are size capped.
// M6 Activity. begin writes one mcpCalls row per authorized call (tool, ok, count, time); finish fills in ok and the count. No text.
import { mutation, query, type QueryCtx } from "./_generated/server";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { canRead, fail, isMember, loadMaybe, who, whoMaybe } from "./lib/access";
import { serverNet } from "./desk";
import { projectName } from "../src/lib/data/projects";

export const TOOLS = ["list_my_commitments", "get_item", "search_board", "whats_waiting_on_me", "propose_items", "monday_brief"] as const;
const tool = v.union(...TOOLS.map((t) => v.literal(t)));
const scope = v.union(v.literal("read"), v.literal("propose"));
const TOKEN = /^hrid_[A-Za-z0-9_-]{43}$/;
const LIMIT = { perMinute: 60, proposesPerHour: 20, tokensPerDesk: 10, label: 60, notes: 30_000, title: 120, proposals: 40, calls: 30 };
const now = () => new Date().toISOString();

export async function hashToken(token: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}
const cleanLabel = (s: string) => s.normalize("NFC").replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩<>]/g, "").trim().slice(0, LIMIT.label);

/** The live desk for a stored desk id: follows a reset desk to the desk that replaced it. */
async function liveDesk(ctx: QueryCtx, id: Id<"workspaces">): Promise<Doc<"workspaces"> | null> {
  let ws = await ctx.db.get(id);
  for (let n = 0; ws && ws.archivedAt !== undefined && n < 20; n++) ws = ws.replacedBy ? await ctx.db.get(ws.replacedBy) : null;
  return ws && ws.archivedAt === undefined ? ws : null;
}

type Auth = { ok: true; token: Doc<"mcpTokens">; ws: Doc<"workspaces"> } | { ok: false; code: "unauthorized" };
/** M2: token by hash, not revoked, desk alive, person still a member. */
async function byToken(ctx: QueryCtx, raw: string): Promise<Auth> {
  if (typeof raw !== "string" || !TOKEN.test(raw)) return { ok: false, code: "unauthorized" };
  const hash = await hashToken(raw);
  const token = await ctx.db.query("mcpTokens").withIndex("by_hash", (q) => q.eq("hash", hash)).first();
  if (!token || token.revokedAt !== null) return { ok: false, code: "unauthorized" };
  const ws = await liveDesk(ctx, token.workspaceId);
  if (!ws || !(await isMember(ctx, token.userId, ws._id))) return { ok: false, code: "unauthorized" };
  return { ok: true, token, ws };
}

// ---- Settings: create, list, revoke (signed in with Clerk) ----

export const createToken = mutation({
  args: { workspaceId: v.string(), label: v.string(), scope, token: v.string() },
  handler: async (ctx, a) => {
    const me = await who(ctx);
    const ws = await loadMaybe(ctx, "workspaces", a.workspaceId);
    if (!ws || ws.archivedAt !== undefined || !(await isMember(ctx, me, ws._id))) return fail("AccessDenied");
    if (!TOKEN.test(a.token) || a.label.length > 200) return fail("AccessDenied");
    const label = cleanLabel(a.label) || "Connected app";
    const live = (await ctx.db.query("mcpTokens").withIndex("by_user_ws", (q) => q.eq("userId", me).eq("workspaceId", ws._id)).collect()).filter((t) => t.revokedAt === null);
    if (live.length >= LIMIT.tokensPerDesk) return fail("Conflict");
    const hash = await hashToken(a.token);
    if (await ctx.db.query("mcpTokens").withIndex("by_hash", (q) => q.eq("hash", hash)).first()) return fail("Conflict");
    const id = await ctx.db.insert("mcpTokens", {
      userId: me, workspaceId: ws._id, label, scope: a.scope, hash, prefix: a.token.slice(0, 9), createdAt: now(), lastUsedAt: null, revokedAt: null,
      minuteStart: 0, minuteHits: 0, hourStart: 0, hourProposes: 0,
    });
    return { id: id as string, label, scope: a.scope, prefix: a.token.slice(0, 9) };
  },
});

const tokenOut = (t: Doc<"mcpTokens">) => ({ id: t._id as string, label: t.label, scope: t.scope, prefix: t.prefix, createdAt: t.createdAt, lastUsedAt: t.lastUsedAt });

export const myTokens = query({
  args: { workspaceId: v.string() },
  handler: async (ctx, { workspaceId }) => {
    const me = await whoMaybe(ctx);
    const ws = me ? await loadMaybe(ctx, "workspaces", workspaceId) : null;
    if (!me || !ws || !(await isMember(ctx, me, ws._id))) return [];
    const rows = await ctx.db.query("mcpTokens").withIndex("by_user_ws", (q) => q.eq("userId", me).eq("workspaceId", ws._id)).collect();
    return rows.filter((t) => t.revokedAt === null).map(tokenOut).reverse();
  },
});

export const revokeToken = mutation({
  args: { tokenId: v.string() },
  handler: async (ctx, { tokenId }) => {
    const me = await who(ctx);
    const t = await loadMaybe(ctx, "mcpTokens", tokenId);
    if (!t || t.userId !== me) return fail("NotFound");
    if (t.revokedAt === null) await ctx.db.patch(t._id, { revokedAt: now() });
    return null;
  },
});

export const myCalls = query({
  args: { workspaceId: v.string() },
  handler: async (ctx, { workspaceId }) => {
    const me = await whoMaybe(ctx);
    const ws = me ? await loadMaybe(ctx, "workspaces", workspaceId) : null;
    if (!me || !ws || !(await isMember(ctx, me, ws._id))) return [];
    const rows = await ctx.db.query("mcpCalls").withIndex("by_user_ws", (q) => q.eq("userId", me).eq("workspaceId", ws._id)).order("desc").take(LIMIT.calls);
    const labels = new Map<string, string>();
    for (const r of rows) if (!labels.has(r.tokenId)) labels.set(r.tokenId, (await ctx.db.get(r.tokenId))?.label ?? "");
    return rows.map((r) => ({ id: r._id as string, tool: r.tool, ok: r.ok, count: r.count, at: r.at, app: labels.get(r.tokenId) ?? "" }));
  },
});

// ---- Token calls from /api/mcp ----

/** What an outside AI may see of a card. Never a sealed one (M3). */
export type SharedItem = {
  id: string; title: string; detail: string | null; status: "open" | "in_progress" | "done"; owner: string | null; due: string | null;
  area: string; project: string | null; quote: string; waitsOn: string | null; createdByMe: boolean;
};
export type OpenProposal = { id: string; title: string; owner: string | null; due: string | null };

async function sharedBoard(ctx: QueryCtx, me: string, wsId: Id<"workspaces">) {
  const rows = await ctx.db.query("items").withIndex("by_ws", (q) => q.eq("workspaceId", wsId)).collect();
  const items: SharedItem[] = [];
  for (const i of rows) {
    if (i.sealed !== false || !(await canRead(ctx, me, i))) continue;
    let waitsOn: string | null = null;
    if (typeof i.waitsOn === "string") {
      const b = await loadMaybe(ctx, "items", i.waitsOn);
      if (b && b.sealed === false && b.workspaceId === wsId && (await canRead(ctx, me, b))) waitsOn = b._id as string;
    }
    items.push({ id: i._id as string, title: i.title, detail: i.detail, status: i.status, owner: i.ownerName, due: i.dueDate, area: i.hrFunction, project: i.project ?? null, quote: i.sourceQuote, waitsOn, createdByMe: i.createdBy === me });
  }
  const props = await ctx.db.query("proposals").withIndex("by_ws_creator", (q) => q.eq("workspaceId", wsId).eq("createdBy", me)).collect();
  const proposals: OpenProposal[] = [];
  for (const p of props) {
    const d = p.data as { title?: unknown; sensitivity?: { level?: unknown }; owner?: { name?: unknown }; due?: { date?: unknown } } | null;
    if (p.status !== "open" || d?.sensitivity?.level !== "standard" || typeof d.title !== "string") continue;
    proposals.push({ id: p._id as string, title: d.title, owner: typeof d.owner?.name === "string" ? d.owner.name : null, due: typeof d.due?.date === "string" ? d.due.date : null });
  }
  return { items, proposals };
}

/** M2, M5, M6: check the token, charge the limits, open the call row, and for read tools hand back the shared board. */
export const begin = mutation({
  args: { token: v.string(), tool },
  handler: async (ctx, { token, tool: name }) => {
    const auth = await byToken(ctx, token);
    if (!auth.ok) return auth;
    const { token: t, ws } = auth;
    if (name === "propose_items" && t.scope !== "propose") return { ok: false as const, code: "read_only" as const };
    const ms = Date.now();
    const minute = ms - t.minuteStart < 60_000 ? { minuteStart: t.minuteStart, minuteHits: t.minuteHits + 1 } : { minuteStart: ms, minuteHits: 1 };
    if (minute.minuteHits > LIMIT.perMinute) return { ok: false as const, code: "rate_limited" as const };
    let hour = { hourStart: t.hourStart, hourProposes: t.hourProposes };
    if (name === "propose_items") {
      hour = ms - t.hourStart < 3_600_000 ? { hourStart: t.hourStart, hourProposes: t.hourProposes + 1 } : { hourStart: ms, hourProposes: 1 };
      if (hour.hourProposes > LIMIT.proposesPerHour) return { ok: false as const, code: "rate_limited" as const };
    }
    await ctx.db.patch(t._id, { ...minute, ...hour, lastUsedAt: now() });
    const callId = await ctx.db.insert("mcpCalls", { tokenId: t._id, userId: t.userId, workspaceId: ws._id, tool: name, ok: false, count: 0, at: now() });
    const person = await ctx.db.query("users").withIndex("by_subject", (q) => q.eq("subject", t.userId)).first();
    const base = { ok: true as const, callId: callId as string, me: person?.name ?? null, desk: ws.name, scope: t.scope };
    if (name === "propose_items") {
      const people = await ctx.db.query("members").withIndex("by_ws_user", (q) => q.eq("workspaceId", ws._id)).collect();
      const names: string[] = [];
      for (const m of people.slice(0, 200)) { const u = await ctx.db.query("users").withIndex("by_subject", (q) => q.eq("subject", m.userId)).first(); if (u) names.push(u.name); }
      return { ...base, items: [] as SharedItem[], proposals: [] as OpenProposal[], people: names };
    }
    return { ...base, ...(await sharedBoard(ctx, t.userId, ws._id)), people: [] as string[] };
  },
});

/** M4: the token's person proposes. Lands in "Needs your yes"; a person approves or turns it down in the desk. */
export const propose = mutation({
  args: { token: v.string(), title: v.string(), notes: v.string(), meetingDate: v.union(v.string(), v.null()), clientKey: v.string(), proposals: v.array(v.any()) },
  handler: async (ctx, a) => {
    const auth = await byToken(ctx, a.token);
    if (!auth.ok) return auth;
    const { token: t, ws } = auth;
    if (t.scope !== "propose") return { ok: false as const, code: "read_only" as const };
    if (a.title.length > LIMIT.title || a.notes.length > LIMIT.notes || a.clientKey.length > 100 || a.proposals.length > LIMIT.proposals || (a.meetingDate !== null && !/^\d{4}-\d{2}-\d{2}$/.test(a.meetingDate))) {
      return { ok: false as const, code: "invalid" as const };
    }
    const me = t.userId;
    const key = `mcp:${t._id}:${a.clientKey}`;
    const prior = await ctx.db.query("meetings").withIndex("by_ws_creator_key", (q) => q.eq("workspaceId", ws._id).eq("createdBy", me).eq("clientKey", key)).first();
    let made: Doc<"proposals">[] = [];
    if (prior) made = await ctx.db.query("proposals").withIndex("by_meeting", (q) => q.eq("meetingId", prior._id)).collect();
    else {
      let clean: ReturnType<typeof serverNet>[];
      try { clean = a.proposals.map(serverNet); } catch { return { ok: false as const, code: "invalid" as const }; }
      const meetingId = await ctx.db.insert("meetings", { workspaceId: ws._id, createdBy: me, title: a.title.trim() || `From ${t.label}`, notes: a.notes, meetingDate: a.meetingDate, createdAt: now(), clientKey: key, project: projectName(null) });
      for (const data of clean) made.push((await ctx.db.get(await ctx.db.insert("proposals", { meetingId, workspaceId: ws._id, createdBy: me, status: "open", data })))!);
    }
    // M3: only standard proposals are named or counted back.
    const shown = made.filter((p) => (p.data as { sensitivity?: { level?: string } }).sensitivity?.level === "standard")
      .map((p) => { const d = p.data as { title: string; owner: { name: string | null }; due: { date: string | null } }; return { id: p._id as string, title: d.title, owner: d.owner.name, due: d.due.date }; });
    return { ok: true as const, proposals: shown, repeated: prior !== null };
  },
});

/** M6: close the call row with the outcome and a count. Only the token that opened it can close it. */
export const finish = mutation({
  args: { token: v.string(), callId: v.string(), ok: v.boolean(), count: v.number() },
  handler: async (ctx, a) => {
    const auth = await byToken(ctx, a.token);
    if (!auth.ok) return null;
    const row = await loadMaybe(ctx, "mcpCalls", a.callId);
    if (!row || row.tokenId !== auth.token._id) return null;
    await ctx.db.patch(row._id, { ok: a.ok, count: Number.isFinite(a.count) ? Math.max(0, Math.min(1000, Math.floor(a.count))) : 0 });
    return null;
  },
});


/** For the HTTP layer: is this a live token? Answers only true or false (M2), so a 401 can be sent before any tool runs. */
export const check = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => (await byToken(ctx, token)).ok,
});
