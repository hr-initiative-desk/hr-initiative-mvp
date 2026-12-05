// GET /api/connectors -> which meeting sources this browser has connected. Never returns a token.
import { NextResponse, connection } from "next/server";
import { CONNECTOR_IDS } from "@/lib/connectors/registry";
import { getConnection } from "@/lib/connectors/session";
import { vaultReady } from "@/lib/connectors/vault";

export async function GET() {
  await connection();
  const sources = await Promise.all(CONNECTOR_IDS.map(async (id) => {
    const c = await getConnection(id);
    return { id, connected: Boolean(c), connectedAt: c?.connectedAt ?? null };
  }));
  return NextResponse.json({ live: vaultReady(), sources }, { headers: { "cache-control": "no-store" } });
}
