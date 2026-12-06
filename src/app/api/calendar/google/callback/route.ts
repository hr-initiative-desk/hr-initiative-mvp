// GET /api/calendar/google/callback -> checks state, swaps the code for tokens, seals them in this person's cookie.
import { NextResponse, type NextRequest } from "next/server";
import { finishSignIn, googleEnabled, takePending } from "@/lib/calendar/google";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const p = await takePending();
  const to = (path: string) => NextResponse.redirect(new URL(path, req.nextUrl.origin));
  if (!googleEnabled()) return to("/?gcal_error=off");
  if (!p || !q.get("state") || q.get("state") !== p.state) return to("/?gcal_error=state");
  const code = q.get("code");
  if (!code) return to(`${p.back}?gcal_error=denied`);
  try {
    await finishSignIn(code, req.nextUrl.origin);
    return to(`${p.back}?gcal=connected`);
  } catch {
    return to(`${p.back}?gcal_error=token`);
  }
}
