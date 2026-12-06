// Turn off live room invite emails from the link in one (convex/room.ts R6). GET only shows a button, so a mail scanner that
// opens every link cannot turn them off; POST does, from that button or a mail app's one-click unsubscribe (RFC 8058).
import { ConvexHttpClient } from "convex/browser";
import { makeFunctionReference } from "convex/server";
import { CONVEX_URL } from "@/lib/config";
import { esc } from "@/lib/brief/email";
import { ROOM_TOKEN } from "@/lib/room/inviteEmail";
import { inviteEmail as c } from "@/ui/copy/roomInvite";

const HEADERS = { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer" };
const page = (body: string, status = 200) => new Response(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(c.pageTitle)}</title></head>
<body style="margin:0;background:#fbf9f4;font:16px/1.5 Arial,sans-serif;color:#1f2a24"><main style="max-width:480px;margin:12vh auto;padding:28px;background:#fff;border:1px solid #d9d4c7;border-radius:12px">
<h1 style="font:700 24px/1.25 Georgia,serif;margin:0 0 12px">${esc(c.pageTitle)}</h1>${body}</main></body></html>`, { status, headers: HEADERS });

export async function GET(req: Request) {
  const t = new URL(req.url).searchParams.get("t") ?? "";
  if (!ROOM_TOKEN.test(t)) return page(`<p>${esc(c.pageBad)}</p>`, 400);
  return page(`<p>${esc(c.pageBody)}</p><form method="post" action="?t=${esc(t)}"><button type="submit" style="font:600 15px Arial,sans-serif;background:#1f2a24;color:#fff;border:0;border-radius:999px;padding:12px 20px;cursor:pointer">${esc(c.pageGo)}</button></form>`);
}

export async function POST(req: Request) {
  const t = new URL(req.url).searchParams.get("t") ?? "";
  if (!ROOM_TOKEN.test(t)) return page(`<p>${esc(c.pageBad)}</p>`, 400);
  try {
    if (!CONVEX_URL) throw new Error("no backend");
    const r = (await new ConvexHttpClient(CONVEX_URL).mutation(makeFunctionReference<"mutation">("room:unsubscribe"), { token: t })) as { ok: boolean };
    return r.ok ? page(`<p role="status">${esc(c.pageDone)}</p>`) : page(`<p>${esc(c.pageBad)}</p>`, 404);
  } catch { return page(`<p>${esc(c.pageDown)}</p>`, 503); }
}
