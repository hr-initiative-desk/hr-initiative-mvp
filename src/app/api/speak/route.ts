// GET /api/speak -> { voice: "cloud" | "browser" }   POST /api/speak { text } -> audio/mpeg | { ok:false, code }
// The desk's spoken voice. The text is checked again here: anything the sensitivity net flags is refused (never spoken),
// as a second gate behind the shareable-only answers. It is a keyword net, so it catches category words, not every sealed fact.
// No key means the browser voice takes over.
import { NextResponse, connection } from "next/server";
import { z } from "zod";
import { allow } from "@/lib/rateLimit";
import { speakable, MAX_SPEECH } from "@/lib/voice/script";
import { cloudVoiceOn, synthesize, voiceLabel } from "@/lib/voice/eleven";

const clerkOn = Boolean(process.env.CLERK_SECRET_KEY && process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
const Body = z.object({ text: z.string().min(1).max(MAX_SPEECH * 2) });
const fail = (code: string, status: number) => NextResponse.json({ ok: false, code }, { status });
const num = (v: string | undefined, d: number) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : d; };

export async function GET() {
  await connection(); // read the environment per request, not at build time
  return NextResponse.json({ voice: cloudVoiceOn(process.env) ? "cloud" : "browser" });
}

export async function POST(req: Request) {
  if (Number(req.headers.get("content-length") ?? 0) > 8_000) return fail("too_long", 413);
  const raw = await req.text().catch(() => "");
  if (raw.length > 8_000) return fail("too_long", 413);
  let json: unknown = null;
  try { json = JSON.parse(raw); } catch { json = null; }
  const body = Body.safeParse(json);
  if (!body.success) return fail("invalid", 400);
  const said = speakable(body.data.text);
  if (!said.ok) return fail(said.reason === "sensitive" ? "sensitive" : "invalid", 422);
  if (!cloudVoiceOn(process.env)) return fail("no_voice", 503);

  let user: string | null = null;
  if (clerkOn) { const { auth } = await import("@clerk/nextjs/server"); user = (await auth()).userId ?? null; }
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
  // Per server instance, like every limit here; the ElevenLabs plan's monthly character quota is the hard ceiling.
  const limited = user
    ? !allow(`speak:${user}`, 20, 60_000) || !allow(`speak:day:${user}`, num(process.env.USER_SPEAK_PER_DAY, 300), 86_400_000)
    : !allow(`speak:guest:${ip}`, num(process.env.GUEST_SPEAK_PER_HOUR, 30), 3_600_000) || !allow("speak:guest:all", num(process.env.GUEST_SPEAK_PER_DAY, 400), 86_400_000);
  if (limited) return fail("too_many", 429);

  const out = await synthesize(said.text, process.env);
  if (!out.ok) return fail(out.code, 502);
  return new NextResponse(out.audio, { headers: { "content-type": "audio/mpeg", "cache-control": "no-store", "x-sprig-voice": voiceLabel(process.env) } });
}
