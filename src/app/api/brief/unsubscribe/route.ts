// Turn off the Monday brief email from the link in it. Rules: src/lib/brief/unsubscribe.ts and convex/briefMail.ts (B7).
import { ConvexHttpClient } from "convex/browser";
import { makeFunctionReference } from "convex/server";
import { CONVEX_URL } from "@/lib/config";
import { show, turnOff } from "@/lib/brief/unsubscribe";

export async function GET(req: Request) { return show(new URL(req.url)); }
export async function POST(req: Request) {
  return turnOff(new URL(req.url), async (token) => {
    if (!CONVEX_URL) throw new Error("no backend");
    return new ConvexHttpClient(CONVEX_URL).mutation(makeFunctionReference<"mutation">("briefMail:unsubscribe"), { token }) as Promise<{ ok: boolean }>;
  });
}
