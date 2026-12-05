/// <reference types="vite/client" />
// R-Tier 1 tests for convex/oauth.ts (contract O1 to O4 in its header), through convex-test's mock backend.
import { describe, it, expect, vi, afterEach } from "vitest";
import { convexTest } from "convex-test";
import { makeFunctionReference } from "convex/server";
import { createHash } from "node:crypto";
import schema from "./schema";
import { createConvexRepo, type Transport } from "@/lib/data/convex";
import { world, OWNER, COLLEAGUE, INVITEE, STRANGER } from "@/lib/data/contract";

const modules = import.meta.glob("./**/*.ts");
const newT = () => convexTest(schema, modules);
type T = ReturnType<typeof newT>;
const as = (t: T, actor: string | null) => (actor === null ? t : t.withIdentity({ subject: actor, name: actor }));
const Q = (t: T, actor: string | null, name: string, args: Record<string, unknown> = {}) => as(t, actor).query(makeFunctionReference<"query">(name), args);
const M = (t: T, actor: string | null, name: string, args: Record<string, unknown> = {}) => as(t, actor).mutation(makeFunctionReference<"mutation">(name), args);

const fill = (p: string, c: string) => `${p}${c.repeat(43).slice(0, 43)}`;
const code = (c: string) => fill("hrc_", c);
const access = (c: string) => fill("hrid_", c);
const refreshTok = (c: string) => fill("hrr_", c);
const VERIFIER = "v".repeat(20) + "-verifier-" + "x".repeat(30);
const challenge = (v: string) => createHash("sha256").update(v).digest("base64url");
const CLIENT = "c1.client.sig";
const REDIRECT = "https://claude.ai/api/mcp/auth_callback";

async function setup() {
  const t = newT();
  const transport: Transport = { query: (a, n, x) => Q(t, a, n, x), mutation: (a, n, x) => M(t, a, n, x) };
  const repo = createConvexRepo(transport);
  await t.run(async (ctx) => { for (const s of [OWNER, COLLEAGUE, INVITEE, STRANGER]) await ctx.db.insert("users", { subject: s, name: s }); });
  const w = await world(repo);
  await M(t, INVITEE, "desk:acceptInvite", { itemId: w.sealed.id });
  return { t, ...w };
}
const createCode = (t: T, actor: string | null, ws: string, c = code("a"), extra: Record<string, unknown> = {}) =>
  M(t, actor, "oauth:createCode", { workspaceId: ws, clientId: CLIENT, clientName: "Claude", redirectUri: REDIRECT, challenge: challenge(VERIFIER), scope: "read", code: c, ...extra });
const exchange = (t: T, extra: Record<string, unknown> = {}) =>
  M(t, null, "oauth:exchange", { code: code("a"), verifier: VERIFIER, clientId: CLIENT, redirectUri: REDIRECT, access: access("a"), refresh: refreshTok("a"), ...extra }) as Promise<{ ok: boolean; code?: string; scope?: string; expiresIn?: number }>;
const refresh = (t: T, extra: Record<string, unknown> = {}) =>
  M(t, null, "oauth:refresh", { refresh: refreshTok("a"), clientId: CLIENT, access: access("b"), newRefresh: refreshTok("b"), ...extra }) as Promise<{ ok: boolean }>;
const begin = (t: T, token: string) => M(t, null, "mcp:begin", { token, tool: "list_my_commitments" }) as Promise<{ ok: boolean; code?: string; items?: { id: string }[] }>;

afterEach(() => { vi.useRealTimers(); });

describe("O1 createCode", () => {
  it("needs a signed-in member and well-formed input; stores only the hash", async () => {
    const { t, ws } = await setup();
    await expect(createCode(t, null, ws.id)).rejects.toThrow();
    await expect(createCode(t, STRANGER, ws.id)).rejects.toThrow();
    await expect(createCode(t, OWNER, ws.id, "hrc_short")).rejects.toThrow();
    await expect(createCode(t, OWNER, ws.id, code("a"), { challenge: "plain" })).rejects.toThrow();
    await createCode(t, OWNER, ws.id);
    const rows = await t.run((ctx) => ctx.db.query("mcpCodes").collect());
    expect(rows.length).toBe(1);
    expect(JSON.stringify(rows)).not.toContain(code("a"));
  });
});

