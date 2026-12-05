// Clerk session handling runs only when Clerk is configured; demo mode passes every request through.
import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";

const clerkOn = Boolean(process.env.CLERK_SECRET_KEY && process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
// /api/mcp carries its own bearer token (checked in Convex), never a Clerk session, so Clerk is kept out of its way.
const clerk = clerkOn ? clerkMiddleware() : null;
export default function proxy(req: NextRequest, ev: NextFetchEvent) {
  if (!clerk || req.nextUrl.pathname === "/api/mcp" || req.nextUrl.pathname.startsWith("/api/mcp/")) return NextResponse.next();
  return clerk(req, ev);
}

export const config = {
  matcher: ["/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)", "/(api|trpc)(.*)"],
};
