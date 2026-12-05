// Invite teammates from Settings (owner only). The Clerk secret key stays here on the server; the browser never sees it.
// The owner check, validation, rate limit and audit log are in convex/team.ts, which this route calls AS the signed-in person.
import { CONVEX_URL } from "@/lib/config";
import { allow } from "@/lib/rateLimit";
import { handleInvite } from "@/lib/team/inviteHttp";

const json = (status: number, body: unknown) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

export async function POST(req: Request) {
  if (!CONVEX_URL || !process.env.CLERK_SECRET_KEY) return json(503, { error: "unavailable" });
  // Same-origin only: a form or script on another site cannot send invites with the owner's cookie.
  const origin = new URL(req.url).origin;
  if (req.headers.get("origin") !== origin) return json(403, { error: "AccessDenied" });
  const { auth, clerkClient } = await import("@clerk/nextjs/server");
  const { userId, getToken } = await auth();
  if (!userId) return json(401, { error: "AccessDenied" });
  if (!allow(`invites:${userId}`, 15, 60_000)) return json(429, { error: "RateLimited" });
  const text = await req.text();
  if (text.length > 4_000) return json(413, { error: "Invalid" });
  let body: unknown;
  try { body = JSON.parse(text); } catch { return json(400, { error: "Invalid" }); }
  const jwt = await getToken({ template: "convex" });
  if (!jwt) return json(401, { error: "AccessDenied" });
  const { ConvexHttpClient } = await import("convex/browser");
  const { makeFunctionReference } = await import("convex/server");
  const cx = new ConvexHttpClient(CONVEX_URL);
  cx.setAuth(jwt);
  const clerk = await clerkClient();
  const out = await handleInvite(body, {
    origin,
    convex: { mutation: (fn, args) => cx.mutation(makeFunctionReference<"mutation">(fn), args) },
    provider: {
      create: async (p) => { const i = await clerk.invitations.createInvitation(p); return { id: i.id, url: i.url ?? null }; },
      revoke: async (id) => { await clerk.invitations.revokeInvitation(id); },
    },
  });
  return json(out.status, out.body);
}
