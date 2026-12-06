// POST /api/agent { goal, today, board } -> { ok, by, steps, finish, dropped }
// The desk agent. The browser sends only the shareable board (never a sealed card); the server drops anything the net flags,
// runs the bounded tool loop, and returns proposals for a person to approve. Same reader rules and limits as /api/extract.
import { NextResponse } from "next/server";
import { enterModels } from "@/lib/ai/modelScope";
import { metered } from "@/lib/ai/meter";
import { z } from "zod";
import { allow } from "@/lib/rateLimit";
import { pickReader } from "@/lib/ai/select";
import { AgentCard, cleanBoard } from "@/lib/agent/tools";
import { runAgent } from "@/lib/agent/run";
import { scanSensitivity } from "@/lib/sensitivity";

export const maxDuration = 60;
const clerkOn = Boolean(process.env.CLERK_SECRET_KEY && process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
const Body = z.object({
  goal: z.string().trim().min(2).max(300),
  today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  board: z.array(AgentCard).max(200),
  local: z.boolean().optional(),
});
const fail = (code: string, status: number) => NextResponse.json({ ok: false, code }, { status });

export async function POST(req: Request) {
  if (Number(req.headers.get("content-length") ?? 0) > 200_000) return fail("too_long", 413);
  const raw = await req.text().catch(() => "");
  if (raw.length > 200_000) return fail("too_long", 413);
  let json: unknown = null;
  try { json = JSON.parse(raw); } catch { json = null; }
  const body = Body.safeParse(json);
  if (!body.success) return fail("invalid", 400);
  // A goal that names a sealed category is not something the agent can see; answer plainly instead of guessing.
  if (scanSensitivity(body.data.goal).categories.length) return fail("sensitive", 422);

  let user: string | null = null;
  if (clerkOn) { const { auth } = await import("@clerk/nextjs/server"); user = (await auth()).userId ?? null; }
  enterModels(req, Boolean(user));
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
  const board = cleanBoard(body.data.board);
  let reader = body.data.local ? "local" as const : pickReader({ signedIn: Boolean(user), env: process.env });
  if (reader !== "local") {
    // Paid runs are limited; when a limit is hit the built-in planner still answers, so the agent never just fails.
    // Each run is up to 6 model calls, so guests get few runs: 4 an hour per IP and 60 a day per instance.
    const ok = user ? allow(`agent:${user}`, 6, 60_000) && allow(`agent:day:${user}`, 120, 86_400_000) : allow(`agent:guest:${ip}`, 4, 3_600_000) && allow("agent:guest:all", 60, 86_400_000);
    if (!ok) reader = "local";
  }
  const { value, usage } = await metered(() => runAgent(body.data.goal, board, body.data.today, reader));
  return NextResponse.json({ ...value, usage });
}
