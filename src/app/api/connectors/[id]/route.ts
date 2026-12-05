// DELETE /api/connectors/:id -> forget this browser's connection. The source can also revoke it from its own settings.
import { NextResponse } from "next/server";
import { isConnectorId } from "@/lib/connectors/registry";
import { dropConnection } from "@/lib/connectors/session";

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!isConnectorId(id)) return NextResponse.json({ ok: false }, { status: 404 });
  await dropConnection(id);
  return NextResponse.json({ ok: true });
}
