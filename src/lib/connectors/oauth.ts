import "server-only";
// OAuth 2.1 for remote MCP servers, as the MCP authorization spec lays it out: protected resource metadata, authorization
// server metadata, dynamic client registration, PKCE (S256) and the resource indicator. No vendor app or API key to set up.
import { createHash, randomBytes } from "node:crypto";

export type AuthServer = { authorization_endpoint: string; token_endpoint: string; registration_endpoint?: string; scopes_supported?: string[]; revocation_endpoint?: string };
export type Tokens = { access: string; refresh: string | null; expiresAt: number | null };

const b64url = (b: Buffer) => b.toString("base64url");
export function pkce() {
  const verifier = b64url(randomBytes(32));
  return { verifier, challenge: b64url(createHash("sha256").update(verifier).digest()) };
}
export const nonce = () => b64url(randomBytes(18));

async function json<T>(res: Response, what: string): Promise<T> {
  if (!res.ok) throw new Error(`${what}_${res.status}`);
  return (await res.json()) as T;
}

/** Finds the authorization server and the scopes the MCP server asks for. */
export async function discover(mcpUrl: string): Promise<{ as: AuthServer; issuer: string; scopes: string[] }> {
  const origin = new URL(mcpUrl).origin;
  const prm = await json<{ authorization_servers?: string[]; scopes_supported?: string[] }>(await fetch(`${origin}/.well-known/oauth-protected-resource`, { cache: "no-store" }), "prm");
  const issuer = prm.authorization_servers?.[0] ?? origin;
  const base = new URL(issuer);
  const path = base.pathname === "/" ? "" : base.pathname;
  const as = await json<AuthServer & { issuer?: string }>(await fetch(`${base.origin}/.well-known/oauth-authorization-server${path}`, { cache: "no-store" }), "asm");
  // RFC 8414: the metadata must name the issuer we asked, and every endpoint must be https.
  if (as.issuer && as.issuer.replace(/\/$/, "") !== issuer.replace(/\/$/, "")) throw new Error("issuer_mismatch");
  for (const u of [as.authorization_endpoint, as.token_endpoint, as.registration_endpoint]) if (u && !u.startsWith("https://")) throw new Error("insecure_endpoint");
  const scopes = [...(prm.scopes_supported ?? [])];
  if (as.scopes_supported?.includes("offline_access")) scopes.push("offline_access"); // ask for a refresh token where offered
  return { as, issuer, scopes };
}

/** Dynamic client registration (RFC 7591): a public client with PKCE, so there is no client secret to keep. */
export async function register(as: AuthServer, redirectUri: string): Promise<string> {
  if (!as.registration_endpoint) throw new Error("no_registration");
  const res = await fetch(as.registration_endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ client_name: "HR Initiative Desk", redirect_uris: [redirectUri], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" }),
  });
  return (await json<{ client_id: string }>(res, "register")).client_id;
}

export function authorizeUrl(as: AuthServer, p: { clientId: string; redirectUri: string; challenge: string; state: string; scopes: string[]; resource: string }): string {
  const u = new URL(as.authorization_endpoint);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("client_id", p.clientId);
  u.searchParams.set("redirect_uri", p.redirectUri);
  u.searchParams.set("code_challenge", p.challenge);
  u.searchParams.set("code_challenge_method", "S256");
  u.searchParams.set("state", p.state);
  u.searchParams.set("resource", p.resource);
  if (p.scopes.length) u.searchParams.set("scope", p.scopes.join(" "));
  return u.toString();
}

type TokenAnswer = { access_token: string; refresh_token?: string; expires_in?: number };
const toTokens = (t: TokenAnswer, keepRefresh: string | null = null): Tokens => ({
  access: t.access_token,
  refresh: t.refresh_token ?? keepRefresh,
  expiresAt: t.expires_in ? Date.now() + t.expires_in * 1000 : null,
});

async function tokenCall(endpoint: string, form: Record<string, string>): Promise<TokenAnswer> {
  const res = await fetch(endpoint, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" }, body: new URLSearchParams(form) });
  return json<TokenAnswer>(res, "token");
}

export async function exchange(tokenEndpoint: string, p: { code: string; clientId: string; redirectUri: string; verifier: string; resource: string }): Promise<Tokens> {
  return toTokens(await tokenCall(tokenEndpoint, { grant_type: "authorization_code", code: p.code, client_id: p.clientId, redirect_uri: p.redirectUri, code_verifier: p.verifier, resource: p.resource }));
}

export async function refresh(tokenEndpoint: string, p: { refresh: string; clientId: string; resource: string }): Promise<Tokens> {
  return toTokens(await tokenCall(tokenEndpoint, { grant_type: "refresh_token", refresh_token: p.refresh, client_id: p.clientId, resource: p.resource }), p.refresh);
}
