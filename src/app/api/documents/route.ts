// POST /api/documents { type, card } -> { ok, by, fields, dropped } | { ok: false, code }
// Fills a document's blanks from one card. The browser sends only shareable cards (the sealed lane is enforced where the desk reads
// them: Convex for signed-in desks, the browser for guests); this route cannot see the board, so it refuses anything marked sealed and
// runs the sensitivity net again before any model reads the text. Every value passes the grounding check in src/lib/documents/fill.ts,
// here and again in the browser. Text alone, from anyone, can only ever fill blanks with words it already contains.
// It writes nothing and sends nothing: the draft lives in the person's browser until they approve it.
import { NextResponse } from "next/server";
import { enterModels } from "@/lib/ai/modelScope";
import { metered } from "@/lib/ai/meter";
import { z } from "zod";
import { allow } from "@/lib/rateLimit";
import { pickReader } from "@/lib/ai/select";
import { fillDocument } from "@/lib/documents/ai";
import { refusal, sourcesOf } from "@/lib/documents/fill";
import { CARD_TYPES } from "@/lib/documents/templates";

export const maxDuration = 45;
const clerkOn = Boolean(process.env.CLERK_SECRET_KEY && process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
const Card = z.object({
  id: z.string().min(1).max(40), title: z.string().max(300), detail: z.string().max(1000).nullable(), owner: z.string().max(80).nullable(),
  due: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(), quote: z.string().max(1200), project: z.string().max(120).nullable(),
  sealed: z.literal(false),
});
const Body = z.object({ type: z.enum(CARD_TYPES), card: Card, local: z.boolean().optional() });
const fail = (code: string, status: number) => NextResponse.json({ ok: false, code }, { status });

export async function POST(req: Request) {
  if (Number(req.headers.get("content-length") ?? 0) > 20_000) return fail("too_long", 413);
  const raw = await req.text().catch(() => "");
  if (raw.length > 20_000) return fail("too_long", 413);
  let json: unknown = null;
  try { json = JSON.parse(raw); } catch { json = null; }
  const body = Body.safeParse(json);
  if (!body.success) return fail("invalid", 400);
  const { type, card: c } = body.data;
  const card = { id: c.id, title: c.title, detail: c.detail, ownerName: c.owner, dueDate: c.due, sealed: false, sourceQuote: c.quote, project: c.project };
  // Second gate: a tampered request still cannot put a flagged card in front of a model.
  const no = refusal(card);
  if (no) return fail(no, 422);

  let user: string | null = null;
  if (clerkOn) { const { auth } = await import("@clerk/nextjs/server"); user = (await auth()).userId ?? null; }
  enterModels(req, Boolean(user));
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
  let reader = body.data.local ? "local" as const : pickReader({ signedIn: Boolean(user), env: process.env });
  if (reader !== "local") {
    // One model call per draft. When a limit is hit the built-in filler still answers.
    const ok = user ? allow(`documents:${user}`, 8, 60_000) && allow(`documents:day:${user}`, 150, 86_400_000) : allow(`documents:guest:${ip}`, 8, 3_600_000) && allow("documents:guest:all", 120, 86_400_000);
    if (!ok) reader = "local";
  }
  const { value: out, usage } = await metered(() => fillDocument(type, sourcesOf(card), reader));
  return NextResponse.json({ ok: true, by: out.by, fields: out.fields, dropped: out.dropped, usage });
}
