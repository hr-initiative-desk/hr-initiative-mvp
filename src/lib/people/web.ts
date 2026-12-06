// The accountability web on People: who is named on which open card, and in which role (RASCI from the meeting notes).
// It is built only from items the viewer can already read. It shows links and counts of cards; it never scores, rates or ranks anyone.
import type { Item } from "@/lib/data/types";
import { normName } from "./mine";

export type WebRole = "responsible" | "approve" | "support" | "consult" | "inform";
export const ROLE_ORDER: WebRole[] = ["responsible", "approve", "support", "consult", "inform"];
export type WebLink = { person: string; card: string; role: WebRole };
export type Web = { people: { name: string; cards: number }[]; cards: Item[]; links: WebLink[] };

export function buildWeb(items: Item[]): Web {
  const cards = items.filter((i) => i.status !== "done");
  const links: WebLink[] = [];
  // One person per spelling: "dana  reyes" and "Dana Reyes" are the same name; the first spelling seen is shown.
  const display = new Map<string, string>();
  const canon = (n: string) => { const t = n.replace(/\s+/g, " ").trim(); const k = normName(t); if (!display.has(k)) display.set(k, t); return display.get(k)!; };
  for (const i of cards) {
    const r = i.roles ?? { responsible: null, approve: null, consult: [], support: [], inform: [] };
    // The card's owner is the responsible person. roles.responsible is the meeting's RASCI guess, copied once at approval: an owner
    // picked or filled in on Intake, or changed later, never reaches it, so it is only a fallback for a card with no owner.
    const named: Record<WebRole, (string | null)[]> = { responsible: [i.ownerName ?? r.responsible], approve: [r.approve], support: r.support, consult: r.consult, inform: r.inform };
    const seen = new Set<string>();
    for (const role of ROLE_ORDER) for (const n of named[role]) {
      const name = n ? canon(n) : "";
      if (!name || seen.has(name)) continue;
      seen.add(name);
      links.push({ person: name, card: i.id, role });
    }
  }
  const count = new Map<string, number>();
  for (const l of links) count.set(l.person, (count.get(l.person) ?? 0) + 1);
  const people = [...count.entries()].map(([name, n]) => ({ name, cards: n })).sort((a, b) => a.name.localeCompare(b.name));
  return { people, cards: cards.filter((c) => links.some((l) => l.card === c.id)), links };
}
