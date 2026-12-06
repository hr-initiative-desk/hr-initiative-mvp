// OAuth token endpoint (authorization code with PKCE, refresh token rotation). Rules live in convex/oauth.ts.
import { ConvexHttpClient } from "convex/browser";
import { makeFunctionReference } from "convex/server";
import { CONVEX_URL } from "@/lib/config";
import { json, preflight, token } from "@/lib/mcp/oauthHttp";

export async function POST(req: Request) {
  if (!CONVEX_URL) return json(503, { error: "temporarily_unavailable" });
  const cx = new ConvexHttpClient(CONVEX_URL);
  return token(req, {
    exchange: (a) => cx.mutation(makeFunctionReference<"mutation">("oauth:exchange"), a) as Promise<{ ok: boolean }>,
    refresh: (a) => cx.mutation(makeFunctionReference<"mutation">("oauth:refresh"), a) as Promise<{ ok: boolean }>,
  });
}
export async function OPTIONS() { return preflight(); }
