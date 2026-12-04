// POST /api/extract { notes, meetingDate? } -> ExtractResult. Uses Claude when the server has a key, else the built-in reader.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import { runExtraction } from "@/lib/ai/extract";
import { localProvider } from "@/lib/ai/local";

const Body = z.object({ notes: z.string(), meetingDate: z.string().nullable().optional(), knownPeople: z.array(z.string()).max(200).optional() });

export async function POST(req: Request) {
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ ok: false, code: "invalid", message: "Bad request" }, { status: 400 });
  const useClaude = Boolean(process.env.ANTHROPIC_API_KEY) && process.env.AI_PROVIDER !== "local";
  const system = await readFile(path.join(process.cwd(), "prompts/extract.md"), "utf8");
  const provider = useClaude ? (await import("@/lib/ai/claude")).claudeProvider() : localProvider;
  const result = await runExtraction(body.data, provider, system);
  return NextResponse.json({ ...result, reader: useClaude ? "claude" : "local" });
}
