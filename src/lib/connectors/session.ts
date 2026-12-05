import "server-only";
// Where a connection lives: one sealed, httpOnly cookie per source, plus a ten minute cookie for the sign-in round trip.
import { cookies } from "next/headers";
import { CONNECTORS, type ConnectorId } from "./registry";
import { refresh, type Tokens } from "./oauth";
import { open, seal } from "./vault";

export type Connection = Tokens & { clientId: string; tokenEndpoint: string; connectedAt: string };
export type Pending = { id: ConnectorId; state: string; verifier: string; clientId: string; tokenEndpoint: string; redirectUri: string; back: string };

const NAME = (id: ConnectorId) => `hrid_conn_${id}`;
const PENDING = "hrid_oauth";
const base = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/" };

export async function getConnection(id: ConnectorId) { return open<Connection>((await cookies()).get(NAME(id))?.value); }
export async function setConnection(id: ConnectorId, c: Connection) { (await cookies()).set(NAME(id), seal(c), { ...base, maxAge: 60 * 60 * 24 * 30 }); }
export async function dropConnection(id: ConnectorId) { (await cookies()).delete(NAME(id)); }

export async function setPending(p: Pending) { (await cookies()).set(PENDING, seal(p), { ...base, maxAge: 600 }); }
export async function takePending(): Promise<Pending | null> {
  const jar = await cookies();
  const p = open<Pending>(jar.get(PENDING)?.value);
  jar.delete(PENDING);
  return p;
}

/** A usable access token: refreshed a minute before it expires, and saved back. Null means sign in again. */
export async function freshToken(id: ConnectorId): Promise<string | null> {
  const c = await getConnection(id);
  if (!c) return null;
  if (!c.expiresAt || c.expiresAt - Date.now() > 60_000) return c.access;
  if (!c.refresh) return null;
  try {
    const t = await refresh(c.tokenEndpoint, { refresh: c.refresh, clientId: c.clientId, resource: CONNECTORS[id].mcpUrl });
    await setConnection(id, { ...c, ...t });
    return t.access;
  } catch { return null; }
}

/** Only same-site paths come back from a sign-in, so the round trip cannot be turned into an open redirect. */
export const safeBack = (s: string | null) => (s && /^\/[a-z/]*$/i.test(s) && !s.startsWith("//") ? s : "/intake");
