// The invite landing page (/join) calls this when the link it was opened with carries no sign-up ticket.
// No sign-in: the 256-bit invite token is the authority, it is checked in Convex (team:inviteForLink), and the ticket made here
// can only create an account for the email the owner invited, and only for member invites (owner invites open from the email
// only). Each ticket is recorded on the invite so revoke and resend cancel it. Nothing is emailed. The Clerk secret key stays on the server.
import { CONVEX_URL } from "@/lib/config";
import { allow } from "@/lib/rateLimit";
import { handleRedeem } from "@/lib/team/inviteHttp";

const json = (status: number, body: unknown) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

export async function POST(req: Request) {
  if (!CONVEX_URL || !process.env.CLERK_SECRET_KEY) return json(503, { error: "unavailable" });
  const origin = new URL(req.url).origin;
  if (req.headers.get("origin") !== origin) return json(403, { error: "AccessDenied" });
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  if (!allow(`redeem:${ip}`, 10, 60_000)) return json(429, { error: "RateLimited" });
  const text = await req.text();
  if (text.length > 500) return json(413, { error: "Invalid" });
  let body: unknown;
  try { body = JSON.parse(text); } catch { return json(400, { error: "Invalid" }); }
  // One link opened over and over (a mail scanner, a stuck tab) makes at most a handful of tickets.
  const tok = String((body as { token?: unknown } | null)?.token ?? "").slice(0, 24);
  if (tok && !allow(`redeem-token:${tok}`, 6, 10 * 60_000)) return json(429, { error: "RateLimited" });
  const { ConvexHttpClient } = await import("convex/browser");
  const { makeFunctionReference } = await import("convex/server");
  const { clerkClient } = await import("@clerk/nextjs/server");
  const cx = new ConvexHttpClient(CONVEX_URL);
  const clerk = await clerkClient();
  const out = await handleRedeem(body, {
    origin,
    lookup: (token) => cx.query(makeFunctionReference<"query">("team:inviteForLink"), { token }) as ReturnType<Parameters<typeof handleRedeem>[1]["lookup"]>,
    record: (token, clerkId) => cx.mutation(makeFunctionReference<"mutation">("team:noteLinkTicket"), { token, clerkId }),
    provider: {
      create: async (p) => { const i = await clerk.invitations.createInvitation(p); return { id: i.id, url: i.url ?? null }; },
      revoke: async (id) => { await clerk.invitations.revokeInvitation(id); },
    },
  });
  return json(out.status, out.body);
}