describe("O2 exchange", () => {
  it("swaps a good code for a working connection that is an ordinary token row", async () => {
    const { t, ws, standard, sealed } = await setup();
    await createCode(t, OWNER, ws.id);
    expect(await exchange(t)).toEqual({ ok: true, scope: "read", expiresIn: 3600 });
    const b = await begin(t, access("a"));
    expect(b.ok).toBe(true);
    const ids = b.items!.map((i) => i.id);
    expect(ids).toContain(standard.id);
    expect(ids).not.toContain(sealed.id);
    expect(JSON.stringify(b)).not.toContain(sealed.title);
    const rows = await t.run((ctx) => ctx.db.query("mcpTokens").collect());
    expect(JSON.stringify(rows)).not.toContain(access("a"));
    expect(JSON.stringify(rows)).not.toContain(refreshTok("a"));
    const listed = await Q(t, OWNER, "mcp:myTokens", { workspaceId: ws.id }) as { label: string }[];
    expect(listed.map((r) => r.label)).toEqual(["Claude"]);
  });

  it("the sealed lane holds for the sealed item's own creator through OAuth too", async () => {
    const { t, ws, sealed } = await setup();
    await createCode(t, INVITEE, ws.id);
    expect((await exchange(t)).ok).toBe(true);
    const b = await begin(t, access("a"));
    expect(b.items!.map((i) => i.id)).not.toContain(sealed.id);
    expect(JSON.stringify(b)).not.toContain(sealed.sourceQuote);
  });

  it("rejects a wrong verifier and spends the code anyway", async () => {
    const { t, ws } = await setup();
    await createCode(t, OWNER, ws.id);
    expect(await exchange(t, { verifier: "w".repeat(43) })).toEqual({ ok: false });
    expect(await exchange(t)).toEqual({ ok: false });
    expect(await begin(t, access("a"))).toEqual({ ok: false, code: "unauthorized" });
  });

  it("a code works once only", async () => {
    const { t, ws } = await setup();
    await createCode(t, OWNER, ws.id);
    expect((await exchange(t)).ok).toBe(true);
    expect(await exchange(t, { access: access("z"), refresh: refreshTok("z") })).toEqual({ ok: false });
  });

  it("needs the same client id and redirect URI", async () => {
    const { t, ws } = await setup();
    await createCode(t, OWNER, ws.id);
    expect(await exchange(t, { clientId: "c1.other.sig" })).toEqual({ ok: false });
    await createCode(t, OWNER, ws.id, code("b"));
    expect(await exchange(t, { code: code("b"), redirectUri: "https://evil.example/cb" })).toEqual({ ok: false });
  });

  it("an expired code fails", async () => {
    const { t, ws } = await setup();
    await createCode(t, OWNER, ws.id);
    await t.run(async (ctx) => { const c = (await ctx.db.query("mcpCodes").collect())[0]; await ctx.db.patch(c._id, { expiresAt: Date.now() - 1 }); });
    expect(await exchange(t)).toEqual({ ok: false });
  });

  it("fails if the person left the desk after consenting", async () => {
    const { t, ws } = await setup();
    await createCode(t, COLLEAGUE, ws.id);
    await t.run(async (ctx) => { const m = await ctx.db.query("members").withIndex("by_user", (q) => q.eq("userId", COLLEAGUE)).first(); await ctx.db.delete(m!._id); });
    expect(await exchange(t)).toEqual({ ok: false });
  });

  it("counts toward the same caps as pasted keys, checked at consent and again at exchange", async () => {
    const { t, ws } = await setup();
    await createCode(t, OWNER, ws.id);
    for (let k = 0; k < 10; k++) await M(t, OWNER, "mcp:createToken", { workspaceId: ws.id, label: "k", scope: "read", token: access(String.fromCharCode(98 + k)) });
    await expect(createCode(t, OWNER, ws.id, code("b"))).rejects.toThrow(/Conflict/);
    expect(await exchange(t)).toEqual({ ok: false, code: "too_many" });
  });

  it("the same app signing in again replaces its old connection", async () => {
    const { t, ws } = await setup();
    await createCode(t, OWNER, ws.id);
    await exchange(t);
    await createCode(t, OWNER, ws.id, code("b"));
    expect((await exchange(t, { code: code("b"), access: access("b"), refresh: refreshTok("b") })).ok).toBe(true);
    expect(await begin(t, access("a"))).toEqual({ ok: false, code: "unauthorized" });
    expect((await begin(t, access("b"))).ok).toBe(true);
    expect((await Q(t, OWNER, "mcp:myTokens", { workspaceId: ws.id }) as unknown[]).length).toBe(1);
  });

  it("caps unspent codes per person and clears spent ones", async () => {
    const { t, ws } = await setup();
    for (let k = 0; k < 10; k++) await createCode(t, OWNER, ws.id, code(String.fromCharCode(97 + k)));
    await expect(createCode(t, OWNER, ws.id, code("z"))).rejects.toThrow(/Conflict/);
    expect((await exchange(t)).ok).toBe(true);
    await createCode(t, OWNER, ws.id, code("z"));
    expect((await t.run((ctx) => ctx.db.query("mcpCodes").collect())).length).toBe(10);
  });

  it("refuses malformed inputs without touching the code", async () => {
    const { t, ws } = await setup();
    await createCode(t, OWNER, ws.id);
    expect(await exchange(t, { verifier: "short" })).toEqual({ ok: false });
    expect(await exchange(t, { access: "nope" })).toEqual({ ok: false });
    expect((await exchange(t)).ok).toBe(true);
  });
});

