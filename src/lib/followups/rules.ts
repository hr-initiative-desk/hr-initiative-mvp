// R-Tier 1. The follow-up agent's rules, pure so they are tested exactly.
// Which commitments get a nudge, what a nudge may say, and what the overnight desk reports as changed.
// Red lines: only shareable cards (never sealed), never a card whose words trip the sensitivity net, drafts only to the card's
// own owner, every draft quotes the notes the card came from, and a draft talks about the work, never rates or ranks the person.
import { teamOf } from "@/lib/people/teams";
import { scanSensitivity } from "@/lib/sensitivity";
import { COMPARE, JUDGING, URLISH } from "@/lib/agent/tools";

export type Tone = "warm" | "brief" | "formal";
export type Channel = "email" | "chat";
export const TONES: Tone[] = ["warm", "brief", "formal"];
export const CHANNELS: Channel[] = ["email", "chat"];

/** The fields of a board card the rules read. Matches Item, so the desk passes its cards straight in. */
export type CardIn = {
  id: string; title: string; status: "open" | "in_progress" | "done"; ownerName: string | null; dueDate: string | null;
  sealed: boolean; sourceQuote: string; project?: string | null;
};
export type FollowCard = {
  id: string; title: string; owner: string; due: string; quote: string; project: string | null;
  /** Whole days from today to the due date; negative when late. */
  days: number; kind: "overdue" | "soon";
};
export type Draft = { id: string; to: string; subject: string; text: string; quote: string; tone: Tone; channel: Channel };

/** Due within this many days counts as soon. */
export const SOON_DAYS = 3;
export const MAX_FOLLOWUPS = 12;
const QUOTE_MAX = 280;

