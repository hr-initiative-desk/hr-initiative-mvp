import "server-only";
// Where a connection lives: one sealed, httpOnly cookie per source, plus a ten minute cookie for the sign-in round trip.
import { cookies } from "next/headers";
import { CONNECTORS, type ConnectorId } from "./registry";
import { refresh, type Tokens } from "./oauth";
import { open, seal } from "./vault";

export type Connection = Tokens & { clientId: string; tokenEndpoint: string; connectedAt: string; owner: string };
export type Pending = { id: ConnectorId; state: string; verifier: string; clientId: string; tokenEndpoint: string; redirectUri: string; back: string };

const NAME = (id: ConnectorId) => `hrid_conn_${id}`;
const PENDING = "hrid_oauth";
const base = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/" };

/** Who this browser is now: the signed-in Clerk user, or "guest". A connection made by someone else is never used. */
export async function currentOwner(): Promise<string> {
  if (!(process.env.CLERK_SECRET_KEY && process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY)) return "guest";
  const { auth } = await import("@clerk/nextjs/server");
  return (await auth()).userId ?? "guest";
}
export async function getConnection(id: ConnectorId) {
  const c = open<Connection>((await cookies()).get(NAME(id))?.value);
  return c && c.owner === (await currentOwner()) ? c : null;
}
/** Browsers drop cookies over 4 KB without a word, so refuse instead of reporting a connection that was never kept. */
export const COOKIE_MAX = 3_900;
export async function setConnection(id: ConnectorId, c: Connection) {
  const v = seal(c);
  if (v.length > COOKIE_MAX) throw new Error("token_too_large");
  (await cookies()).set(NAME(id), v, { ...base, maxAge: 60 * 60 * 24 * 30 });
}
export async function dropConnection(id: ConnectorId) { (await cookies()).delete(NAME(id)); }

export async function setPending(p: Pending) { (await cookies()).set(PENDING, seal(p), { ...base, maxAge: 600 }); }
export async function takePending(): Promise<Pending | null> {
  const jar = await cookies();
  const p = open<Pending>(jar.get(PENDING)?.value);
  jar.delete(PENDING);
  return p;
}

/** A usable access token, refreshed a minute before it expires and saved back. "reconnect" means sign in again;
 *  "down" means the source's token endpoint failed for another reason, so the next check tries again. */
export async function freshToken(id: ConnectorId): Promise<string | "reconnect" | "down"> {
  const c = await getConnection(id);
  if (!c) return "reconnect";
  if (!c.expiresAt || c.expiresAt - Date.now() > 60_000) return c.access;
  if (!c.refresh) return "reconnect";
  try {
    const t = await refresh(c.tokenEndpoint, { refresh: c.refresh, clientId: c.clientId, resource: CONNECTORS[id].mcpUrl });
    await setConnection(id, { ...c, ...t });
    return t.access;
  } catch (e) {
    return /token_(400|401)/.test(String(e)) ? "reconnect" : "down";
  }
}

/** Only same-site paths come back from a sign-in, so the round trip cannot be turned into an open redirect. */
export const safeBack = (s: string | null) => (s && /^\/[a-z/]*$/i.test(s) && !s.startsWith("//") ? s : "/intake");
