// R-Tier 1. The Monday brief laid out as a newspaper edition: a lead story, a few more stories, short briefs,
// a by-the-numbers strip and a pull quote. Pure and deterministic: every word is a card's own title, its own
// source quote (verbatim, at most trimmed), or a fact on the card (owner, due date, area, project). It fails closed
// on sealed work like buildBrief, and it never ranks, rates or counts anything per person.
import type { Item } from "@/lib/data/types";
import { daysUntil } from "@/ui/format";
import { buildBrief, type Brief } from "./brief";

export type Kicker = "overdue" | "dueThisWeek" | "inProgress" | "noOwner" | "open" | "done";
export type Story = {
  id: string;
  title: string;
  kicker: Kicker;
  owner: string | null;
  due: string | null;
  /** Days from today to the due date; negative when late. Null with no date. */
  days: number | null;
  area: string;
  project: string | null;
  /** The card's own source words, verbatim, trimmed at a word if long. Empty when the card has none. */
  quote: string;
};
export type Edition = {
  brief: Brief;
  lead: Story | null;
  stories: Story[];
  pull: { id: string; text: string; title: string } | null;
  numbers: { key: "open" | "inProgress" | "done" | "overdue" | "dueThisWeek" | "noOwner"; value: number }[];
  /** Cards per area, most first. Counts of cards, never of people. */
  areas: { area: string; count: number }[];
  /** How many shareable cards the edition was built from. */
  total: number;
};

export const LEAD_QUOTE = 220;
export const STORY_QUOTE = 140;
export const STORIES = 3;

/** Trims at a word boundary and marks the cut. Never rewrites the words it keeps. */
export function trimQuote(text: string, max: number): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const at = cut.lastIndexOf(" ");
  return `${(at > max * 0.6 ? cut.slice(0, at) : cut).replace(/[\s,;:.]+$/, "")}…`;
}

const rank: Record<Kicker, number> = { overdue: 0, dueThisWeek: 1, inProgress: 2, noOwner: 3, open: 4, done: 5 };

function kickerOf(i: Item, now: Date): Kicker {
  if (i.status === "done") return "done";
  const d = i.dueDate ? daysUntil(i.dueDate, now) : null;
  if (d !== null && d < 0) return "overdue";
  if (d !== null && d <= 7) return "dueThisWeek";
  if (i.status === "in_progress") return "inProgress";
  if (!i.ownerName) return "noOwner";
  return "open";
}

/** Fails closed: anything not explicitly unsealed is dropped before the edition looks at it. */
export function buildEdition(input: Item[], now: Date): Edition {
  const items = input.filter((i) => i.sealed === false);
  const brief = buildBrief(items, now);
  const story = (i: Item, max: number): Story => ({
    id: i.id, title: i.title.replace(/[.\s]+$/, ""), kicker: kickerOf(i, now), owner: i.ownerName, due: i.dueDate,
    days: i.dueDate ? daysUntil(i.dueDate, now) : null, area: i.hrFunction, project: i.project ?? null,
    quote: trimQuote(i.sourceQuote ?? "", max),
  });
  // News order: most pressing first, then the nearest date, then the title so the same board always prints the same edition.
  const ordered = [...items].sort((a, b) =>
    rank[kickerOf(a, now)] - rank[kickerOf(b, now)]
    || (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999")
    || a.title.localeCompare(b.title));
  const lead = ordered[0] ? story(ordered[0], LEAD_QUOTE) : null;
  const stories = ordered.slice(1, 1 + STORIES).map((i) => story(i, STORY_QUOTE));
  // The pull quote comes from a card the page does not already quote: first from the cards past the stories, then from a story
  // (whose own quote the page then leaves out). Never the lead, which already shows its own words.
  const says = (i: Item) => (i.sourceQuote ?? "").trim().length >= 12;
  const pullFrom = ordered.slice(1 + STORIES).find(says) ?? ordered.slice(1, 1 + STORIES).find(says);
  const pull = pullFrom ? { id: pullFrom.id, text: trimQuote(pullFrom.sourceQuote, 160), title: pullFrom.title.replace(/[.\s]+$/, "") } : null;
  const areaCount = new Map<string, number>();
  for (const i of items) areaCount.set(i.hrFunction, (areaCount.get(i.hrFunction) ?? 0) + 1);
  return {
    brief, lead, stories, pull,
    numbers: [
      { key: "open", value: brief.counts.open },
      { key: "inProgress", value: brief.counts.inProgress },
      { key: "done", value: brief.counts.done },
      { key: "overdue", value: brief.overdue.length },
      { key: "dueThisWeek", value: brief.dueThisWeek.length },
      { key: "noOwner", value: brief.noOwner.length },
    ],
    areas: [...areaCount].map(([area, count]) => ({ area, count })).sort((a, b) => b.count - a.count || a.area.localeCompare(b.area)),
    total: items.length,
  };
}

/** Ids already given a story, so the short briefs below do not repeat them. */
export function featured(e: Edition): Set<string> {
  return new Set([e.lead?.id, ...e.stories.map((s) => s.id)].filter((x): x is string => !!x));
}
