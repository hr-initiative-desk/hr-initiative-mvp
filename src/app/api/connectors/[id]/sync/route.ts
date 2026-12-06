// POST /api/connectors/:id/sync, over the source's MCP server with the person's own token. Two steps, so the person decides
// what gets read:
//   { since, skip }  -> lists new meetings (titles and dates only, nothing is read)
//   { refs }         -> reads the meetings the person picked (at most 5 per call)
// The desk then reads each picked meeting into proposals the usual way. Notes from another app count as doubt on the heat map, so they always wait for a person.
import { NextResponse } from "next/server";
import { z } from "zod";
import { CONNECTORS, isConnectorId, type SyncedMeeting } from "@/lib/connectors/registry";
import { NeedsReconnect, withMcp } from "@/lib/connectors/mcp";
import { freshToken } from "@/lib/connectors/session";
import { allow } from "@/lib/rateLimit";

export const maxDuration = 60;
const Ref = z.object({ externalId: z.string().min(1).max(200), title: z.string().max(300), date: z.string().max(40).nullable(), url: z.string().url().max(500).nullable() });
const Body = z.union([
  z.object({ refs: z.array(Ref).min(1).max(5) }),
  z.object({ since: z.string().datetime({ offset: true }), skip: z.array(z.string().max(200)).max(500).default([]) }),
]);

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!isConnectorId(id)) return NextResponse.json({ ok: false, code: "unknown" }, { status: 404 });
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ ok: false, code: "invalid" }, { status: 400 });
  const token = await freshToken(id);
  if (token === "reconnect") return NextResponse.json({ ok: false, code: "reconnect" }, { status: 401 });
  if (token === "down") return NextResponse.json({ ok: false, code: "source_down" }, { status: 502 });
  if (!allow(`sync:${id}:${token.slice(-16)}`, 12, 60_000)) return NextResponse.json({ ok: false, code: "busy" }, { status: 429 });
  const c = CONNECTORS[id];
  const data = body.data;
  try {
    const out = await withMcp(c.mcpUrl, token, async (call) => {
      if (!("refs" in data)) {
        const skip = new Set(data.skip);
        return { found: (await c.list(call, data.since)).filter((m) => !skip.has(m.externalId)) };
      }
      const meetings: SyncedMeeting[] = [];
      // Nothing to read yet (no summary or transcript) is "waiting"; a read that threw is "failed". Both can be picked again.
      const waiting: string[] = [];
      const failed: string[] = [];
      for (const ref of data.refs) {
        try {
          const m = await c.read(call, ref);
          if (m) meetings.push(m); else waiting.push(ref.externalId);
        } catch (e) {
          if (e instanceof NeedsReconnect) throw e;
          console.warn(`[connectors] ${id} read failed: ${String(e).slice(0, 300)}`);
          failed.push(ref.externalId);
        }
      }
      return { meetings, waiting, failed };
    });
    return NextResponse.json({ ok: true, ...out, at: new Date().toISOString() });
  } catch (e) {
    if (e instanceof NeedsReconnect) return NextResponse.json({ ok: false, code: "reconnect" }, { status: 401 });
    console.warn(`[connectors] ${id} sync failed: ${String(e).slice(0, 300)}`);
    return NextResponse.json({ ok: false, code: "source_down" }, { status: 502 });
  }
}
