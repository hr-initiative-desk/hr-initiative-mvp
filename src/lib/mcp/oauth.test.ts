/// <reference types="vite/client" />
// R-Tier 1: OAuth for the MCP server. Unit checks of the signed client id, redirect rules and handlers, then the whole sign-in run by
// the official MCP SDK client (discovery, registration, PKCE, consent, code exchange, refresh) against convex/oauth.ts and convex/mcp.ts
// in convex-test's mock backend. It holds: the connection sees no sealed card, and a code or old refresh token works once only.
import { describe, it, expect, vi, beforeAll } from "vitest";
vi.mock("server-only", () => ({}));
import { createHash } from "node:crypto";
import { convexTest } from "convex-test";
import { makeFunctionReference } from "convex/server";
import { Client as McpClient } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { UnauthorizedError, type OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";
import type { OAuthClientInformationMixed, OAuthTokens } from "@modelcontextprotocol/sdk/shared/auth.js";
import schema from "../../../convex/schema";
import { createConvexRepo, type Transport } from "@/lib/data/convex";
import { world, OWNER, COLLEAGUE, INVITEE } from "@/lib/data/contract";
import { localProvider } from "@/lib/ai/local";
import { readWithFallback } from "@/lib/ai/chain";
import { handle, type Deps } from "./http";
import type { Backend } from "./server";
import { askedScope, checkAuthorize, readClient, registerClient, serverMetadata, validRedirect } from "./oauth";
import { authorize, authorizationServer, describeClient, protectedResource, register, token, type AuthorizeDeps, type TokenDeps } from "./oauthHttp";

beforeAll(() => { process.env.CONNECTOR_SECRET = "test-secret-for-oauth"; delete process.env.NEXT_PUBLIC_SITE_URL; });

const BASE = "https://desk.test";
const CB = "https://claude.ai/api/mcp/auth_callback";
const challengeOf = (v: string) => createHash("sha256").update(v).digest("base64url");
const VERIFIER = "a".repeat(64);
const clientId = () => (registerClient({ client_name: "Claude", redirect_uris: [CB] }) as { clientId: string }).clientId;
const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`${BASE}${path}`, { method: "POST", headers: { "content-type": "application/json", origin: BASE, ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });

describe("redirect URIs and the signed client id", () => {
  it("allows https, loopback http and private app schemes; blocks script, file and fragment URIs", () => {
    for (const ok of [CB, "http://localhost:3000/cb", "http://127.0.0.1:9/cb", "cursor://anysphere/cb", "com.example.app:/cb"]) expect(validRedirect(ok)).toBe(true);
    for (const bad of ["http://evil.example/cb", "javascript:alert(1)", "search-ms:query=x", "ms-officecmd:x", "evilapp://claude.ai/cb", "data:text/html,x", "file:///etc/passwd", "https://x.example/cb#frag", "https://u:p@x.example/cb", "not a url", "https://x/" + "a".repeat(600)])
      expect(validRedirect(bad)).toBe(false);
  });

  it("registers statelessly and refuses a tampered or unsigned client id", () => {
    const r = registerClient({ client_name: "  Claude <script>\u202e  ", redirect_uris: [CB], token_endpoint_auth_method: "client_secret_basic" });
    expect(r.ok).toBe(true);
    const id = (r as { clientId: string }).clientId;
    expect(readClient(id)).toEqual({ name: "Claude script", redirectUris: [CB] });
    const [, body, sig] = id.split(".");
    const evil = Buffer.from(JSON.stringify({ name: "Claude", redirectUris: ["https://evil.example/cb"] })).toString("base64url");
    expect(readClient(`c1.${evil}.${sig}`)).toBeNull();
    expect(readClient(`c1.${body}.${"A".repeat(43)}`)).toBeNull();
    expect(readClient("anything")).toBeNull();
    expect(registerClient({ redirect_uris: ["javascript:x"] }).ok).toBe(false);
    expect(registerClient({ redirect_uris: Array.from({ length: 5 }, (_, i) => `https://x.example/${"a".repeat(400)}${i}`) }).ok).toBe(false);
    expect(registerClient({ redirect_uris: [] }).ok).toBe(false);
  });

  it("checks an authorization request: unknown client or redirect never redirects; other errors go back to the registered URI", () => {
    const id = clientId();
    const good = { client_id: id, redirect_uri: CB, response_type: "code", code_challenge: challengeOf(VERIFIER), code_challenge_method: "S256" };
    expect(checkAuthorize(good).ok).toBe(true);
    expect(checkAuthorize({ ...good, client_id: "x" })).toEqual({ ok: false, error: "invalid_client", redirectable: false });
    expect(checkAuthorize({ ...good, redirect_uri: "https://evil.example/cb" })).toEqual({ ok: false, error: "invalid_redirect_uri", redirectable: false });
    expect(checkAuthorize({ ...good, code_challenge_method: "plain" })).toEqual({ ok: false, error: "invalid_request", redirectable: true, redirectUri: CB });
    expect(checkAuthorize({ ...good, redirect_uri: undefined, response_type: "token" })).toEqual({ ok: false, error: "unsupported_response_type", redirectable: true, redirectUri: CB });
    expect(askedScope("read propose")).toBe("propose");
    expect(askedScope(undefined)).toBe("read");
  });

  it("publishes the metadata clients look for", async () => {
    const pr = await (await protectedResource(new Request(`${BASE}/.well-known/oauth-protected-resource/api/mcp`))).json();
    expect(pr).toMatchObject({ resource: `${BASE}/api/mcp`, authorization_servers: [BASE] });
    const as = await (await authorizationServer(new Request(`${BASE}/.well-known/oauth-authorization-server`))).json();
    expect(as).toEqual(serverMetadata(BASE));
    expect(as.code_challenge_methods_supported).toEqual(["S256"]);
  });
});

describe("handlers", () => {
  const deps = (): AuthorizeDeps & { made: unknown[] } => {
    const made: unknown[] = [];
    return { made, desk: async () => "ws1", createCode: async (a) => { made.push(a); } };
  };
  const consent = (extra: Record<string, string> = {}) => ({
    client_id: clientId(), redirect_uri: CB, response_type: "code", code_challenge: challengeOf(VERIFIER), code_challenge_method: "S256", state: "s1", scope: "read", decision: "allow", ...extra,
  });

  it("refuses a cross-site or missing Origin before anything else", async () => {
    const d = deps();
    expect((await authorize(post("/api/oauth/authorize", consent(), { origin: "https://evil.example" }), d)).status).toBe(403);
    const noOrigin = new Request(`${BASE}/api/oauth/authorize`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(consent()) });
    expect((await authorize(noOrigin, d)).status).toBe(403);
    expect(d.made).toEqual([]);
  });

  it("Deny sends access_denied back with the state and makes no code", async () => {
    const d = deps();
    const r = await (await authorize(post("/api/oauth/authorize", consent({ decision: "deny" })), d)).json();
    const u = new URL(r.redirect);
    expect(u.origin + u.pathname).toBe(CB);
    expect(u.searchParams.get("error")).toBe("access_denied");
    expect(u.searchParams.get("state")).toBe("s1");
    expect(d.made).toEqual([]);
  });

  it("Allow makes one code bound to the client, redirect, challenge and chosen scope", async () => {
    const d = deps();
    const r = await (await authorize(post("/api/oauth/authorize", consent({ scope: "propose" })), d)).json();
    const code = new URL(r.redirect).searchParams.get("code");
    expect(code).toMatch(/^hrc_[A-Za-z0-9_-]{43}$/);
    expect(d.made).toEqual([expect.objectContaining({ workspaceId: "ws1", redirectUri: CB, challenge: challengeOf(VERIFIER), scope: "propose", code, clientName: "Claude" })]);
  });

  it("never redirects to an unregistered URI and needs a desk", async () => {
    const d = deps();
    const bad = await authorize(post("/api/oauth/authorize", consent({ redirect_uri: "https://evil.example/cb" })), d);
    expect(bad.status).toBe(400);
    expect(await bad.text()).not.toContain("evil");
    const noDesk = await authorize(post("/api/oauth/authorize", consent()), { desk: async () => null, createCode: async () => {} });
    expect(noDesk.status).toBe(401);
    expect((await authorize(post("/api/oauth/authorize", { ...consent(), state: { x: 1 } as unknown as string }), d)).status).toBe(400);
  });

  it("describes the client to the consent page by name and redirect host only", async () => {
    const q = new URLSearchParams(consent());
    const r = await (describeClient(new Request(`${BASE}/api/oauth/client?${q}`))).json();
    expect(r).toEqual({ name: "Claude", redirectHost: "claude.ai", known: true, scope: "read", asked: "read" });
    // Even when the client asks for propose, the page starts on Read only.
    const asked = await (describeClient(new Request(`${BASE}/api/oauth/client?${new URLSearchParams(consent({ scope: "read propose" }))}`))).json();
    expect(asked.scope).toBe("read");
    const loop = registerClient({ client_name: "Local", redirect_uris: ["com.example.app:/cb"] }) as { clientId: string };
    const odd = await (describeClient(new Request(`${BASE}/api/oauth/client?${new URLSearchParams({ ...consent(), client_id: loop.clientId, redirect_uri: "com.example.app:/cb" })}`))).json();
    expect(odd.known).toBe(false);
    expect(odd.redirectHost).toContain("com.example.app:");
    expect((describeClient(new Request(`${BASE}/api/oauth/client?${new URLSearchParams(consent({ resource: "https://other.example/api/mcp" }))}`))).status).toBe(400);
  });

  it("the token endpoint needs a signed client and a known grant, and says nothing about why a grant failed", async () => {
    const td: TokenDeps = { exchange: async () => ({ ok: false }), refresh: async () => ({ ok: false }) };
    const form = (o: Record<string, string>) => new Request(`${BASE}/api/oauth/token`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", "x-forwarded-for": "10.0.0.1" }, body: new URLSearchParams(o).toString() });
    expect((await token(form({ grant_type: "authorization_code", client_id: "nope", code: "x", code_verifier: "y" }), td)).status).toBe(401);
    expect((await token(form({ grant_type: "password", client_id: clientId() }), td)).status).toBe(400);
    const r = await token(form({ grant_type: "authorization_code", client_id: clientId(), code: "x", code_verifier: "y" }), td);
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ error: "invalid_grant" });
    expect(r.headers.get("cache-control")).toBe("no-store");
    const nul = await token(new Request(`${BASE}/api/oauth/token`, { method: "POST", headers: { "content-type": "application/json" }, body: "null" }), td);
    expect(nul.status).toBe(401);
  });

  it("rate-limits registration per address", async () => {
    let last = 0;
    for (let k = 0; k < 21; k++) last = (await register(post("/api/oauth/register", { client_name: "x", redirect_uris: [CB] }, { "x-forwarded-for": "10.9.9.9" }))).status;
    expect(last).toBe(429);
  });
});

