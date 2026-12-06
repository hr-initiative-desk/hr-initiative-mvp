// GET /api/calendar/google/connect -> starts the person's Google sign-in (calendar events scope only).
import { NextResponse, type NextRequest } from "next/server";
import { googleEnabled, startUrl } from "@/lib/calendar/google";
import { safeBack } from "@/lib/connectors/session";
import { allow } from "@/lib/rateLimit";

export async function GET(req: NextRequest) {
  const back = safeBack(req.nextUrl.searchParams.get("back"));
  const fail = (why: string) => NextResponse.redirect(new URL(`${back}?gcal_error=${why}`, req.nextUrl.origin));
  if (!googleEnabled()) return fail("off");
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
  if (!allow(`gcal:${ip}`, 10, 600_000)) return fail("busy");
  return NextResponse.redirect(await startUrl(req.nextUrl.origin, back));
}
