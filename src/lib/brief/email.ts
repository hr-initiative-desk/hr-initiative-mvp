// R-Tier 1. The Monday brief as an email. Pure: the server (convex/briefMail.ts) and the Settings preview both call it,
// so the preview is exactly what gets sent.
// Rules:
// E1 Only shareable cards: sealed !== false is dropped, and so is any card the sensitivity net flags on its title, owner,
//    project, detail or source quote (a flagged card is counted as held, never named).
// E2 Every word comes from buildEdition (card titles, their own quotes, owners, dates, areas) or from fixed copy. Nothing
//    is ranked, rated or counted per person.
// E3 Every card value is HTML-escaped; the email carries no script, no image, no form and no link except the desk and
//    the unsubscribe link it is given.
// E4 The schedule is "Monday from 8 AM in the owner's time zone, once per week", keyed by that Monday's local date.
import type { Item } from "@/lib/data/types";
import { scanSensitivity } from "@/lib/sensitivity";
import { shortDate } from "@/ui/format";
import { buildEdition, featured, type Edition, type Story } from "./edition";
import { briefEmail as c } from "@/ui/copy/briefEmail";
import { copy } from "@/ui/copy";

const p = copy.brief.paper;

/** E1: the net on every field a card shows. */
export const flagged = (i: Pick<Item, "title" | "ownerName" | "project" | "detail" | "sourceQuote">): boolean =>
  scanSensitivity([i.title, i.ownerName ?? "", i.project ?? "", i.detail ?? "", i.sourceQuote ?? ""].join(" \n ")).categories.length > 0;

export function shareableForEmail(items: Item[]): { items: Item[]; held: number } {
  const open = items.filter((i) => i.sealed === false);
  const ok = open.filter((i) => !flagged(i));
  return { items: ok, held: open.length - ok.length };
}

export const esc = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export type EmailInput = { items: Item[]; now: Date; deskName: string; deskUrl: string; unsubscribeUrl: string | null };
export type BriefEmail = { subject: string; html: string; text: string; count: number; held: number; edition: Edition };

const dateLabel = (now: Date) => now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
const meta = (s: Story) => [s.owner ?? p.kicker.noOwner, s.due ? `${copy.brief.due} ${shortDate(s.due)}` : null, s.area, s.project].filter(Boolean).join(" · ");

/**
 * Builds the email. `now` must carry the owner's local calendar date in its UTC fields (see localNow), so "due in 7 days"
 * means the owner's week, not the server's.
 */
