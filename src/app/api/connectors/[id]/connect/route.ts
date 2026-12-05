// GET /api/connectors/:id/connect -> starts the person's own sign-in with Granola or Tactiq (OAuth 2.1, DCR, PKCE).
import { NextResponse, type NextRequest } from "next/server";
import { CONNECTORS, isConnectorId } from "@/lib/connectors/registry";
import { authorizeUrl, discover, nonce, pkce, register } from "@/lib/connectors/oauth";
import { safeBack, setPending } from "@/lib/connectors/session";
import { vaultReady } from "@/lib/connectors/vault";

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const back = safeBack(req.nextUrl.searchParams.get("back"));
  const fail = (why: string) => NextResponse.redirect(new URL(`${back}?connect_error=${encodeURIComponent(why)}`, req.nextUrl.origin));
  if (!isConnectorId(id)) return fail("unknown");
  if (!vaultReady()) return fail("not_ready");
  const c = CONNECTORS[id];
  try {
    const redirectUri = `${req.nextUrl.origin}/api/connectors/callback`;
    const { as, scopes } = await discover(c.mcpUrl);
    const clientId = await register(as, redirectUri);
    const { verifier, challenge } = pkce();
    const state = nonce();
    await setPending({ id, state, verifier, clientId, tokenEndpoint: as.token_endpoint, redirectUri, back });
    return NextResponse.redirect(authorizeUrl(as, { clientId, redirectUri, challenge, state, scopes, resource: c.mcpUrl }));
  } catch {
    return fail(id);
  }
}
