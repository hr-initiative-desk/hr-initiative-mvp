// POST /api/livekit/token { room } -> { token, url }. Only signed-in users get a token, and their LiveKit identity is their Clerk user id,
// so every audio track and every live-notes line in the room is tied to a verified person, not a name the browser made up.
// The room is chosen by the server: Convex (desk:roomAccess, called as this user) returns the room only to workspace members,
// so a signed-in stranger cannot listen in. The client's room field is ignored.
import { NextResponse } from "next/server";
import { copy } from "@/ui/copy";
import { allow } from "@/lib/rateLimit";
import { CONVEX_URL, LIVEKIT_URL } from "@/lib/config";

export async function POST() {
  // The two public URLs come from config.ts, where Next inlines them at build time. Reading them off process.env at run time misses
  // NEXT_PUBLIC_CONVEX_URL, which `convex deploy` sets for the build only.
  const { LIVEKIT_API_KEY: key, LIVEKIT_API_SECRET: secret, CLERK_SECRET_KEY } = process.env;
  const url = LIVEKIT_URL, convexUrl = CONVEX_URL;
  if (!key || !secret || !url || !CLERK_SECRET_KEY || !convexUrl) return NextResponse.json({ message: copy.room.notConfigured }, { status: 503 });
  const { auth, currentUser } = await import("@clerk/nextjs/server");
  const { userId, getToken } = await auth();
  if (!userId) return NextResponse.json({ message: copy.auth.signInFirst }, { status: 401 });
  if (!allow(`lk:${userId}`, 20, 60_000)) return NextResponse.json({ message: copy.ai.tooMany }, { status: 429 });
  type Access = { room: string; name: string } | null;
  let access: Access = null;
  try {
    const jwt = await getToken({ template: "convex" });
    if (jwt) {
      const { ConvexHttpClient } = await import("convex/browser");
      const { makeFunctionReference } = await import("convex/server");
      const cx = new ConvexHttpClient(convexUrl);
      cx.setAuth(jwt);
      access = (await cx.query(makeFunctionReference<"query">("desk:roomAccess"), {})) as Access;
    }
  } catch { access = null; }
  access = access as Access;
  if (!access || !/^[a-z0-9-]{3,40}$/.test(access.room)) return NextResponse.json({ message: copy.room.notMember }, { status: 403 });
  const user = await currentUser();
  const name = access.name || [user?.firstName, user?.lastName].filter(Boolean).join(" ") || user?.username || "Guest";
  const { AccessToken } = await import("livekit-server-sdk");
  const at = new AccessToken(key, secret, { identity: userId, name, ttl: "2h" });
  at.addGrant({ room: access.room, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: true });
  return NextResponse.json({ token: await at.toJwt(), url });
}
