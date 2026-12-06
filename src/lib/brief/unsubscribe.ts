// The page behind "Turn off these emails" in the Monday brief email (convex/briefMail.ts B7).
// GET only shows a button, so a mail scanner that opens every link cannot turn the email off. POST turns it off: from that
// button (form) or from a mail app's one-click unsubscribe (RFC 8058, body "List-Unsubscribe=One-Click").
import { briefEmail as c } from "@/ui/copy/briefEmail";
import { esc } from "./email";

export const TOKEN = /^[A-Za-z0-9_-]{43}$/;
export type Off = (token: string) => Promise<{ ok: boolean }>;

const HEADERS = { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer" };

export function page(body: string, status = 200): Response {
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(c.unsubTitle)}</title></head>
<body style="margin:0;background:#fbf9f4;font:16px/1.5 Arial,sans-serif;color:#1f2a24"><main style="max-width:480px;margin:12vh auto;padding:28px;background:#fff;border:1px solid #d9d4c7;border-radius:12px">
<h1 style="font:700 24px/1.25 Georgia,serif;margin:0 0 12px">${esc(c.unsubTitle)}</h1>${body}</main></body></html>`;
  return new Response(html, { status, headers: HEADERS });
}

export function show(url: URL): Response {
  const t = url.searchParams.get("t") ?? "";
  if (!TOKEN.test(t)) return page(`<p>${esc(c.unsubBad)}</p>`, 400);
  return page(`<p>${esc(c.unsubBody)}</p><form method="post" action="?t=${esc(t)}"><button type="submit" style="font:600 15px Arial,sans-serif;background:#3f5d45;color:#fff;border:0;border-radius:999px;padding:12px 20px;cursor:pointer">${esc(c.unsubGo)}</button></form>`);
}

export async function turnOff(url: URL, off: Off): Promise<Response> {
  const t = url.searchParams.get("t") ?? "";
  if (!TOKEN.test(t)) return page(`<p>${esc(c.unsubBad)}</p>`, 400);
  try {
    const r = await off(t);
    return r.ok ? page(`<p role="status">${esc(c.unsubDone)}</p>`) : page(`<p>${esc(c.unsubBad)}</p>`, 404);
  } catch { return page(`<p>${esc(c.unsubDown)}</p>`, 503); }
}