describe("expiry and O3 refresh", () => {
  it("the access token stops after an hour; refresh rotates both tokens", async () => {
    const { t, ws } = await setup();
    await createCode(t, OWNER, ws.id);
    await exchange(t);
    await t.run(async (ctx) => { const r = (await ctx.db.query("mcpTokens").collect())[0]; await ctx.db.patch(r._id, { expiresAt: Date.now() - 1 }); });
    expect(await begin(t, access("a"))).toEqual({ ok: false, code: "unauthorized" });
    expect(await Q(t, null, "mcp:check", { token: access("a") })).toBe(false);
    expect((await refresh(t)).ok).toBe(true);
    expect((await begin(t, access("b"))).ok).toBe(true);
    expect(await begin(t, access("a"))).toEqual({ ok: false, code: "unauthorized" });
    expect((await refresh(t, { refresh: refreshTok("b"), access: access("c"), newRefresh: refreshTok("c") })).ok).toBe(true);
    expect((await begin(t, access("c"))).ok).toBe(true);
  });

  it("a rotated refresh token shown again means a copy exists: the whole connection is revoked", async () => {
    const { t, ws } = await setup();
    await createCode(t, OWNER, ws.id);
    await exchange(t);
    expect((await refresh(t)).ok).toBe(true);
    expect(await refresh(t, { access: access("c"), newRefresh: refreshTok("c") })).toEqual({ ok: false });
    expect(await begin(t, access("b"))).toEqual({ ok: false, code: "unauthorized" });
    expect(await refresh(t, { refresh: refreshTok("b"), access: access("d"), newRefresh: refreshTok("d") })).toEqual({ ok: false });
  });

  it("a sign-in whose refresh token expired no longer fills the cap", async () => {
    const { t, ws } = await setup();
    await createCode(t, OWNER, ws.id);
    await exchange(t);
    await t.run(async (ctx) => { const r = (await ctx.db.query("mcpTokens").collect())[0]; await ctx.db.patch(r._id, { refreshExpiresAt: Date.now() - 1, clientId: "c1.old.sig" }); });
    for (let k = 0; k < 10; k++) await M(t, OWNER, "mcp:createToken", { workspaceId: ws.id, label: "k", scope: "read", token: access(String.fromCharCode(98 + k)) });
  });

  it("refuses another client, an expired refresh, a revoked connection and a removed member", async () => {
    const { t, ws } = await setup();
    await createCode(t, COLLEAGUE, ws.id);
    await exchange(t);
    expect(await refresh(t, { clientId: "c1.other.sig" })).toEqual({ ok: false });
    await t.run(async (ctx) => { const r = (await ctx.db.query("mcpTokens").collect())[0]; await ctx.db.patch(r._id, { refreshExpiresAt: Date.now() - 1 }); });
    expect(await refresh(t)).toEqual({ ok: false });
    await t.run(async (ctx) => { const r = (await ctx.db.query("mcpTokens").collect())[0]; await ctx.db.patch(r._id, { refreshExpiresAt: Date.now() + 1e6 }); });
    await t.run(async (ctx) => { const m = await ctx.db.query("members").withIndex("by_user", (q) => q.eq("userId", COLLEAGUE)).first(); await ctx.db.delete(m!._id); });
    expect(await refresh(t)).toEqual({ ok: false });
  });

  it("revoking in Settings ends the refresh token too", async () => {
    const { t, ws } = await setup();
    await createCode(t, OWNER, ws.id);
    await exchange(t);
    const [row] = await Q(t, OWNER, "mcp:myTokens", { workspaceId: ws.id }) as { id: string }[];
    await M(t, OWNER, "mcp:revokeToken", { tokenId: row.id });
    expect(await refresh(t)).toEqual({ ok: false });
    expect(await begin(t, access("a"))).toEqual({ ok: false, code: "unauthorized" });
  });
});
