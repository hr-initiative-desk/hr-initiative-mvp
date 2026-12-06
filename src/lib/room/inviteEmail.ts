// The "join the room" email (convex/room.ts, R6). Plain and short: who invited you, when, one link to the room, one link to turn
// these emails off. Names and times only: never notes, cards or anything sealed. Every value is HTML-escaped.
import { esc } from "@/lib/brief/email";
import { inviteEmail as c } from "@/ui/copy/roomInvite";

export const ROOM_TOKEN = /^[A-Za-z0-9_-]{43}$/;

/** A time zone the runtime knows, or UTC. */
export function safeZone(tz: string | null | undefined): string {
  if (!tz || tz.length > 64) return "UTC";
  try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return tz; } catch { return "UTC"; }
}

export function whenText(startsAt: number | null, tz: string | null | undefined): string | null {
  if (startsAt === null) return null;
  const zone = safeZone(tz);
  return new Intl.DateTimeFormat("en-US", { timeZone: zone, weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(new Date(startsAt));
}

export function buildInviteEmail(a: { fromName: string; startsAt: number | null; tz?: string | null; site: string; token: string }) {
  const room = `${a.site}/room`;
  const off = `${a.site}/api/room/unsubscribe?t=${a.token}`;
  const when = whenText(a.startsAt, a.tz);
  const subject = when ? c.subjectLater(a.fromName, when) : c.subjectNow(a.fromName);
  const lead = when ? c.leadLater(a.fromName, when) : c.leadNow(a.fromName);
  const text = [lead, "", `${c.join}: ${room}`, "", c.why, `${c.off}: ${off}`].join("\n");
  const html = `<!DOCTYPE html><html lang="en"><body style="margin:0;background:#fbf9f4;font:16px/1.5 Arial,sans-serif;color:#1f2a24">
<div style="max-width:520px;margin:0 auto;padding:28px"><p style="margin:0 0 18px">${esc(lead)}</p>
<p style="margin:0 0 24px"><a href="${esc(room)}" style="display:inline-block;background:#1f2a24;color:#fff;text-decoration:none;font-weight:600;border-radius:999px;padding:12px 20px">${esc(c.join)}</a></p>
<p style="margin:0;font-size:13px;color:#5b6660">${esc(c.why)} <a href="${esc(off)}" style="color:#5b6660">${esc(c.off)}</a></p></div></body></html>`;
  return { subject, text, html, unsubscribe: off };
}
