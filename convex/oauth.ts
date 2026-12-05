// R-Tier 1. OAuth 2.1 for the desk's MCP server (so Claude on the web and ChatGPT can connect by signing in).
// The Next routes under src/app/api/oauth/ check the signed client id and make the random secrets; this module stores only hashes
// and enforces every rule. An OAuth connection is an mcpTokens row like a pasted key, so every rule in convex/mcp.ts (sealed lane,
// proposals only, limits, counts-only log, revoke in Settings) applies to it unchanged.
// Contract:
// O1 createCode: a signed-in member of the desk, consenting on the desk's own page, makes a code (hash stored) bound to the client id,
//    redirect URI, PKCE S256 challenge and scope; it lives five minutes.
// O2 exchange: the code is found by hash and is spent on the first attempt, right or wrong, so a verifier cannot be guessed. It works
//    only unexpired, for the same client id and redirect URI, and when SHA-256(verifier) matches the challenge. The person must still be a
//    member. It makes one connection (access token valid one hour, refresh token 30 days), within the same caps as pasted keys.
// O3 refresh: the refresh token is found by hash, must belong to the same client, unrevoked, unexpired, person still a member;
//    both tokens rotate (the old ones stop working at once). Revoking the connection in Settings ends both.
// O4 Failures return { ok: false } with no reason, and nothing here returns a token, a hash or another person's data.
// O5 Reconnecting the same app replaces its old connection (one live sign-in per app per person per desk). Showing a rotated refresh token
//    again means it was copied: the whole connection is revoked. A person holds at most 10 unspent codes; spent and expired ones are cleared.
import { mutation } from "./_generated/server";
import { v } from "convex/values";
import { fail, isMember, loadMaybe, who } from "./lib/access";
import { LIMIT, TOKEN, cleanLabel, hashToken, liveDesk, tokensOn } from "./mcp";

const CODE = /^hrc_[A-Za-z0-9_-]{43}$/;
const REFRESH = /^hrr_[A-Za-z0-9_-]{43}$/;
const CHALLENGE = /^[A-Za-z0-9_-]{43}$/;
const scope = v.union(v.literal("read"), v.literal("propose"));
const ACCESS_MS = 3_600_000;
const REFRESH_MS = 30 * 86_400_000;
const CODE_MS = 300_000;
const NO = { ok: false as const };
const CODES_PER_USER = 10;

