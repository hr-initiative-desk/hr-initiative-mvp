// R-Tier 1. What the desk says out loud. Built only from answers and briefs that already dropped sealed work,
// then checked again: any text the sensitivity net flags is never spoken (fail closed), by either voice.
import { scanSensitivity } from "@/lib/sensitivity";
import type { Answer } from "@/lib/ask/answer";
import type { Brief, BriefLine } from "@/lib/brief/brief";
import { shortDate } from "@/ui/format";
import { copy } from "@/ui/copy";

/** Longest text the desk will say in one go. Keeps a spoken answer short and caps what one request can spend. */
export const MAX_SPEECH = 1200;
/** Lines read aloud before the desk sums up the rest. Three, like a colleague: the point, not the whole list. */
const SPOKEN_LINES = 3;

const clean = (t: string) => t.replace(/[“”"]/g, "").replace(/\s+/g, " ").replace(/[.\s]+$/, "").trim();
const sentence = (t: string) => { const c = clean(t); return c ? `${c}.` : ""; };

export type Speech = { ok: true; text: string } | { ok: false; reason: "empty" | "sensitive" };

/** Final gate for every spoken line: trimmed, capped, and refused outright if the net finds a sealed category word. */
export function speakable(text: string): Speech {
  const full = text.replace(/\s+/g, " ").trim();
  if (!full) return { ok: false, reason: "empty" };
  // Scan the whole text before cutting it, so a word split by the cap can never slip past the net.
  if (scanSensitivity(full).categories.length > 0) return { ok: false, reason: "sensitive" };
  return { ok: true, text: full.slice(0, MAX_SPEECH) };
}

/** A Desk answer as speech: the lead, the first few lines, and a count of the rest. The on-screen note is never spoken. */
export function answerSpeech(a: Answer): Speech {
  const v = copy.voice;
  const lines = a.lines.slice(0, SPOKEN_LINES).map((l) => sentence(l.note ? `${l.text}, ${l.note}` : l.text));
  const more = a.lines.length - SPOKEN_LINES;
  return speakable([sentence(a.lead.replace(/:$/, "")), ...lines, more > 0 ? v.andMore(more) : ""].filter(Boolean).join(" "));
}

/** An agent plan's summary as speech: the first two sentences. The rest (steps, drafts) stays on screen. */
export function summarySpeech(summary: string): Speech {
  const parts = summary.replace(/\s+/g, " ").trim().match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [];
  return speakable(parts.slice(0, 2).map((p) => p.trim()).join(" "));
}

/** The Monday brief as speech. Takes the brief built by buildBrief, which already dropped anything sealed. */
export function briefSpeech(b: Brief, dateLabel: string): Speech {
  const v = copy.voice;
  const say = (l: BriefLine) => sentence([l.title, l.owner, l.due ? `${copy.brief.due} ${shortDate(l.due)}` : null].filter(Boolean).join(", "));
  const part = (head: string, ls: BriefLine[]) => (ls.length ? [sentence(v.section(head, ls.length)), ...ls.slice(0, 3).map(say), ls.length > 3 ? v.andMore(ls.length - 3) : ""] : []);
  const total = b.counts.open + b.counts.inProgress + b.counts.done;
  if (total === 0) return speakable(v.briefEmpty);
  return speakable([
    sentence(v.briefOpen(dateLabel)), sentence(copy.brief.textCounts(b.counts.open, b.counts.inProgress, b.counts.done)),
    ...part(copy.brief.overdue, b.overdue), ...part(copy.brief.dueThisWeek, b.dueThisWeek), ...part(copy.brief.noOwner, b.noOwner),
    v.briefClose,
  ].filter(Boolean).join(" "));
}