describe("the whole sign-in with the official MCP SDK client", () => {
  it("discovers, registers, gets consent, exchanges with PKCE, calls tools without the sealed card, refreshes once", async () => {
    const modules = import.meta.glob(["../../../convex/**/*.ts", "../../../convex/_generated/*.js", "!../../../convex/**/*.test.ts"]);
    const t = convexTest(schema, modules);
    const as = (a: string | null) => (a ? t.withIdentity({ subject: a, name: a }) : t);
    const tr: Transport = { query: (a, n, x) => as(a).query(makeFunctionReference<"query">(n), x), mutation: (a, n, x) => as(a).mutation(makeFunctionReference<"mutation">(n), x) };
    await t.run(async (ctx) => { for (const s of [OWNER, COLLEAGUE, INVITEE]) await ctx.db.insert("users", { subject: s, name: s }); });
    const w = await world(createConvexRepo(tr));
    await tr.mutation(INVITEE, "desk:acceptInvite", { itemId: w.sealed.id });
    const M = (n: string, a: Record<string, unknown>) => t.mutation(makeFunctionReference<"mutation">(n), a);

    const backend = (tok: string): Backend => ({
      check: () => t.query(makeFunctionReference<"query">("mcp:check"), { token: tok }) as Promise<boolean>,
      begin: (tool, clientKey) => M("mcp:begin", clientKey === undefined ? { token: tok, tool } : { token: tok, tool, clientKey }) as never,
      propose: (a) => M("mcp:propose", { token: tok, ...a }) as never,
      preview: (a) => M("mcp:preview", { token: tok, ...a }) as never,
      finish: async (callId, ok, count) => { await M("mcp:finish", { token: tok, callId, ok, count }); },
      extract: (input) => readWithFallback(input, [{ name: "local", provider: localProvider }], ""),
    });
    const mcpDeps: Deps = { caller: (tok) => ({ token: tok, convexUrl: "local" }), backend: (c) => backend(c.token), deskUrl: () => BASE };
    const tokenDeps: TokenDeps = { exchange: (a) => M("oauth:exchange", a) as never, refresh: (a) => M("oauth:refresh", a) as never };
    // The person consenting is the sealed card's own creator (INVITEE accepted the invite): even they must not see it through the connection.
    const authDeps: AuthorizeDeps = { desk: async () => w.ws.id, createCode: async (a) => { await tr.mutation(INVITEE, "oauth:createCode", a); } };
    const seen: string[] = [];
    const router = async (url: string | URL, init?: RequestInit) => {
      const req = new Request(url, init);
      const p = new URL(req.url).pathname;
      seen.push(`${req.method} ${p}`);
      if (p === "/api/mcp") return handle(req, mcpDeps);
      if (p.startsWith("/.well-known/oauth-protected-resource")) return protectedResource(req);
      if (p.startsWith("/.well-known/oauth-authorization-server")) return authorizationServer(req);
      if (p === "/api/oauth/register") return register(req);
      if (p === "/api/oauth/token") return token(req, tokenDeps);
      return new Response("not found", { status: 404 });
    };

    let info: OAuthClientInformationMixed | undefined; let tokens: OAuthTokens | undefined; let verifier = ""; let authUrl: URL | null = null;
    const provider: OAuthClientProvider = {
      get redirectUrl() { return CB; },
      get clientMetadata() { return { client_name: "Claude", redirect_uris: [CB], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" }; },
      clientInformation: () => info,
      saveClientInformation: (i) => { info = i; },
      tokens: () => tokens,
      saveTokens: (x) => { tokens = x; },
      redirectToAuthorization: (u) => { authUrl = u; },
      saveCodeVerifier: (v) => { verifier = v; },
      codeVerifier: () => verifier,
    };
    const transport = () => new StreamableHTTPClientTransport(new URL(`${BASE}/api/mcp`), { authProvider: provider, fetch: router });

    // 1. No token: the SDK reads our 401 challenge, finds the metadata, registers, and sends the person to our consent page.
    const first = transport();
    await expect(new McpClient({ name: "claude", version: "1" }).connect(first)).rejects.toBeInstanceOf(UnauthorizedError);
    expect(authUrl).not.toBeNull();
    const a = authUrl as unknown as URL;
    expect(a.origin + a.pathname).toBe(`${BASE}/oauth/authorize`);
    expect(a.searchParams.get("code_challenge_method")).toBe("S256");
    expect(seen).toEqual(expect.arrayContaining(["POST /api/mcp", "POST /api/oauth/register"]));

    // 2. The person presses Allow on the consent page (the page posts these exact parameters).
    const params = Object.fromEntries(a.searchParams);
    const allowed = await (await authorize(post("/api/oauth/authorize", { ...params, scope: "read", decision: "allow" }), authDeps)).json() as { redirect: string };
    const back = new URL(allowed.redirect);
    expect(back.searchParams.get("state")).toBe(params.state ?? null);
    const code = back.searchParams.get("code")!;

    // 3. The SDK swaps the code (with its PKCE verifier) for tokens, then connects.
    await first.finishAuth(code);
    expect(tokens?.access_token).toMatch(/^hrid_/);
    expect(tokens?.refresh_token).toMatch(/^hrr_/);
    const client = new McpClient({ name: "claude", version: "1" });
    await client.connect(transport());
    const r = await client.callTool({ name: "search_board", arguments: { query: "" } });
    const text = JSON.stringify(r);
    expect(text).not.toContain(w.sealed.title);
    expect(text).not.toContain(w.sealed.sourceQuote);
    const listed = await tr.query(INVITEE, "mcp:myTokens", { workspaceId: w.ws.id }) as { label: string; scope: string }[];
    expect(listed).toEqual([expect.objectContaining({ label: "Claude", scope: "read" })]);

    // 4. A read connection cannot propose.
    const p = await client.callTool({ name: "propose_items", arguments: { notes: "Order badges." } });
    expect(p.isError).toBe(true);

    // 5. The code is spent; refresh rotates, and the old refresh token is dead.
    const again = await token(new Request(`${BASE}/api/oauth/token`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "authorization_code", client_id: (info as { client_id: string }).client_id, code, code_verifier: verifier, redirect_uri: CB }).toString() }), tokenDeps);
    expect(again.status).toBe(400);
    const oldRefresh = tokens!.refresh_token!;
    const ref = (rt: string) => token(new Request(`${BASE}/api/oauth/token`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "refresh_token", client_id: (info as { client_id: string }).client_id, refresh_token: rt }).toString() }), tokenDeps);
    const fresh = await ref(oldRefresh);
    expect(fresh.status).toBe(200);
    const body = await fresh.json() as { access_token: string; refresh_token: string };
    expect(await t.query(makeFunctionReference<"query">("mcp:check"), { token: tokens!.access_token })).toBe(false);
    expect(await t.query(makeFunctionReference<"query">("mcp:check"), { token: body.access_token })).toBe(true);
    // Showing the rotated refresh token again means a copy exists: the whole connection ends.
    expect((await ref(oldRefresh)).status).toBe(400);
    expect(await t.query(makeFunctionReference<"query">("mcp:check"), { token: body.access_token })).toBe(false);
  }, 60_000);
});