async function s256(verifier: string): Promise<string> {
  const buf = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  let bin = "";
  for (const b of buf) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export const createCode = mutation({
  args: { workspaceId: v.string(), clientId: v.string(), clientName: v.string(), redirectUri: v.string(), challenge: v.string(), scope, code: v.string() },
  handler: async (ctx, a) => {
    const me = await who(ctx);
    const ws = await loadMaybe(ctx, "workspaces", a.workspaceId);
    if (!ws || ws.archivedAt !== undefined || !(await isMember(ctx, me, ws._id))) return fail("AccessDenied");
    if (!CODE.test(a.code) || !CHALLENGE.test(a.challenge) || a.clientId.length > 2_000 || a.redirectUri.length > 500 || a.clientName.length > 200) return fail("AccessDenied");
    // O5: clear this person's spent or expired codes, then cap the unspent ones (direct calls skip the Next rate limit).
    const now = Date.now();
    let open = 0;
    for (const c of await ctx.db.query("mcpCodes").withIndex("by_user", (q) => q.eq("userId", me)).take(100)) {
      if (c.used || c.expiresAt < now) await ctx.db.delete(c._id); else open++;
    }
    if (open >= CODES_PER_USER) return fail("Conflict");
    const { live, madeToday } = await tokensOn(ctx, me, ws._id);
    if (live.filter((t) => t.clientId !== a.clientId).length >= LIMIT.tokensPerDesk || madeToday >= LIMIT.tokensPerDay) return fail("Conflict");
    await ctx.db.insert("mcpCodes", {
      codeHash: await hashToken(a.code), userId: me, workspaceId: ws._id, clientId: a.clientId, clientName: cleanLabel(a.clientName) || "Connected app",
      redirectUri: a.redirectUri, challenge: a.challenge, scope: a.scope, expiresAt: Date.now() + CODE_MS, used: false,
    });
    return null;
  },
});

export const exchange = mutation({
  args: { code: v.string(), verifier: v.string(), clientId: v.string(), redirectUri: v.string(), access: v.string(), refresh: v.string() },
  handler: async (ctx, a) => {
    if (!CODE.test(a.code) || !TOKEN.test(a.access) || !REFRESH.test(a.refresh) || !/^[A-Za-z0-9._~-]{43,128}$/.test(a.verifier)) return NO;
    const codeHash = await hashToken(a.code);
    const c = await ctx.db.query("mcpCodes").withIndex("by_code", (q) => q.eq("codeHash", codeHash)).first();
    if (!c || c.used) return NO;
    await ctx.db.patch(c._id, { used: true }); // O2: spent on the first attempt, right or wrong
    if (c.expiresAt < Date.now() || c.clientId !== a.clientId || c.redirectUri !== a.redirectUri || (await s256(a.verifier)) !== c.challenge) return NO;
    const ws = await liveDesk(ctx, c.workspaceId);
    if (!ws || !(await isMember(ctx, c.userId, ws._id))) return NO;
    const { live, madeToday } = await tokensOn(ctx, c.userId, ws._id);
    // O5: the same app signing in again replaces its old connection instead of piling up rows.
    const same = live.filter((t) => t.clientId === c.clientId);
    if (live.length - same.length >= LIMIT.tokensPerDesk || madeToday >= LIMIT.tokensPerDay) return { ok: false as const, code: "too_many" as const };
    for (const t of same) await ctx.db.patch(t._id, { revokedAt: new Date().toISOString() });
    const now = Date.now();
    await ctx.db.insert("mcpTokens", {
      userId: c.userId, workspaceId: ws._id, label: c.clientName, scope: c.scope, hash: await hashToken(a.access), prefix: "OAuth", createdAt: new Date(now).toISOString(),
      lastUsedAt: null, revokedAt: null, minuteStart: 0, minuteHits: 0, hourStart: 0, hourProposes: 0,
      clientId: c.clientId, expiresAt: now + ACCESS_MS, refreshHash: await hashToken(a.refresh), refreshExpiresAt: now + REFRESH_MS,
    });
    return { ok: true as const, scope: c.scope, expiresIn: ACCESS_MS / 1000 };
  },
});

export const refresh = mutation({
  args: { refresh: v.string(), clientId: v.string(), access: v.string(), newRefresh: v.string() },
  handler: async (ctx, a) => {
    if (!REFRESH.test(a.refresh) || !TOKEN.test(a.access) || !REFRESH.test(a.newRefresh)) return NO;
    const refreshHash = await hashToken(a.refresh);
    const t = await ctx.db.query("mcpTokens").withIndex("by_refresh", (q) => q.eq("refreshHash", refreshHash)).first();
    if (!t) {
      // O5: a rotated refresh token came back, so someone holds a copy. End the connection for both holders.
      const stolen = await ctx.db.query("mcpTokens").withIndex("by_prev_refresh", (q) => q.eq("prevRefreshHash", refreshHash)).first();
      if (stolen && stolen.revokedAt === null) await ctx.db.patch(stolen._id, { revokedAt: new Date().toISOString() });
      return NO;
    }
    if (t.revokedAt !== null || t.clientId !== a.clientId || (t.refreshExpiresAt ?? 0) < Date.now()) return NO;
    const ws = await liveDesk(ctx, t.workspaceId);
    if (!ws || !(await isMember(ctx, t.userId, ws._id))) return NO;
    const now = Date.now();
    await ctx.db.patch(t._id, { hash: await hashToken(a.access), refreshHash: await hashToken(a.newRefresh), prevRefreshHash: refreshHash, expiresAt: now + ACCESS_MS, refreshExpiresAt: now + REFRESH_MS });
    return { ok: true as const, scope: t.scope, expiresIn: ACCESS_MS / 1000 };
  },
});
