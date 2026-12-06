// POST /api/followups { today, tone, channel, cards, owners } -> { ok, by, drafts, fellBack, held }
// The follow-up writer. The browser sends only shareable cards that are late or due soon, each with its notes quote. The server checks
// every card again (sealed words, the sensitivity net) before any model reads it, writes drafts, and holds each draft to the rules.
// It never sends a message: the person approves, copies or opens each draft in their own mail app.
import { NextResponse } from "next/server";
import { enterModels } from "@/lib/ai/modelScope";
import { metered } from "@/lib/ai/meter";
import { z } from "zod";
import { allow } from "@/lib/rateLimit";
import { pickReader } from "@/lib/ai/select";
import { writeDrafts } from "@/lib/followups/ai";
import { CHANNELS, MAX_FOLLOWUPS, TONES, pickFollowups } from "@/lib/followups/rules";

export const maxDuration = 45;
const clerkOn = Boolean(process.env.CLERK_SECRET_KEY && process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
const ISO = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Card = z.object({
  id: z.string().min(1).max(40), title: z.string().max(300), owner: z.string().min(1).max(80), due: ISO,
  status: z.enum(["open", "in_progress"]), quote: z.string().min(1).max(600), project: z.string().max(120).nullable(),
});
const Body = z.object({
  today: ISO,
  tone: z.enum(TONES as [string, ...string[]]),
  channel: z.enum(CHANNELS as [string, ...string[]]),
  cards: z.array(Card).min(1).max(MAX_FOLLOWUPS),
  owners: z.array(z.string().max(80)).max(60),
  local: z.boolean().optional(),
});
const fail = (code: string, status: number) => NextResponse.json({ ok: false, code }, { status });

export async function POST(req: Request) {
  if (Number(req.headers.get("content-length") ?? 0) > 60_000) return fail("too_long", 413);
  const raw = await req.text().catch(() => "");
  if (raw.length > 60_000) return fail("too_long", 413);
  let json: unknown = null;
  try { json = JSON.parse(raw); } catch { json = null; }
  const body = Body.safeParse(json);
  if (!body.success) return fail("invalid", 400);
  const b = body.data;

  // Second gate: the same rules the browser ran, here on the server, so a tampered request still cannot put a flagged card in front of a model.
  // The browser never sends sealed cards; anything it sends is treated as shareable and run through the net again.
  const { list, held } = pickFollowups(
    b.cards.map((c) => ({ id: c.id, title: c.title, status: c.status, ownerName: c.owner, dueDate: c.due, sealed: false, sourceQuote: c.quote, project: c.project })),
    b.today, { soonDays: 3650 },
  );
  // Every draft goes to its own card's owner (rules.draftNudge sets it); the owner list only lets the check spot other people's names.
  const owners = [...new Set([...b.owners, ...list.map((c) => c.owner)])];
  if (!list.length) return NextResponse.json({ ok: true, by: "local", drafts: [], fellBack: 0, held });

  let user: string | null = null;
  if (clerkOn) { const { auth } = await import("@clerk/nextjs/server"); user = (await auth()).userId ?? null; }
  enterModels(req, Boolean(user));
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
  let reader = b.local ? "local" as const : pickReader({ signedIn: Boolean(user), env: process.env });
  if (reader !== "local") {
    // One model call per run. When a limit is hit the built-in writer still answers.
    const ok = user ? allow(`followups:${user}`, 6, 60_000) && allow(`followups:day:${user}`, 120, 86_400_000) : allow(`followups:guest:${ip}`, 6, 3_600_000) && allow("followups:guest:all", 100, 86_400_000);
    if (!ok) reader = "local";
  }
  const { value: out, usage } = await metered(() => writeDrafts(list, b.tone as never, b.channel as never, b.today, owners, reader));
  return NextResponse.json({ ok: true, by: out.by, drafts: out.drafts, fellBack: out.fellBack, held, usage });
}
