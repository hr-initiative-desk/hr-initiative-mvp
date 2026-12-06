// The follow-up queue: which drafts Auto approves by itself, and how the waiting ones are grouped so the list does not pile up.
// Pure, no React. Approving a draft only lines its words up for the card's owner: nothing is sent from the desk (sending is
// ACTIONS.sendMessage, critical, and stays a person's own click on Copy or Open in mail).
import type { Level } from "@/lib/agentic/level";
import { ACTIONS, band, gate, type Gate } from "@/lib/agentic/risk";
import type { FollowCard } from "./rules";

/** How approving one draft goes ahead at this level. A draft a person edited, or the AI reworded, carries a guess. */
export function approveGate(level: Level, o: { edited: boolean; reworded: boolean }): Gate {
  return gate(level, band(o.edited || o.reworded ? ACTIONS.approveEditedFollowUp : ACTIONS.approveFollowUp));
}

/** True when Auto approves this draft by itself (after the hold with Stop). Never while a person is editing its words. */
export const autoApproves = (level: Level, o: { edited: boolean; reworded: boolean }) => !o.edited && approveGate(level, o) === "auto";

export type Group = { owner: string; items: FollowCard[] };

/** Waiting drafts grouped by owner, one message per person to think about at a time. Groups come in the order of their most
 *  pressing date (the work's dates, never a ranking of people); inside a group, the most pressing first. */
export function groupByOwner(list: FollowCard[]): Group[] {
  const by = new Map<string, FollowCard[]>();
  for (const f of list) by.set(f.owner, [...(by.get(f.owner) ?? []), f]);
  const groups = [...by.entries()].map(([owner, items]) => ({ owner, items: [...items].sort((a, b) => a.days - b.days || a.title.localeCompare(b.title)) }));
  return groups.sort((a, b) => a.items[0].days - b.items[0].days || a.owner.localeCompare(b.owner));
}

/** The first `cap` rows across groups, keeping group order; groups with nothing shown drop out. */
export function capGroups(groups: Group[], cap: number): { shown: Group[]; hidden: number } {
  let left = cap;
  const shown: Group[] = [];
  let total = 0;
  for (const g of groups) {
    total += g.items.length;
    if (left <= 0) continue;
    const items = g.items.slice(0, left);
    left -= items.length;
    shown.push({ owner: g.owner, items });
  }
  return { shown, hidden: total - (cap - Math.max(left, 0)) };
}
