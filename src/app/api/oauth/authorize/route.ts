// The consent page's Allow or Deny. The person and their desk come from the Clerk session and Convex, never from the request body.
import { CONVEX_URL } from "@/lib/config";
import { authorize, json } from "@/lib/mcp/oauthHttp";

export async function POST(req: Request) {
  if (!CONVEX_URL || !process.env.CLERK_SECRET_KEY) return json(503, { error: "temporarily_unavailable" });
  const { auth } = await import("@clerk/nextjs/server");
  const { userId, getToken } = await auth();
  if (!userId) return json(401, { error: "login_required" });
  const jwt = await getToken({ template: "convex" });
  if (!jwt) return json(401, { error: "login_required" });
  const { ConvexHttpClient } = await import("convex/browser");
  const { makeFunctionReference } = await import("convex/server");
  const cx = new ConvexHttpClient(CONVEX_URL);
  cx.setAuth(jwt);
  return authorize(req, {
    desk: async () => ((await cx.query(makeFunctionReference<"query">("demo:currentDesk"), {})) as { workspaceId?: string } | null)?.workspaceId ?? null,
    createCode: async (a) => { await cx.mutation(makeFunctionReference<"mutation">("oauth:createCode"), a); },
  });
}
