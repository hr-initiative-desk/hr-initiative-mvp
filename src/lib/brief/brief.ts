// R-Tier 1. The Monday status brief. The app feeds it only boardShareable (R6: never a sealed item), and it drops
// anything not explicitly unsealed if one ever reaches it. It is shown for a person to copy; nothing here sends anything anywhere.
import type { Item } from "@/lib/data/types";
import { daysUntil, shortDate } from "@/ui/format";
import { copy } from "@/ui/copy";

export type BriefLine = { id: string; title: string; owner: string | null; due: string | null };
export type Brief = {
  overdue: BriefLine[];
  dueThisWeek: BriefLine[];
  inProgress: BriefLine[];
  done: BriefLine[];
  noOwner: BriefLine[];
  counts: { open: number; inProgress: number; done: number };
};

const line = (i: Item): BriefLine => ({ id: i.id, title: i.title, owner: i.ownerName, due: i.dueDate });
const byDue = (a: Item, b: Item) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999");

/** Fails closed: anything not explicitly unsealed is dropped before the brief looks at it. */
export function buildBrief(input: Item[], now: Date): Brief {
  const items = input.filter((i) => i.sealed === false);
  const notDone = items.filter((i) => i.status !== "done").sort(byDue);
  const overdue = notDone.filter((i) => i.dueDate && daysUntil(i.dueDate, now) < 0);
  const week = notDone.filter((i) => i.dueDate && daysUntil(i.dueDate, now) >= 0 && daysUntil(i.dueDate, now) <= 7);
  const placed = new Set([...overdue, ...week].map((i) => i.id));
  return {
    overdue: overdue.map(line),
    dueThisWeek: week.map(line),
    inProgress: notDone.filter((i) => i.status === "in_progress" && !placed.has(i.id)).map(line),
    done: items.filter((i) => i.status === "done").map(line),
    noOwner: notDone.filter((i) => !i.ownerName).map(line),
    counts: {
      open: items.filter((i) => i.status === "open").length,
      inProgress: items.filter((i) => i.status === "in_progress").length,
      done: items.filter((i) => i.status === "done").length,
    },
  };
}

/** Plain text to paste into an email or chat, held for a person to send. */
export function briefText(b: Brief, dateLabel: string): string {
  const c = copy.brief;
  const fmt = (l: BriefLine) => `- ${l.title.replace(/[.\s]+$/, "")}${l.owner ? ` (${l.owner})` : ""}${l.due ? `, ${c.due} ${shortDate(l.due)}` : ""}`;
  const parts = [c.textTitle(dateLabel), c.textCounts(b.counts.open, b.counts.inProgress, b.counts.done)];
  const add = (h: string, ls: BriefLine[]) => { if (ls.length) parts.push("", h, ...ls.map(fmt)); };
  add(c.overdue, b.overdue);
  add(c.dueThisWeek, b.dueThisWeek);
  add(c.inProgress, b.inProgress);
  add(c.noOwner, b.noOwner);
  add(c.done, b.done);
  parts.push("", c.footer);
  return parts.join("\n");
}
