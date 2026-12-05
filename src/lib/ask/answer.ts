// R-Tier 1. Ask the desk: answers from the board data in this browser, with no model call.
// Fails closed like the Monday brief: anything not explicitly unsealed is dropped before it is read, so a sealed item can never
// appear in an answer, even as a search hit. Answers describe work (counts, dates, gaps), never a person's score or rank.
import { openBlocker, shortTitle } from "@/lib/waits/waits";
import type { Item } from "@/lib/data/types";
import { daysUntil, shortDate } from "@/ui/format";
import { copy } from "@/ui/copy";

export type Intent = "waiting" | "stuck" | "help" | "projects" | "due" | "owners" | "search";
export type AnswerLine = { id: string; text: string; note?: string };
/** `lead` and `lines` may be spoken; `note` is screen only (framing and disclaimers are never read aloud). */
export type Answer = { intent: Intent; lead: string; lines: AnswerLine[]; note?: string };
export type Waiting = { title: string; project: string | null; sealed: boolean };
/** `all` is the whole shareable board (before any project filter), so a card waiting on another project's card still counts as stuck. */
export type AskInput = { items: Item[]; waiting: Waiting[]; now: Date; all?: Item[] };

const escRe = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Whole words or phrases (plural s allowed), so "late" never matches "template". "summar" is a stem on purpose. */
const has = (q: string, words: string[]) => words.some((w) => new RegExp(`(?<![\\p{L}])${escRe(w)}${w === "summar" ? "" : "(?:e?s)?(?![\\p{L}])"}`, "u").test(q));
const STOP = new Set(["the", "and", "for", "are", "what", "who", "how", "about", "with", "this", "that", "tell", "show", "from", "any", "all", "our", "your", "you", "can", "has", "have", "was", "were", "does", "did", "please", "there"]);

export function intentOf(question: string): Intent {
  const q = question.toLowerCase();
  // A question about how a person is doing is answered about the work instead (no field scores or ranks a person).
  if (has(q, ["needs help", "need help", "most help", "a hand", "struggling", "overloaded", "overworked", "busiest", "drowning", "underwater", "most work"])) return "help";
  if (has(q, ["waiting", "approve", "my yes", "need a yes", "for me"])) return "waiting";
  if (has(q, ["bottleneck", "stuck", "blocked", "overdue", "late", "behind", "risk"])) return "stuck";
  if (has(q, ["summar", "project", "status", "progress", "overview"])) return "projects";
  if (has(q, ["due", "this week", "deadline", "soon", "next week"])) return "due";
  if (has(q, ["who", "owner", "owns", "assigned"])) return "owners";
  return "search";
}

const byDue = (a: Item, b: Item) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999");
/** How many distinct people a card names in its roles: a count about the work, not about anyone. */
export const people = (i: Item) => {
  const r = i.roles;
  if (!r) return i.ownerName ? 1 : 0;
  return new Set([r.responsible, r.approve, ...r.consult, ...r.support, ...r.inform].filter(Boolean)).size;
};
const active = (i: Item) => i.status !== "done";

/** Open work due within 7 days (or late by at most 14 days), nearest date first, then the most people it touches. Never a sealed item. */
export function topThree(input: Item[], now: Date): Item[] {
  return input
    .filter((i) => i.sealed === false && active(i) && !!i.dueDate && daysUntil(i.dueDate, now) <= 7 && daysUntil(i.dueDate, now) >= -14)
    .sort((a, b) => byDue(a, b) || people(b) - people(a) || a.title.localeCompare(b.title))
    .slice(0, 3);
}

export function answer(question: string, input: AskInput): Answer {
  const items = input.items.filter((i) => i.sealed === false);
  const waiting = input.waiting.filter((w) => w.sealed === false);
  const intent = intentOf(question);
  const a = copy.ask;
  const due = (i: Item) => (i.dueDate ? a.due(shortDate(i.dueDate)!) : a.noDate);

  if (intent === "waiting") {
    return { intent, lead: a.leadWaiting(waiting.length), lines: waiting.map((w, k) => ({ id: `w${k}`, text: w.title, note: w.project ?? undefined })) };
  }
  if (intent === "stuck" || intent === "help") {
    const late = (i: Item) => !!i.dueDate && daysUntil(i.dueDate, input.now) < 0;
    const board = (input.all ?? input.items).filter((i) => i.sealed === false);
    const held = (i: Item) => openBlocker(i, board);
    const rank = (i: Item) => (late(i) ? 0 : held(i) ? 1 : !i.ownerName ? 2 : 3);
    const stuck = items.filter((i) => active(i) && (late(i) || held(i) || !i.ownerName || !i.dueDate)).sort((x, y) => rank(x) - rank(y) || byDue(x, y));
    return {
      intent, lead: intent === "help" ? a.leadHelp(stuck.length) : a.leadStuck(stuck.length), note: intent === "help" ? a.helpNote : undefined,
      lines: stuck.map((i) => ({ id: i.id, text: i.title, note: late(i) ? a.overdue(-daysUntil(i.dueDate!, input.now)) : held(i) ? copy.waits.chip(shortTitle(held(i)!.title)) : !i.ownerName ? a.noOwner : a.noDate })),
    };
  }
  if (intent === "projects") {
    const by = new Map<string, Item[]>();
    for (const i of items) { const k = i.project ?? copy.projects.none; by.set(k, [...(by.get(k) ?? []), i]); }
    const lines = [...by.entries()].map(([name, l]) => ({ id: name, text: a.projectLine(name, l.filter((i) => i.status === "done").length, l.length, l.filter((i) => i.status === "open").length) }));
    return { intent, lead: by.size ? a.leadProjects(by.size) : a.leadEmpty, lines };
  }
  if (intent === "due") {
    const week = items.filter((i) => active(i) && i.dueDate && daysUntil(i.dueDate, input.now) >= 0 && daysUntil(i.dueDate, input.now) <= 7).sort(byDue);
    return { intent, lead: a.leadDue(week.length), lines: week.map((i) => ({ id: i.id, text: i.title, note: [i.ownerName ?? a.noOwner, due(i)].join(", ") })) };
  }
  if (intent === "owners") {
    const by = new Map<string, number>();
    for (const i of items.filter(active)) { const k = i.ownerName ?? a.noOwner; by.set(k, (by.get(k) ?? 0) + 1); }
    const lines = [...by.entries()].sort((x, y) => x[0].localeCompare(y[0])).map(([who, k]) => ({ id: who, text: a.ownerLine(who, k) }));
    return { intent, lead: lines.length ? a.leadOwners : a.leadEmpty, note: lines.length ? a.ownersNote : undefined, lines };
  }
  const words = question.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !STOP.has(w));
  const titleWords = (t: string) => new Set(t.toLowerCase().split(/[^\p{L}\p{N}]+/u));
  const hits = words.length ? items.filter((i) => { const tw = titleWords(i.title); return words.some((w) => tw.has(w) || [...tw].some((x) => x.length > 3 && x.startsWith(w) && w.length > 3)); }).sort(byDue) : [];
  return { intent, lead: hits.length ? a.leadSearch(hits.length) : a.leadNone, lines: hits.map((i) => ({ id: i.id, text: i.title, note: due(i) })) };
}
