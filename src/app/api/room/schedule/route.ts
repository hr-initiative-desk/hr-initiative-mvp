// POST /api/room/schedule { start, minutes, title, people } -> { ok, htmlLink } puts a scheduled live room on the caller's own
// Google Calendar (src/lib/calendar/google.ts, behind GOOGLE_CALENDAR_ENABLED and the person's own Google sign-in). The link in the
// event is built here from this site's origin, never taken from the body. Names only: no notes, no cards.
import { NextResponse, type NextRequest } from "next/server";
import { createCalendarEvent } from "@/lib/calendar/google";
import { currentOwner } from "@/lib/connectors/session";
import { allow } from "@/lib/rateLimit";
import { readSlot, roomEvent } from "@/lib/room/schedule";

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
  const who = await currentOwner();
  if (!allow(`room-sched:${who === "guest" ? ip : who}`, 20, 600_000)) return NextResponse.json({ ok: false, why: "busy" }, { status: 429 });
  const body = (await req.json().catch(() => null)) as { start?: unknown; minutes?: unknown; title?: unknown; people?: unknown } | null;
  if (!body || typeof body.start !== "string" || !/(Z|[+-]\d\d:\d\d)$/.test(body.start) || typeof body.minutes !== "number" || typeof body.title !== "string") return NextResponse.json({ ok: false, why: "bad" }, { status: 400 });
  const people = Array.isArray(body.people) ? body.people.filter((p): p is string => typeof p === "string").map((p) => p.slice(0, 120)).slice(0, 20) : [];
  const r = readSlot({ start: body.start, minutes: body.minutes, title: body.title });
  if (!r.ok) return NextResponse.json({ ok: false, why: "bad" }, { status: 400 });
  const ev = roomEvent(r.slot, req.nextUrl.origin, people);
  const made = await createCalendarEvent({ title: ev.title, start: ev.start!, end: ev.end, description: ev.description, url: ev.url, uid: ev.uid });
  return made ? NextResponse.json({ ok: true, htmlLink: made.htmlLink }) : NextResponse.json({ ok: false, why: "off" }, { status: 409 });
}
