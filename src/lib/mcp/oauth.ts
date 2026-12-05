import "server-only";
// R-Tier 1. The Next side of OAuth for the MCP server (docs/MCP.md, "Sign in from Claude or ChatGPT").
// Client registration is stateless: the client id is the client's name and redirect URIs, signed with a server secret, so nobody can
// change where codes go and nothing is stored until a person consents. Secrets (codes, tokens) are made here with node:crypto and
// only their hashes reach Convex (convex/oauth.ts), which holds every rule.
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export type Client = { name: string; redirectUris: string[] };
export const SCOPES = ["read", "propose"] as const;
export type Scope = (typeof SCOPES)[number];

function key(): Buffer | null {
  const secret = process.env.CONNECTOR_SECRET || process.env.CLERK_SECRET_KEY;
  return secret ? createHash("sha256").update(`hrid-mcp-oauth:v1:${secret}`).digest() : null;
}
export const oauthReady = () => key() !== null;

/** Private app schemes we accept: known MCP desktop apps, or a reverse domain name (RFC 8252 section 7.1). Never OS handlers like search-ms. */
const APP_SCHEMES = new Set(["cursor", "vscode", "vscode-insiders", "claude", "windsurf", "zed"]);
/** https anywhere, http only on loopback (RFC 8252), or an allowed private app scheme. No fragments, no user info. */
export function validRedirect(uri: string): boolean {
  if (typeof uri !== "string" || uri.length > 500) return false;
  let u: URL;
  try { u = new URL(uri); } catch { return false; }
  if (u.hash || u.username || u.password) return false;
  const scheme = u.protocol.slice(0, -1).toLowerCase();
  if (scheme === "https") return true;
  if (scheme === "http") return ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
  return APP_SCHEMES.has(scheme) || /^[a-z][a-z0-9-]*(\.[a-z0-9-]+)+$/.test(scheme);
}

// Control, bidi and zero-width characters out, so a name cannot reorder or hide text on the consent page.
const clean = (s: string) => s.normalize("NFC").replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff<>]/g, "").trim().slice(0, 60);
/** Redirect hosts of apps we know; any other app is shown as unverified on the consent page. */
const KNOWN_HOSTS = new Set(["claude.ai", "chatgpt.com", "chat.openai.com"]);
export function whereTo(uri: string): { label: string; known: boolean } {
  const u = new URL(uri);
  if (u.protocol === "https:") return { label: u.host, known: KNOWN_HOSTS.has(u.hostname) };
  if (u.protocol === "http:") return { label: `this computer (${u.host})`, known: true };
  return { label: `${u.protocol}//${u.host}`, known: false };
}

export function registerClient(input: unknown): { ok: true; clientId: string; client: Client } | { ok: false; error: string } {
  const b = (input ?? {}) as { redirect_uris?: unknown; client_name?: unknown; token_endpoint_auth_method?: unknown };
  const uris = Array.isArray(b.redirect_uris) ? b.redirect_uris : [];
  if (!uris.length || uris.length > 5 || !uris.every((u): u is string => typeof u === "string" && validRedirect(u))) return { ok: false, error: "invalid_redirect_uri" };
  // RFC 7591 lets the server pick: every client here is public, so whatever was asked, it is registered as "none".
  if (uris.join("").length > 1_200) return { ok: false, error: "invalid_redirect_uri" };
  const k = key();
  if (!k) return { ok: false, error: "temporarily_unavailable" };
  const client: Client = { name: clean(typeof b.client_name === "string" ? b.client_name : "") || "Connected app", redirectUris: uris };
  const body = Buffer.from(JSON.stringify(client)).toString("base64url");
  return { ok: true, clientId: `c1.${body}.${createHmac("sha256", k).update(body).digest("base64url")}`, client };
}

export function readClient(clientId: unknown): Client | null {
  const k = key();
  if (!k || typeof clientId !== "string" || clientId.length > 2_000) return null;
  const m = /^c1\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]{43})$/.exec(clientId);
  if (!m) return null;
  const want = createHmac("sha256", k).update(m[1]).digest();
  const got = Buffer.from(m[2], "base64url");
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  try {
    const c = JSON.parse(Buffer.from(m[1], "base64url").toString("utf8")) as Client;
    return typeof c.name === "string" && Array.isArray(c.redirectUris) ? c : null;
  } catch { return null; }
}

export const secret = (prefix: "hrid_" | "hrc_" | "hrr_") => `${prefix}${randomBytes(32).toString("base64url")}`;

/** RFC 9728 and RFC 8414 metadata. */
export function resourceMetadata(base: string) {
  return { resource: `${base}/api/mcp`, authorization_servers: [base], scopes_supported: [...SCOPES], bearer_methods_supported: ["header"], resource_name: "HR Initiative Desk" };
}
export function serverMetadata(base: string) {
  return {
    issuer: base,
    authorization_endpoint: `${base}/oauth/authorize`,
    token_endpoint: `${base}/api/oauth/token`,
    registration_endpoint: `${base}/api/oauth/register`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    scopes_supported: [...SCOPES],
  };
}

/** The scope a client asked for: "propose" only when it asked for it by name; anything else is read. */
export const askedScope = (s: unknown): Scope => (typeof s === "string" && s.split(/\s+/).includes("propose") ? "propose" : "read");
/** RFC 8707: a resource, when given, must be this server's MCP endpoint. */
export const rightResource = (resource: string | null | undefined, base: string) => !resource || resource.replace(/\/+$/, "") === `${base}/api/mcp`;

/** Parameters of an authorization request, checked against the signed client. */
export function checkAuthorize(p: Record<string, string | null | undefined>):
  | { ok: true; client: Client; redirectUri: string }
  | { ok: false; error: string; redirectable: false }
  | { ok: false; error: string; redirectable: true; redirectUri: string } {
  const client = readClient(p.client_id);
  if (!client) return { ok: false, error: "invalid_client", redirectable: false };
  const redirectUri = p.redirect_uri ?? (client.redirectUris.length === 1 ? client.redirectUris[0] : "");
  if (!redirectUri || !client.redirectUris.includes(redirectUri)) return { ok: false, error: "invalid_redirect_uri", redirectable: false };
  // Only now, with a redirect URI the signed client registered, may an error go back to the client.
  if (p.response_type !== "code") return { ok: false, error: "unsupported_response_type", redirectable: true, redirectUri };
  if (p.code_challenge_method !== "S256" || !/^[A-Za-z0-9_-]{43}$/.test(p.code_challenge ?? "")) return { ok: false, error: "invalid_request", redirectable: true, redirectUri };
  if ((p.state ?? "").length > 500) return { ok: false, error: "invalid_request", redirectable: true, redirectUri };
  return { ok: true, client, redirectUri };
}

export function redirectWith(redirectUri: string, params: Record<string, string | undefined>): string {
  const u = new URL(redirectUri);
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") u.searchParams.set(k, v);
  return u.toString();
}
