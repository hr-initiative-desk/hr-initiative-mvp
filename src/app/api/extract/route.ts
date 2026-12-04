// POST /api/extract { notes, meetingDate? } -> ExtractResult. Uses Claude when the server has a key, else the built-in reader.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import { runExtraction } from "@/lib/ai/extract";
import { localProvider } from "@/lib/ai/local";
import { allow } from "@/lib/rateLimit";
import { copy } from "@/ui/copy";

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
});
// Notes cap is 30,000 characters; leave room for JSON escaping and names. Auth and rate limits arrive with the backend (see HANDOFF).
const MAX_BODY_BYTES = 200_000;

export async function POST(req: Request) {
  const raw = await req.text().catch(() => "");
  if (raw.length > MAX_BODY_BYTES) return NextResponse.json({ ok: false, code: "too_long", message: "Request too large" }, { status: 413 });
  let json: unknown = null;
  try { json = JSON.parse(raw); } catch { json = null; }
  const body = Body.safeParse(json);
  if (!body.success) return NextResponse.json({ ok: false, code: "invalid", message: "Bad request" }, { status: 400 });
  // Claude costs money, so it runs only for a signed-in user, inside a rate limit. Everyone else gets the built-in reader.
  const user = await signedInUser();
  if (clerkOn && !user) return NextResponse.json({ ok: false, code: "invalid", message: copy.auth.signInFirst }, { status: 401 });
  const who = user ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
  if (!allow(`extract:${who}`, Number(process.env.EXTRACT_PER_MINUTE ?? 6), 60_000)) {
    return NextResponse.json({ ok: false, code: "no_answer", message: copy.ai.tooMany }, { status: 429 });
  }
  const useClaude = Boolean(user) && Boolean(process.env.ANTHROPIC_API_KEY) && process.env.AI_PROVIDER !== "local";
  const system = await readFile(path.join(process.cwd(), "prompts/extract.md"), "utf8");
  const provider = useClaude ? (await import("@/lib/ai/claude")).claudeProvider() : localProvider;
  const result = await runExtraction(body.data, provider, system);
  return NextResponse.json({ ...result, reader: useClaude ? "claude" : "local" });
}
