// GET /api/calendar/google -> { enabled, connected } for this browser's signed-in person. DELETE -> disconnects and revokes.
import { NextResponse, connection, type NextRequest } from "next/server";
import { disconnect, googleHealth, googleStatus } from "@/lib/calendar/google";

export async function GET(req: NextRequest) {
  await connection();
  // ?health=1 also checks Google live (sign-in, calendar reach, event count); the plain call stays cheap.
  if (req.nextUrl.searchParams.get("health") === "1") return NextResponse.json(await googleHealth(req.nextUrl.origin), { headers: { "cache-control": "no-store" } });
  return NextResponse.json(await googleStatus(), { headers: { "cache-control": "no-store" } });
}

export async function DELETE() {
  await disconnect();
  return NextResponse.json({ ok: true });
}