export function buildBriefEmail(input: EmailInput): BriefEmail {
  const { items, held } = shareableForEmail(input.items);
  const e = buildEdition(items, input.now);
  const day = dateLabel(input.now);
  const desk = input.deskName.trim() || p.desk;
  const subject = c.subject(desk, day);
  const seen = featured(e);
  const lists: { title: string; lines: { title: string; owner: string | null; due: string | null }[] }[] = [
    { title: copy.brief.overdue, lines: e.brief.overdue },
    { title: copy.brief.dueThisWeek, lines: e.brief.dueThisWeek },
    { title: copy.brief.inProgress, lines: e.brief.inProgress },
    { title: copy.brief.noOwner, lines: e.brief.noOwner },
  ].map((l) => ({ ...l, lines: l.lines.filter((x) => !seen.has(x.id)).slice(0, 8) })).filter((l) => l.lines.length);

  // Plain text first: it is what screen readers and plain clients get.
  const t: string[] = [c.masthead, `${desk}, ${day}`, ""];
  if (!e.lead) t.push(c.empty);
  else {
    t.push(c.numbers(e.numbers.map((n) => `${p.stat[n.key]} ${n.value}`).join(", ")), "");
    for (const s of [e.lead, ...e.stories]) {
      t.push(`${p.kicker[s.kicker].toUpperCase()}: ${s.title}`, `  ${meta(s)}`);
      if (s.quote) t.push(`  "${s.quote}"`);
      t.push("");
    }
    for (const l of lists) t.push(l.title, ...l.lines.map((x) => `- ${x.title.replace(/[.\s]+$/, "")}${x.owner ? ` (${x.owner})` : ""}${x.due ? `, ${copy.brief.due} ${shortDate(x.due)}` : ""}`), "");
  }
  if (held) t.push(c.held(held));
  t.push(c.sealedNote, "", `${c.open}: ${input.deskUrl}`);
  if (input.unsubscribeUrl) t.push(`${c.unsubscribe}: ${input.unsubscribeUrl}`);
  t.push(c.why);

  // HTML: tables and inline styles only, so mail clients keep the layout. Light paper, ink text, laurel accents.
  const ink = "#1f2a24", body = "#3d4a42", rule = "#d9d4c7", laurel = "#3f5d45", paper = "#fbf9f4";
  const story = (s: Story, lead: boolean) => `
<tr><td style="padding:${lead ? "4px 0 18px" : "14px 0"};border-top:${lead ? "0" : `1px solid ${rule}`}">
<div style="font:600 11px/1.4 Arial,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:${laurel}">${esc(p.kicker[s.kicker])}</div>
<div style="font:${lead ? "700 24px/1.25" : "700 17px/1.35"} Georgia,'Times New Roman',serif;color:${ink};margin-top:4px">${esc(s.title)}</div>
<div style="font:13px/1.5 Arial,sans-serif;color:${body};margin-top:4px">${esc(meta(s))}</div>
${s.quote ? `<div style="font:italic ${lead ? 16 : 14}px/1.5 Georgia,serif;color:${body};margin-top:8px;padding-left:12px;border-left:2px solid ${rule}">&ldquo;${esc(s.quote)}&rdquo;</div>` : ""}
</td></tr>`;
  const numbers = e.numbers.map((n) => `<td style="padding:8px 6px;text-align:center;border:1px solid ${rule}"><div style="font:700 20px/1.2 Georgia,serif;color:${ink}">${n.value}</div><div style="font:11px/1.3 Arial,sans-serif;color:${body}">${esc(p.stat[n.key])}</div></td>`).join("");
  const list = (l: (typeof lists)[number]) => `
<tr><td style="padding:12px 0 4px;font:600 12px/1.4 Arial,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:${laurel}">${esc(l.title)}</td></tr>
${l.lines.map((x) => `<tr><td style="padding:3px 0;font:14px/1.5 Arial,sans-serif;color:${ink}">${esc(x.title.replace(/[.\s]+$/, ""))}<span style="color:${body}">${x.owner ? ` &middot; ${esc(x.owner)}` : ""}${x.due ? ` &middot; ${esc(`${copy.brief.due} ${shortDate(x.due)}`)}` : ""}</span></td></tr>`).join("")}`;
  const small = `font:12px/1.5 Arial,sans-serif;color:${body}`;
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:${paper}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${paper}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid ${rule}">
<tr><td style="padding:24px 28px 8px;text-align:center;border-bottom:3px double ${ink}">
<div style="font:700 30px/1.1 Georgia,'Times New Roman',serif;color:${ink}">${esc(c.masthead)}</div>
<div style="${small};margin-top:6px">${esc(desk)} &middot; ${esc(day)}</div>
</td></tr>
<tr><td style="padding:16px 28px 8px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
${e.lead ? `<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin-bottom:12px"><tr>${numbers}</tr></table></td></tr>
${story(e.lead, true)}${e.stories.map((s) => story(s, false)).join("")}${lists.map(list).join("")}` : `<tr><td style="padding:12px 0;font:15px/1.5 Arial,sans-serif;color:${body}">${esc(c.empty)}</td></tr>`}
</table></td></tr>
<tr><td style="padding:16px 28px 8px"><a href="${esc(input.deskUrl)}" style="display:inline-block;background:${laurel};color:#ffffff;font:600 14px/1 Arial,sans-serif;text-decoration:none;padding:12px 18px;border-radius:999px">${esc(c.open)}</a></td></tr>
<tr><td style="padding:12px 28px 24px;${small}">
${held ? `<p style="margin:0 0 6px">${esc(c.held(held))}</p>` : ""}<p style="margin:0 0 6px">${esc(c.sealedNote)}</p>
<p style="margin:0">${esc(c.why)}${input.unsubscribeUrl ? ` <a href="${esc(input.unsubscribeUrl)}" style="color:${laurel}">${esc(c.unsubscribe)}</a>` : ""}</p>
</td></tr></table></td></tr></table></body></html>`;
  return { subject, html, text: t.join("\n"), count: e.total, held, edition: e };
}

// ---- Schedule (E4) ----

export const SEND_HOUR = 8;
/** Last local hour the scheduled send still goes out; a desk switched on later on Monday waits for next week. */
export const LAST_HOUR = 11;

export type Local = { ymd: string; weekday: number; hour: number };

/** The owner's local date and hour. Uses the IANA zone when the runtime knows it, else the saved UTC offset. */
export function localParts(at: Date, tz: string, offsetMinutes: number): Local {
  try {
    const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23", weekday: "short" });
    const parts = Object.fromEntries(f.formatToParts(at).map((x) => [x.type, x.value]));
    const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.weekday);
    if (wd >= 0 && parts.year && parts.month && parts.day && parts.hour) return { ymd: `${parts.year}-${parts.month}-${parts.day}`, weekday: wd, hour: Number(parts.hour) % 24 };
  } catch { /* unknown zone: fall through to the offset */ }
  const d = new Date(at.getTime() + offsetMinutes * 60_000);
  return { ymd: d.toISOString().slice(0, 10), weekday: d.getUTCDay(), hour: d.getUTCHours() };
}

/** A Date whose UTC calendar fields are the owner's local date (what buildBriefEmail and daysUntil expect on a UTC server). */
export const localNow = (l: Local): Date => new Date(`${l.ymd}T12:00:00Z`);

/** Is a scheduled send due now? `lastWeek` is the local Monday it last went out. */
export function isDue(l: Local, lastWeek: string | null): boolean {
  return l.weekday === 1 && l.hour >= SEND_HOUR && l.hour <= LAST_HOUR && lastWeek !== l.ymd;
}

/** The next scheduled send as a local date (yyyy-mm-dd), for the Settings line "Next brief: Monday, Dec 7, 8 AM". */
export function nextMonday(l: Local, lastWeek: string | null): string {
  const base = new Date(`${l.ymd}T12:00:00Z`);
  const ahead = l.weekday === 1 && l.hour <= LAST_HOUR && lastWeek !== l.ymd ? 0 : ((8 - l.weekday) % 7) || 7;
  return new Date(base.getTime() + ahead * 86_400_000).toISOString().slice(0, 10);
}

export const EMAIL = /^[^\s@<>()",;:\\[\]]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
export const cleanEmail = (s: string): string | null => { const t = s.trim().toLowerCase(); return t.length <= 254 && EMAIL.test(t) ? t : null; };
