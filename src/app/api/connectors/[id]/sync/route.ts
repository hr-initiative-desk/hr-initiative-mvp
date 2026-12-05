// POST /api/connectors/:id/sync { since, skip } -> new meetings from Granola or Tactiq, read over their MCP server with the
// person's own token. The desk then reads each one into proposals the usual way: nothing reaches the board without a yes.
import { NextResponse } from "next/server";
import { z } from "zod";
import { CONNECTORS, isConnectorId, type SyncedMeeting } from "@/lib/connectors/registry";
import { NeedsReconnect, withMcp } from "@/lib/connectors/mcp";
import { freshToken } from "@/lib/connectors/session";
import { allow } from "@/lib/rateLimit";

export const maxDuration = 60;
const Body = z.object({ since: z.string().datetime({ offset: true }), skip: z.array(z.string().max(200)).max(500).default([]), max: z.number().int().min(1).max(5).default(3) });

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
  const skip = new Set(body.data.skip);
  try {
    const out = await withMcp(c.mcpUrl, token, async (call) => {
      const fresh = (await c.list(call, body.data.since)).filter((m) => !skip.has(m.externalId));
      const meetings: SyncedMeeting[] = [];
      // Nothing to read yet (no summary or transcript) is "waiting"; a read that threw is "failed". Both are retried later.
      const waiting: { externalId: string; title: string; date: string | null }[] = [];
      const failed: string[] = [];
      for (const ref of fresh.slice(0, body.data.max)) {
        try {
          const m = await c.read(call, ref);
          if (m) meetings.push(m); else waiting.push({ externalId: ref.externalId, title: ref.title, date: ref.date });
        } catch (e) {
          if (e instanceof NeedsReconnect) throw e;
          console.warn(`[connectors] ${id} read failed: ${String(e).slice(0, 300)}`);
          failed.push(ref.externalId);
        }
      }
      return { meetings, waiting, failed, more: Math.max(0, fresh.length - body.data.max) };
    });
    return NextResponse.json({ ok: true, ...out, at: new Date().toISOString() });
  } catch (e) {
    if (e instanceof NeedsReconnect) return NextResponse.json({ ok: false, code: "reconnect" }, { status: 401 });
    console.warn(`[connectors] ${id} sync failed: ${String(e).slice(0, 300)}`);
    return NextResponse.json({ ok: false, code: "source_down" }, { status: 502 });
  }
}
