// GET /api/connectors/callback -> the end of the sign-in round trip. Checks state, swaps the code for tokens, seals them in a cookie.
import { NextResponse, type NextRequest } from "next/server";
import { CONNECTORS } from "@/lib/connectors/registry";
import { exchange } from "@/lib/connectors/oauth";
import { currentOwner, setConnection, takePending } from "@/lib/connectors/session";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const p = await takePending();
  const to = (path: string) => NextResponse.redirect(new URL(path, req.nextUrl.origin));
  if (!p || !q.get("state") || q.get("state") !== p.state) return to(`/intake?connect_error=state`);
  const code = q.get("code");
  if (!code) return to(`${p.back}?connect_error=${p.id}`);
  try {
    const t = await exchange(p.tokenEndpoint, { code, clientId: p.clientId, redirectUri: p.redirectUri, verifier: p.verifier, resource: CONNECTORS[p.id].mcpUrl });
    await setConnection(p.id, { ...t, clientId: p.clientId, tokenEndpoint: p.tokenEndpoint, connectedAt: new Date().toISOString(), owner: await currentOwner() });
    return to(`${p.back}?connected=${p.id}`);
  } catch {
    return to(`${p.back}?connect_error=${p.id}`);
  }
}
