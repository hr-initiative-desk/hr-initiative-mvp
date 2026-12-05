import "server-only";
// R-Tier 1. HTTP handlers for OAuth on the MCP server, with their Convex calls injected so they can be tested without a network.
import { askedScope, checkAuthorize, readClient, redirectWith, registerClient, resourceMetadata, rightResource, secret, serverMetadata, whereTo, type Scope } from "./oauth";
import { allow } from "@/lib/rateLimit";

const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "content-type, authorization, mcp-protocol-version" };
export const json = (status: number, body: unknown, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...CORS, ...extra } });
export const preflight = () => new Response(null, { status: 204, headers: CORS });
/** Metadata names the host the client called, so the resource matches the URL it was given. */
const originOf = (req: Request) => new URL(req.url).origin;
const ipOf = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";

export const protectedResource = (req: Request) => json(200, resourceMetadata(originOf(req)), { "cache-control": "public, max-age=300" });
export const authorizationServer = (req: Request) => json(200, serverMetadata(originOf(req)), { "cache-control": "public, max-age=300" });

export async function register(req: Request): Promise<Response> {
  if (!allow(`oauth-reg:${ipOf(req)}`, 20, 3_600_000)) return json(429, { error: "slow_down" });
  const raw = await req.text().catch(() => "");
  if (raw.length > 10_000) return json(400, { error: "invalid_client_metadata" });
  let body: unknown = null;
  try { body = JSON.parse(raw); } catch { return json(400, { error: "invalid_client_metadata" }); }
  const r = registerClient(body);
  if (!r.ok) return json(r.error === "temporarily_unavailable" ? 503 : 400, { error: r.error });
  return json(201, {
    client_id: r.clientId, client_id_issued_at: Math.floor(Date.now() / 1000), client_name: r.client.name, redirect_uris: r.client.redirectUris,
    grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none",
  });
}

/** For the consent page: who is asking, and where the answer goes. */
export function describeClient(req: Request): Response {
  const p = Object.fromEntries(new URL(req.url).searchParams);
  const c = checkAuthorize(p);
  if (!c.ok) return json(400, { error: c.error });
  if (!rightResource(p.resource, originOf(req))) return json(400, { error: "invalid_target" });
  const to = whereTo(c.redirectUri);
  // The page always starts on Read only: clients often ask for every scope, and propose is the person's choice to make.
  return json(200, { name: c.client.name, redirectHost: to.label, known: to.known, scope: "read", asked: askedScope(p.scope) });
}

export type AuthorizeDeps = {
  /** The signed-in person's desk id, or null when signed out or not on a desk. Uses their Clerk session, never the request body. */
  desk(): Promise<string | null>;
  createCode(a: { workspaceId: string; clientId: string; clientName: string; redirectUri: string; challenge: string; scope: Scope; code: string }): Promise<void>;
};

/** The consent page's Allow or Deny. Same-origin only; the person comes from the Clerk session. */
export async function authorize(req: Request, deps: AuthorizeDeps): Promise<Response> {
  const origin = req.headers.get("origin");
  if (!origin || origin !== new URL(req.url).origin) return json(403, { error: "access_denied" });
  let b: Record<string, string> = {};
  try { b = await req.json() as Record<string, string>; } catch { return json(400, { error: "invalid_request" }); }
  if (!b || typeof b !== "object" || Array.isArray(b) || Object.values(b).some((x) => typeof x !== "string")) return json(400, { error: "invalid_request" });
  const c = checkAuthorize(b);
  if (!c.ok) return c.redirectable ? json(200, { redirect: redirectWith(c.redirectUri, { error: c.error, state: b.state }) }) : json(400, { error: c.error });
  const redirectUri = c.redirectUri;
  if (!rightResource(b.resource, originOf(req))) return json(200, { redirect: redirectWith(redirectUri, { error: "invalid_target", state: b.state }) });
  if (b.decision !== "allow") return json(200, { redirect: redirectWith(redirectUri, { error: "access_denied", state: b.state }) });
  const workspaceId = await deps.desk().catch(() => null);
  if (!workspaceId) return json(401, { error: "login_required" });
  const scope: Scope = b.scope === "propose" ? "propose" : "read";
  const code = secret("hrc_");
  try { await deps.createCode({ workspaceId, clientId: b.client_id, clientName: c.client.name, redirectUri, challenge: b.code_challenge, scope, code }); }
  catch (e) { return /Conflict/.test(String(e)) ? json(409, { error: "too_many" }) : json(403, { error: "access_denied" }); }
  return json(200, { redirect: redirectWith(redirectUri, { code, state: b.state }) });
}

export type TokenDeps = {
  exchange(a: { code: string; verifier: string; clientId: string; redirectUri: string; access: string; refresh: string }): Promise<{ ok: boolean; scope?: string; expiresIn?: number; code?: string }>;
  refresh(a: { refresh: string; clientId: string; access: string; newRefresh: string }): Promise<{ ok: boolean; scope?: string; expiresIn?: number }>;
};

async function formOf(req: Request): Promise<Record<string, string>> {
  const raw = await req.text().catch(() => "");
  if (raw.length > 10_000) return {};
  let f: unknown;
  if ((req.headers.get("content-type") ?? "").includes("application/json")) { try { f = JSON.parse(raw); } catch { return {}; } }
  else f = Object.fromEntries(new URLSearchParams(raw));
  if (!f || typeof f !== "object" || Array.isArray(f)) return {};
  return Object.fromEntries(Object.entries(f).filter(([, v]) => typeof v === "string")) as Record<string, string>;
}

export async function token(req: Request, deps: TokenDeps): Promise<Response> {
  if (!allow(`oauth-token:${ipOf(req)}`, 60, 60_000)) return json(429, { error: "slow_down" });
  const f = await formOf(req);
  const client = readClient(f.client_id);
  if (!client) return json(401, { error: "invalid_client" });
  const access = secret("hrid_"), refresh = secret("hrr_");
  let r: { ok: boolean; scope?: string; expiresIn?: number; code?: string };
  if (f.grant_type === "authorization_code") {
    // Same default as the authorize step: a client with one registered redirect URI may leave it out.
    const redirectUri = f.redirect_uri ?? (client.redirectUris.length === 1 ? client.redirectUris[0] : "");
    if (!f.code || !f.code_verifier || !redirectUri) return json(400, { error: "invalid_request" });
    if (!rightResource(f.resource, originOf(req))) return json(400, { error: "invalid_target" });
    r = await deps.exchange({ code: f.code, verifier: f.code_verifier, clientId: f.client_id, redirectUri, access, refresh }).catch(() => ({ ok: false }));
  } else if (f.grant_type === "refresh_token") {
    if (!f.refresh_token) return json(400, { error: "invalid_request" });
    if (!rightResource(f.resource, originOf(req))) return json(400, { error: "invalid_target" });
    r = await deps.refresh({ refresh: f.refresh_token, clientId: f.client_id, access, newRefresh: refresh }).catch(() => ({ ok: false }));
  } else return json(400, { error: "unsupported_grant_type" });
  if (!r.ok) return json(400, { error: "invalid_grant", ...(r.code === "too_many" ? { error_description: "Too many connections on this desk. Revoke one in Settings." } : {}) });
  return json(200, { access_token: access, token_type: "Bearer", expires_in: r.expiresIn ?? 3600, refresh_token: refresh, scope: r.scope ?? "read" });
}
