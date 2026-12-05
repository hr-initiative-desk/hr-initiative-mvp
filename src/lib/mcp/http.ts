// R-Tier 1. The HTTP side of /api/mcp, kept out of the route file so it can be tested with a fake backend.
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { allow } from "@/lib/rateLimit";
import { buildServer, type Backend } from "./server";

export const MAX_BODY = 64_000;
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
export type Deps = { caller(token: string): Caller | null; backend(caller: Caller): Backend; deskUrl(req: Request): string };

export function deskUrl(req: Request): string {
  const env = process.env.NEXT_PUBLIC_SITE_URL;
  if (env && /^https:\/\//.test(env)) return env.replace(/\/+$/, "");
  const u = new URL(req.url);
  return `${u.protocol}//${u.host}`;
}

export async function handle(req: Request, deps: Deps): Promise<Response> {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
  if (!allow(`mcp-ip:${ip}`, 120, 60_000)) return rpcError(429, "Too many requests");
  const challenge = { "www-authenticate": `Bearer realm="hr-initiative-desk", error="invalid_token"` };
  const token = bearer(req);
  if (!token) return rpcError(401, "Missing or malformed token. Create one in the desk: Settings, Connect Claude or ChatGPT.", challenge);
  if (!allow(`mcp-token:${token.slice(0, 12)}`, 120, 60_000)) return rpcError(429, "Too many requests");
  const caller = deps.caller(token);
  if (!caller) return rpcError(503, "The desk is not configured on this server.");
  const backend = deps.backend(caller);
  if (!(await backend.check().catch(() => false))) return rpcError(401, "This token is not valid or was revoked.", challenge);
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > MAX_BODY) return rpcError(413, "Request too large");
  const server = buildServer(backend, { deskUrl: deps.deskUrl(req) });
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true, maxRequestBodySize: MAX_BODY });
  await server.connect(transport);
  try { return await transport.handleRequest(req); }
  finally { void server.close().catch(() => undefined); }
}

