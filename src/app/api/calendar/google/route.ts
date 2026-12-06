// GET /api/calendar/google -> { enabled, connected } for this browser's signed-in person. DELETE -> disconnects and revokes.
import { NextResponse, connection } from "next/server";
import { disconnect, googleStatus } from "@/lib/calendar/google";

export async function GET() {
  await connection();
  return NextResponse.json(await googleStatus(), { headers: { "cache-control": "no-store" } });
}

export async function DELETE() {
  await disconnect();
  return NextResponse.json({ ok: true });
}
