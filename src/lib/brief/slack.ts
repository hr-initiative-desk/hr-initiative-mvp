// R-Tier 1. The Monday brief as a Slack message (Block Kit). Pure: convex/briefSlack.ts sends it and the Settings preview shows it.
// Rules:
// S1 Same cards as the email: shareableForEmail (sealed dropped, net-flagged held and only counted). Nothing ranks a person.
// S2 Every card value is escaped for Slack mrkdwn (& < >), so a title can never become a formatted link or a mention
//    (<!channel>, <@U..>), including in the notification text. The only button links to the desk; link previews are off.
// S3 Only a real Slack incoming webhook URL is accepted (https://hooks.slack.com/services/T.../B.../...), so the server never
//    posts anywhere else.
import type { Item } from "@/lib/data/types";
import { shortDate } from "@/ui/format";
import { buildEdition, featured, type Story } from "./edition";
import { shareableForEmail } from "./email";
import { briefSlack as c } from "@/ui/copy/briefSlack";
import { copy } from "@/ui/copy";

const p = copy.brief.paper;

/** S2: Slack's three control characters. */
export const mrk = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const WEBHOOK = /^https:\/\/hooks\.slack\.com\/services\/T[A-Z0-9]{4,20}\/B[A-Z0-9]{4,20}\/[A-Za-z0-9]{16,40}$/;
export const cleanWebhook = (s: string): string | null => { const t = s.trim(); return WEBHOOK.test(t) ? t : null; };
export const cleanLabel = (s: string): string | null => {
  const t = s.normalize("NFC").replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩<>&]/g, "").trim().slice(0, 60);
  return t.length > 0 ? t : null;
};

type Block = Record<string, unknown>;
export type SlackInput = { items: Item[]; now: Date; deskName: string; deskUrl: string };
export type BriefSlack = { text: string; blocks: Block[]; count: number; held: number };

const day = (now: Date) => now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
const meta = (s: Story) => [s.owner ?? p.kicker.noOwner, s.due ? `${copy.brief.due} ${shortDate(s.due)}` : null, s.area, s.project].filter(Boolean).join(" · ");
/** Section text under Slack's 3000 limit, cut at whole lines so an escape or emoji is never split. */
const fit = (lines: string[]) => { const out: string[] = []; let n = 0; for (const l of lines) { if (n + l.length + 1 > 2900) break; out.push(l); n += l.length + 1; } return out.join("\n"); };
const quote =(q: string) => `>“${mrk(q).replace(/\n/g, " ")}”`;

export function buildBriefSlack(input: SlackInput): BriefSlack {
  const { items, held } = shareableForEmail(input.items);
  const e = buildEdition(items, input.now);
  const desk = mrk(input.deskName.trim() || p.desk);
  const when = day(input.now);
  const text = c.fallback(desk, mrk(when), e.total);
  const blocks: Block[] = [
    { type: "header", text: { type: "plain_text", text: c.header, emoji: false } },
    { type: "context", elements: [{ type: "mrkdwn", text: `${desk} · ${mrk(when)}` }] },
  ];
  if (!e.lead) blocks.push({ type: "section", text: { type: "mrkdwn", text: mrk(c.empty) } });
  else {
    blocks.push({ type: "section", fields: e.numbers.map((n) => ({ type: "mrkdwn", text: `*${n.value}*  ${mrk(p.stat[n.key])}` })).slice(0, 10) });
    blocks.push({ type: "divider" });
    for (const s of [e.lead, ...e.stories]) {
      const lines = [`*${mrk(p.kicker[s.kicker].toUpperCase())}*`, `*${mrk(s.title)}*`, mrk(meta(s))];
      if (s.quote) lines.push(quote(s.quote));
      blocks.push({ type: "section", text: { type: "mrkdwn", text: fit(lines) } });
    }
    const seen = featured(e);
    const rest = [
      { title: copy.brief.overdue, lines: e.brief.overdue },
      { title: copy.brief.dueThisWeek, lines: e.brief.dueThisWeek },
      { title: copy.brief.inProgress, lines: e.brief.inProgress },
      { title: copy.brief.noOwner, lines: e.brief.noOwner },
    ].map((l) => ({ ...l, lines: l.lines.filter((x) => !seen.has(x.id)).slice(0, 8) })).filter((l) => l.lines.length);
    if (rest.length) {
      blocks.push({ type: "divider" });
      for (const l of rest) {
        const body = l.lines.map((x) => `• ${mrk(x.title.replace(/[.\s]+$/, ""))}${x.owner ? ` · ${mrk(x.owner)}` : ""}${x.due ? ` · ${mrk(`${copy.brief.due} ${shortDate(x.due)}`)}` : ""}`);
        blocks.push({ type: "section", text: { type: "mrkdwn", text: fit([`*${mrk(l.title)}*`, ...body]) } });
      }
    }
  }
  blocks.push({ type: "actions", elements: [{ type: "button", text: { type: "plain_text", text: c.open, emoji: false }, url: input.deskUrl }] });
  const foot = [c.sealedNote, held ? c.held(held) : null, c.why].filter(Boolean).join(" ");
  blocks.push({ type: "context", elements: [{ type: "mrkdwn", text: mrk(foot) }] });
  return { text, blocks, count: e.total, held };
}
