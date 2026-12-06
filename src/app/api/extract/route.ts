// POST /api/extract { notes, meetingDate? } -> ExtractResult. Uses Claude or OpenAI when the server has a key (see select.ts), else the built-in reader.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse, connection } from "next/server";
import { z } from "zod";
import { runExtraction } from "@/lib/ai/extract";
import { readWithFallback, sharedBreaker, type Named } from "@/lib/ai/chain";
import { enterModels } from "@/lib/ai/modelScope";
import { metered } from "@/lib/ai/meter";
import { localProvider } from "@/lib/ai/local";
import { allow } from "@/lib/rateLimit";
import { availableReaders, pickReader } from "@/lib/ai/select";
import { copy } from "@/ui/copy";

// Two model attempts at up to 90 seconds each, then the built-in reader.
export const maxDuration = 300;

const clerkOn = Boolean(process.env.CLERK_SECRET_KEY && process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

/** The signed-in Clerk user id, or null in demo mode or when signed out. */
async function signedInUser(): Promise<string | null> {
  if (!clerkOn) return null;
  const { auth } = await import("@clerk/nextjs/server");
  return (await auth()).userId ?? null;
}

const Body = z.object({
  notes: z.string(),
  meetingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  knownPeople: z.array(z.string().max(80)).max(200).optional(),
  reader: z.enum(["claude", "openai", "local"]).optional(),
  // Demo control: answer as if every reader were down, so the calm error path can be shown on stage. Costs nothing.
  simulate: z.literal("outage").optional(),
});
const MAX_BODY_BYTES = 200_000;
// Guests (judges) get the default paid reader too, so the demo shows real AI, but on a short leash. These limits are per server instance;
// the hard cap is the monthly spend limit set in each vendor's console.
const GUEST_NOTES_MAX = 8_000;
const GUEST_PER_HOUR = Number(process.env.GUEST_EXTRACT_PER_HOUR ?? 3);
const GUEST_PER_DAY = Number(process.env.GUEST_EXTRACT_PER_DAY ?? 100);

/** Which readers this server has keys for, so the desk can show a switch. No secrets, no auth needed. */
export async function GET() {
  await connection(); // read the environment per request, not at build time (cacheComponents would prerender this)
  return NextResponse.json({ readers: availableReaders(process.env) });
}

export async function POST(req: Request) {
  const raw = await req.text().catch(() => "");
  if (raw.length > MAX_BODY_BYTES) return NextResponse.json({ ok: false, code: "too_long", message: "Request too large" }, { status: 413 });
  let json: unknown = null;
  try { json = JSON.parse(raw); } catch { json = null; }
  const body = Body.safeParse(json);
  if (!body.success) return NextResponse.json({ ok: false, code: "invalid", message: "Bad request" }, { status: 400 });
  if (body.data.simulate === "outage") return NextResponse.json({ ok: false, code: "no_answer", message: copy.ai.noAnswer, simulated: true }, { status: 503 });
  // Claude and OpenAI cost money. Signed-in users get a per-minute limit; guests get a smaller hourly limit, a shorter notes cap
  // and a daily ceiling, and only ever the default model.
  const user = await signedInUser();
  enterModels(req, Boolean(user));
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
  if (user) {
    if (!allow(`extract:${user}`, Number(process.env.EXTRACT_PER_MINUTE ?? 6), 60_000)) {
      return NextResponse.json({ ok: false, code: "no_answer", message: copy.ai.tooMany }, { status: 429 });
    }
  } else {
    const limited = !allow(`guest:${ip}`, GUEST_PER_HOUR, 3_600_000) || !allow("guest:all", GUEST_PER_DAY, 86_400_000);
    if (limited) {
      // Over the guest limit: fall back to the free built-in reader instead of failing the demo.
      const result = await runExtraction(body.data, localProvider, await readFile(path.join(process.cwd(), "prompts/extract.md"), "utf8"));
      return NextResponse.json({ ...result, reader: "local", guestLimited: true });
    }
    if (body.data.notes.length > GUEST_NOTES_MAX) {
      return NextResponse.json({ ok: false, code: "too_long", message: copy.ai.tooLong(GUEST_NOTES_MAX) }, { status: 413 });
    }
  }
  const reader = pickReader({ signedIn: Boolean(user), requested: body.data.reader, env: process.env });
  const system = await readFile(path.join(process.cwd(), "prompts/extract.md"), "utf8");
  const readers: Named[] = [];
  if (reader === "claude") readers.push({ name: "claude", provider: (await import("@/lib/ai/claude")).claudeProvider() });
  if (reader === "openai") readers.push({ name: "openai", provider: (await import("@/lib/ai/openai")).openaiProvider() });
  readers.push({ name: "local", provider: localProvider });
  // Retry once, then the built-in reader. Notes never move to a second paid vendor the user did not pick (sensitive HR text).
  const { value: result, usage } = await metered(() => readWithFallback(body.data, readers, system, { breaker: sharedBreaker, timeoutMs: 90_000 }));
  return NextResponse.json({ ...result, requested: reader, usage });
}
