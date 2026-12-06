// POST /api/polish { lines } -> { ok, rows } | { ok:false, code, message }. Tidies the caller's own dictated lines; a proposal only.
import { enterModels } from "@/lib/ai/modelScope";
import { NextResponse } from "next/server";
import { z } from "zod";
import { polishLines } from "@/lib/ai/polish";
import { pickReader } from "@/lib/ai/select";
import { allow } from "@/lib/rateLimit";
import { MAX_LINE } from "@/lib/room/transcript";
import { copy } from "@/ui/copy";

const clerkOn = Boolean(process.env.CLERK_SECRET_KEY && process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
const Body = z.object({ lines: z.array(z.string().max(MAX_LINE)).min(1).max(100) });
const GUEST_CHARS_MAX = 6_000;
const USER_CHARS_MAX = 20_000;

export async function POST(req: Request) {
  const raw = await req.text().catch(() => "");
  if (raw.length > 120_000) return NextResponse.json({ ok: false, code: "too_long", message: copy.room.tidyFailed }, { status: 413 });
  let json: unknown = null;
  try { json = JSON.parse(raw); } catch { json = null; }
  const body = Body.safeParse(json);
  if (!body.success) return NextResponse.json({ ok: false, code: "invalid", message: copy.room.tidyFailed }, { status: 400 });
  const lines = body.data.lines;

  let user: string | null = null;
  if (clerkOn) { const { auth } = await import("@clerk/nextjs/server"); user = (await auth()).userId ?? null; }
  enterModels(req, Boolean(user));
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
  // Size is checked before a rate-limit slot is spent. Limits are per server instance; the vendor's monthly cap is the real ceiling.
  if (lines.join("").length > (user ? USER_CHARS_MAX : GUEST_CHARS_MAX)) return NextResponse.json({ ok: false, code: "too_long", message: copy.room.tidyTooBig }, { status: 413 });
  const limited = user
    ? !allow(`polish:${user}`, 10, 60_000)
    : !allow(`polish:guest:${ip}`, 6, 3_600_000) || !allow("polish:guest:all", 200, 86_400_000);
  if (limited) return NextResponse.json({ ok: false, code: "too_many", message: copy.ai.tooMany }, { status: 429 });

  const reader = pickReader({ signedIn: Boolean(user), env: process.env });
  if (reader === "local") return NextResponse.json({ ok: false, code: "no_reader", message: copy.room.tidyNoReader }, { status: 503 });
  const out = await polishLines(lines, reader);
  if (!out.ok) return NextResponse.json({ ok: false, code: out.code, message: copy.room.tidyFailed }, { status: 502 });
  return NextResponse.json(out);
}