/** Words that compare a person with others or describe a habit, on top of the agent's JUDGING and COMPARE lists. */
const RANKS = /\b(than (?:anyone|everyone|others|the rest|most)|everyone else|rest of the team|as usual|you (?:always|never|keep|still haven't|still have not)|yet again|once again|late again)\b/i;
const DAY = 86_400_000;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
export const daysBetween = (today: string, due: string) => Math.round((Date.parse(due) - Date.parse(today)) / DAY);
const clean = (s: string) => s.replace(/\s+/g, " ").replace(/\s*[\u2014\u2013]\s*/g, ", ").trim();
const tidyTitle = (t: string) => clean(t).replace(/[.\s]+$/, "");
const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).replace(/\s+\S*$/, "")}...`);
export const firstName = (n: string) => n.trim().split(/\s+/)[0];

/** Trips the net anywhere in the card's words (title, owner, project, the notes quote). Fails closed. */
export const touchesSensitive = (c: CardIn) =>
  scanSensitivity([c.title, c.ownerName ?? "", c.project ?? "", c.sourceQuote].join(" \n ")).categories.length > 0;

// A team owner has no one to nudge: a draft would go to "Payroll". It waits for a person to be picked.
/** A card a person may be nudged about at all: shareable, still open, named owner, a date, a quote, and nothing sensitive. */
export function nudgeable(c: CardIn): boolean {
  return c.sealed === false && c.status !== "done" && !!c.ownerName?.trim() && !teamOf(c.ownerName) && !!c.dueDate && ISO.test(c.dueDate) &&
    !!c.sourceQuote?.trim() && !touchesSensitive(c);
}

export function toFollow(c: CardIn, today: string): FollowCard {
  const days = daysBetween(today, c.dueDate!);
  return {
    id: c.id, title: tidyTitle(c.title), owner: clean(c.ownerName!), due: c.dueDate!, quote: clip(clean(c.sourceQuote), QUOTE_MAX),
    project: c.project ?? null, days, kind: days < 0 ? "overdue" : "soon",
  };
}

/** The commitments to follow up: late, or due within `soonDays`. Ordered by the date on the work (latest first), never by person,
 *  so the list cannot read as a ranking of people. `held` counts shareable open cards left out only because the net flagged them. */
export function pickFollowups(cards: CardIn[], today: string, o: { soonDays?: number; max?: number } = {}): { list: FollowCard[]; held: number } {
  const soon = o.soonDays ?? SOON_DAYS;
  let held = 0;
  const list: FollowCard[] = [];
  for (const c of cards) {
    if (c.sealed !== false || c.status === "done" || !c.dueDate || !ISO.test(c.dueDate)) continue;
    const d = daysBetween(today, c.dueDate);
    if (d > soon) continue;
    if (!nudgeable(c)) { if (c.ownerName && touchesSensitive(c)) held++; continue; }
    list.push(toFollow(c, today));
  }
  list.sort((a, b) => a.days - b.days || a.title.localeCompare(b.title));
  return { list: list.slice(0, o.max ?? MAX_FOLLOWUPS), held };
}

/* ---------- Drafts ---------- */
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const longDate = (iso: string) => { const [, m, d] = iso.split("-").map(Number); return `${MONTHS[m - 1]} ${d}`; };

/** How the date reads in a draft. Facts about the work only. */
export function when(c: Pick<FollowCard, "days" | "due">): string {
  if (c.days < 0) return `The date on the board was ${longDate(c.due)}`;
  if (c.days === 0) return "It is due today";
  if (c.days === 1) return "It is due tomorrow";
  return `It is due ${longDate(c.due)}`;
}

/** The deterministic draft: used when no AI is set up, when the AI is unavailable, and when an AI draft breaks a rule. */
export function draftNudge(c: FollowCard, tone: Tone, channel: Channel): Draft {
  const hi = firstName(c.owner);
  const q = `"${c.quote}"`;
  const w = when(c);
  const subject = tone === "formal" ? `Following up: ${c.title}` : `Checking in: ${c.title}`;
  let text: string;
  if (channel === "chat") {
    text = tone === "brief"
      ? `Hi ${hi}, checking on "${c.title}". ${w}. From the notes: ${q} Still on track, or should we pick a new date?`
      : tone === "formal"
        ? `Hello ${hi}, I am following up on "${c.title}". ${w}. The notes say: ${q} Could you share where it stands?`
        : `Hi ${hi}, a friendly check-in on "${c.title}". ${w}. From the notes: ${q} Anything in the way I can help with?`;
  } else {
    text = tone === "brief"
      ? `Hi ${hi},\n\nChecking on "${c.title}". ${w}.\n\nFrom the notes: ${q}\n\nStill on track, or should we pick a new date?\n\nThanks`
      : tone === "formal"
        ? `Hello ${hi},\n\nI am following up on "${c.title}". ${w}.\n\nFor reference, the meeting notes say: ${q}\n\nCould you share where this stands, and whether the date still works? Please let me know if you need anything from me.\n\nThank you`
        : `Hi ${hi},\n\nA friendly check-in on "${c.title}". ${w}.\n\nFrom the notes: ${q}\n\nIs anything in the way, or would a new date help? I am glad to help clear a path.\n\nThanks`;
  }
  return { id: c.id, to: c.owner, subject, text, quote: c.quote, tone, channel };
}

/** Why a draft breaks the rules, or null when it is fine to show. `owners` is every owner on the shareable board. */
export function draftProblem(text: string, c: FollowCard, owners: string[]): "no_quote" | "sensitive" | "judging" | "link" | "other_person" | "dash" | null {
  if (!text.includes(c.quote)) return "no_quote";
  if (/[\u2014\u2013]/.test(text)) return "dash";
  const outside = text.split(c.quote).join(" ");
  if (scanSensitivity(text).categories.length) return "sensitive";
  if (JUDGING.test(outside) || RANKS.test(outside)) return "judging";
  if (URLISH.test(outside)) return "link";
  // A name may appear only if it is the card's owner, or it is already in the card's own words (the notes may name a colleague).
  const own = new Set([firstName(c.owner).toLowerCase()]);
  const words = `${c.title} ${c.quote}`.toLowerCase();
  const says = (t: string, n: string) => new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(t);
  for (const o of owners) {
    const f = firstName(o).toLowerCase();
    if (!own.has(f) && !says(words, f) && says(outside, f)) return "other_person";
  }
  // Any comparison next to the owner's name reads as a ranking.
  if (says(outside, firstName(c.owner)) && COMPARE.test(outside)) return "judging";
  return null;
}

/** Takes an AI draft only if it holds every rule; a missing quote is added back, anything else falls back to the built-in draft. */
export function acceptDraft(ai: { subject?: string; text: string }, c: FollowCard, tone: Tone, channel: Channel, owners: string[]): { draft: Draft; fellBack: boolean } {
  // Models sometimes repeat the subject as a first line; the subject has its own field.
  let text = ai.text.replace(/\r\n/g, "\n").replace(/^\s*subject:[^\n]*\n+/i, "").replace(/\s*[\u2014\u2013]\s*/g, ", ").trim().slice(0, 1200);
  if (text && !text.includes(c.quote)) text = `${text}\n\nFrom the notes: "${c.quote}"`;
  const subject = clean(ai.subject ?? "").slice(0, 120);
  const subjectOk = !!subject && !draftProblem(`${subject} "${c.quote}"`, c, owners);
  if (!text || draftProblem(text, c, owners)) return { draft: draftNudge(c, tone, channel), fellBack: true };
  return { draft: { ...draftNudge(c, tone, channel), text, subject: subjectOk ? subject : draftNudge(c, tone, channel).subject }, fellBack: false };
}

/** Opens the person's own mail app with the draft filled in. No address: they pick it and press send themselves. */
export const mailtoHref = (d: Pick<Draft, "subject" | "text">) => `mailto:?subject=${encodeURIComponent(d.subject)}&body=${encodeURIComponent(d.text)}`;

/* ---------- The review queue ---------- */
export type Decision = "approved" | "skipped" | "sent";
/** A decision belongs to one card at one due date and one owner: move the date or the owner and the card asks again. */
export const decisionKey = (c: Pick<FollowCard, "id" | "due" | "owner">) => `${c.id}@${c.due}@${c.owner}`;

/* ---------- Overnight desk ---------- */
export type Snap = Record<string, { s: CardIn["status"]; due: string | null; t: string }>;
export type Change = { id: string; title: string; what: "came_due" | "late" | "done" | "new" };

/** What the shareable board looked like, kept to compare with next time. Shareable cards only. */
export function snapshot(cards: CardIn[]): Snap {
  // A card the net flags is kept without its title, so nothing sensitive is stored in the browser.
  return Object.fromEntries(cards.filter((c) => c.sealed === false).map((c) => [c.id, { s: c.status, due: c.dueDate, t: touchesSensitive(c) ? "" : tidyTitle(c.title) }]));
}

/** What changed on the shareable board since the last pass, about the work only. A card the net flags shows no title. */
export function changesSince(prev: Snap | null, cards: CardIn[], today: string, prevDay: string | null, max = 8): Change[] {
  if (!prev) return [];
  const out: Change[] = [];
  for (const c of cards) {
    if (c.sealed !== false || touchesSensitive(c)) continue;
    const p = prev[c.id];
    const title = tidyTitle(c.title);
    if (!p) { out.push({ id: c.id, title, what: "new" }); continue; }
    if (c.status === "done" && p.s !== "done") { out.push({ id: c.id, title, what: "done" }); continue; }
    if (c.status === "done" || !c.dueDate) continue;
    const d = daysBetween(today, c.dueDate);
    const was = prevDay && p.due ? daysBetween(prevDay, p.due) : null;
    if (d < 0 && (was === null || was >= 0)) out.push({ id: c.id, title, what: "late" });
    else if (d >= 0 && d <= SOON_DAYS && (was === null || was > SOON_DAYS)) out.push({ id: c.id, title, what: "came_due" });
  }
  const order = { late: 0, came_due: 1, done: 2, new: 3 } as const;
  return out.sort((a, b) => order[a.what] - order[b.what] || a.title.localeCompare(b.title)).slice(0, max);
}

/** The overnight pass runs once per local day, on the first visit. */
export const shouldPrep = (preppedOn: string | null, today: string) => preppedOn !== today;
