// POST /api/extract { notes, meetingDate? } -> ExtractResult. Uses Claude when the server has a key, else the built-in reader.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import { runExtraction } from "@/lib/ai/extract";
import { localProvider } from "@/lib/ai/local";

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
  const useClaude = Boolean(process.env.ANTHROPIC_API_KEY) && process.env.AI_PROVIDER !== "local";
  const system = await readFile(path.join(process.cwd(), "prompts/extract.md"), "utf8");
  const provider = useClaude ? (await import("@/lib/ai/claude")).claudeProvider() : localProvider;
  const result = await runExtraction(body.data, provider, system);
  return NextResponse.json({ ...result, reader: useClaude ? "claude" : "local" });
}
