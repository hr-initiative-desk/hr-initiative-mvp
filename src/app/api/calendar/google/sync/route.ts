// POST /api/calendar/google/sync { cards } -> makes the person's Google Calendar match their open, dated, standard cards.
// The browser sends only cards it can read, and never a sealed one (cardsForGoogle); the body's shape is checked again here.
// The events go only to the caller's own calendar, so what a hand-made request could send is what that person can already read.
import { NextResponse, type NextRequest } from "next/server";
import { syncDueDates } from "@/lib/calendar/google";
import { currentOwner } from "@/lib/connectors/session";

export const maxDuration = 60;
import { parseSyncCards, parseSyncOptions } from "@/lib/calendar/googleIds";
import { allow } from "@/lib/rateLimit";

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
  const who = await currentOwner();
  if (!allow(`gcal-sync:${who === "guest" ? ip : who}`, 30, 600_000)) return NextResponse.json({ ok: false, why: "busy" }, { status: 429 });
  const body = await req.json().catch(() => null);
  const cards = parseSyncCards(body);
  if (!cards) return NextResponse.json({ ok: false, why: "bad" }, { status: 400 });
  const r = await syncDueDates(cards, req.nextUrl.origin, parseSyncOptions(body));
  return NextResponse.json(r, { status: r.ok ? 200 : r.why === "off" ? 404 : r.why === "down" ? 503 : 401 });
}
