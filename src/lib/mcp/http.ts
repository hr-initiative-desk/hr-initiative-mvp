// R-Tier 1. The HTTP side of /api/mcp, kept out of the route file so it can be tested with a fake backend.
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { allow } from "@/lib/rateLimit";
import { parseWorkflows } from "./workflows";
import { buildServer, type Backend } from "./server";
import { mcp as m } from "@/ui/copy/mcp";

// Notes can be 30,000 characters; escaped or non-Latin text takes more bytes, so the body cap matches /api/extract.
export const MAX_BODY = 200_000;
export type Caller = { token: string; convexUrl: string };

export const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
const rpcError = (status: number, message: string, headers: Record<string, string> = {}) =>
  json(status, { jsonrpc: "2.0", error: { code: -32001, message }, id: null }, headers);

export function bearer(req: Request): string | null {
  const h = req.headers.get("authorization") ?? "";
  const m = /^Bearer\s+(hrid_[A-Za-z0-9_-]{43})\s*$/.exec(h);
  return m ? m[1] : null;
}

/** Test seam: the route's dependencies. Production uses Convex and the shared extraction chain. */
export type Deps = { caller(token: string): Caller | null; backend(caller: Caller): Backend; deskUrl(req: Request): string; /** The text of prompts/mcp-workflows.md; omitted in tests that do not use workflows. */ workflows?(): Promise<string> };

export function deskUrl(req: Request): string {
  const env = process.env.NEXT_PUBLIC_SITE_URL;
  if (env && /^https:\/\//.test(env)) return env.replace(/\/+$/, "");
  const u = new URL(req.url);
  return `${u.protocol}//${u.host}`;
}

export async function handle(req: Request, deps: Deps): Promise<Response> {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
  if (!allow(`mcp-ip:${ip}`, 120, 60_000)) return rpcError(429, m.http.tooMany);
  // RFC 9728: point clients at the sign-in metadata, so Claude on the web and ChatGPT can start OAuth from a 401.
  // The metadata URL uses the host the client called, so the resource it names matches (the SDK refuses a mismatch).
  const meta = `${new URL(req.url).origin}/.well-known/oauth-protected-resource/api/mcp`;
  const challenge = { "www-authenticate": `Bearer realm="hr-initiative-desk", resource_metadata="${meta}", scope="read"` };
  const bad = { "www-authenticate": `Bearer realm="hr-initiative-desk", error="invalid_token", resource_metadata="${meta}", scope="read"` };
  const token = bearer(req);
  if (!token) return rpcError(401, m.http.noToken, challenge);
  if (!allow(`mcp-token:${token.slice(0, 12)}`, 120, 60_000)) return rpcError(429, m.http.tooMany);
  const caller = deps.caller(token);
  if (!caller) return rpcError(503, m.http.notConfigured);
  const backend = deps.backend(caller);
  // Only a definite "no" is a 401; an outage must not look like a revoked key (clients would start a new sign-in).
  let live: boolean;
  try { live = await backend.check(); } catch { return rpcError(503, m.http.unavailable); }
  if (!live) return rpcError(401, m.http.badToken, bad);
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > MAX_BODY) return rpcError(413, m.http.tooLarge);
  const workflows = deps.workflows ? parseWorkflows(await deps.workflows().catch(() => { console.error("[mcp] workflows file unreadable; serving no prompts"); return ""; })) : undefined;
  const server = buildServer(backend, { deskUrl: deps.deskUrl(req), ...(workflows ? { workflows } : {}) });
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true, maxRequestBodySize: MAX_BODY });
  await server.connect(transport);
  try { return await transport.handleRequest(req); }
  finally { void server.close().catch(() => undefined); }
}

