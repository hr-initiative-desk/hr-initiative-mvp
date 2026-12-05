// R-Tier 1. What each MCP tool answers, worked out from the shared board convex/mcp.ts:begin hands back (never a sealed item).
// Pure and unit tested. Fails closed a second time: anything not on the shared list is never read here, and nothing here
// counts, scores or ranks a person. Lists are ordered by date and title only.
import type { OpenProposal, SharedItem } from "../../../convex/mcp";
import { buildBrief, briefText } from "@/lib/brief/brief";
import type { Item } from "@/lib/data/types";
import { daysUntil, shortDate } from "@/ui/format";

export type { OpenProposal, SharedItem };
export type When = "overdue" | "this_week" | "next_two_weeks" | "all";
export type Whose = "me" | "desk";
/** One card as an outside AI sees it: the work, its date, its owner's name as written, and the line of notes it came from. */
export type Card = { id: string; title: string; status: SharedItem["status"]; owner: string | null; due: string | null; days_until_due: number | null; area: string; project: string | null; source_quote: string };

const words = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Whether a card's owner (free text from the notes) names this person: the full name, the first name, or a short form of it. */
export function isMine(owner: string | null, me: string | null): boolean {
  if (!owner || !me) return false;
  const o = words(owner), m = words(me);
  if (!o.length || !m.length) return false;
  if (o.join(" ") === m.join(" ") || (o[0] === m[0] && (o.length === 1 || m.length === 1))) return true;
  return o.length === 1 && o[0].length >= 2 && m[0].startsWith(o[0]);
}

const byDue = (a: SharedItem, b: SharedItem) => (a.due ?? "9999").localeCompare(b.due ?? "9999") || a.title.localeCompare(b.title);
const shared = (list: SharedItem[]) => list.filter((i) => (i as { sealed?: unknown }).sealed === undefined || (i as { sealed?: unknown }).sealed === false);

export function card(i: SharedItem, now: Date): Card {
  return { id: i.id, title: i.title, status: i.status, owner: i.owner, due: i.due, days_until_due: i.due ? daysUntil(i.due, now) : null, area: i.area, project: i.project, source_quote: i.quote };
}

export function commitments(items: SharedItem[], o: { me: string | null; when: When; whose: Whose; now: Date }): Card[] {
  return shared(items)
    .filter((i) => i.status !== "done" && (o.whose === "desk" || isMine(i.owner, o.me)))
    .filter((i) => {
      if (o.when === "all") return true;
      if (!i.due) return false;
      const d = daysUntil(i.due, o.now);
      return o.when === "overdue" ? d < 0 : o.when === "this_week" ? d <= 7 : d <= 14;
    })
    .sort(byDue)
    .map((i) => card(i, o.now));
}

export function search(items: SharedItem[], q: string, o: { includeDone: boolean; now: Date; limit?: number }): Card[] {
  const terms = words(q).filter((t) => t.length > 1);
  if (!terms.length) return [];
  return shared(items)
    .filter((i) => o.includeDone || i.status !== "done")
    .filter((i) => { const hay = words([i.title, i.detail ?? "", i.owner ?? "", i.project ?? "", i.quote, i.area].join(" ")).join(" "); return terms.every((t) => hay.includes(t)); })
    .sort(byDue)
    .slice(0, o.limit ?? 20)
    .map((i) => card(i, o.now));
}

export type ItemView = Card & { detail: string | null; waits_on: Card | null; holding_up: Card[] };
export function itemView(items: SharedItem[], id: string, now: Date): ItemView | null {
  const list = shared(items);
  const i = list.find((x) => x.id === id);
  if (!i) return null;
  const b = i.waitsOn ? list.find((x) => x.id === i.waitsOn) ?? null : null;
  return { ...card(i, now), detail: i.detail, waits_on: b ? card(b, now) : null, holding_up: list.filter((x) => x.waitsOn === i.id && x.status !== "done").sort(byDue).map((x) => card(x, now)) };
}

export type Waiting = { needs_your_yes: OpenProposal[]; holding_up_others: { yours: Card; waiting: Card[] }[]; you_wait_on: { yours: Card; on: Card }[] };
/** Proposals that need this person's yes, their open cards that other cards wait on, and their cards waiting on someone else's. */
export function waitingOnMe(items: SharedItem[], proposals: OpenProposal[], o: { me: string | null; now: Date }): Waiting {
  const list = shared(items);
  const open = list.filter((i) => i.status !== "done");
  const mine = open.filter((i) => isMine(i.owner, o.me)).sort(byDue);
  const byId = new Map(list.map((i) => [i.id, i]));
  return {
    needs_your_yes: [...proposals].sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999") || a.title.localeCompare(b.title)),
    holding_up_others: mine.map((m) => ({ yours: card(m, o.now), waiting: open.filter((x) => x.waitsOn === m.id).sort(byDue).map((x) => card(x, o.now)) })).filter((r) => r.waiting.length > 0),
    you_wait_on: mine.flatMap((m) => { const b = m.waitsOn ? byId.get(m.waitsOn) : undefined; return b && b.status !== "done" ? [{ yours: card(m, o.now), on: card(b, o.now) }] : []; }),
  };
}

/** The Monday brief as plain text, from the shared board only. */
export function mondayBrief(items: SharedItem[], now: Date): { text: string; count: number } {
  const asItems: Item[] = shared(items).map((i) => ({ id: i.id, workspaceId: "", createdBy: "", proposalId: null, title: i.title, detail: i.detail, status: i.status, ownerName: i.owner, dueDate: i.due, hrFunction: i.area, sealed: false, sourceQuote: i.quote, project: i.project }));
  const b = buildBrief(asItems, now);
  const label = now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
  return { text: briefText(b, label), count: asItems.length };
}

/** One readable line per card for the text part of a tool answer. */
export function line(c: Card): string {
  const due = c.due ? (c.days_until_due !== null && c.days_until_due < 0 ? `was due ${shortDate(c.due)}` : `due ${shortDate(c.due)}`) : "no date";
  return `- ${c.title} (${c.owner ?? "no owner yet"}, ${due}) [${c.id}]\n  From the notes: "${c.source_quote}"`;
}
