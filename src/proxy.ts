// Clerk session handling runs only when Clerk is configured; demo mode passes every request through.
import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";

const clerkOn = Boolean(process.env.CLERK_SECRET_KEY && process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
// /api/mcp carries its own bearer token (checked in Convex), never a Clerk session, and the OAuth metadata, registration and token
// endpoints are called server to server by Claude or ChatGPT, so Clerk is kept out of their way. Only the consent page and its
// /api/oauth/authorize answer use the person's Clerk session.
// /api/brief/unsubscribe and /api/room/unsubscribe are opened from an email (and POSTed by mail apps for one-click unsubscribe), so it needs no session either.
const clerk = clerkOn ? clerkMiddleware() : null;
const NO_SESSION = ["/api/mcp", "/api/brief/unsubscribe", "/api/room/unsubscribe", "/api/oauth/token", "/api/oauth/register", "/api/oauth/client", "/.well-known/"];
export default function proxy(req: NextRequest, ev: NextFetchEvent) {
  const p = req.nextUrl.pathname;
  if (!clerk || NO_SESSION.some((x) => p === x || p.startsWith(x.endsWith("/") ? x : `${x}/`))) return NextResponse.next();
  return clerk(req, ev);
}

export const config = {
  matcher: ["/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)", "/(api|trpc)(.*)"],
};
