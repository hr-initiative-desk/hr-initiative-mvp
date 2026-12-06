// R-Tier 1. The team cards on People: one row per profile, then anyone named on a shared open card who has no profile yet.
// The count is of open cards a person is named on, never a score.
import { normName } from "./mine";
import type { Profile } from "./profiles";
import { buildWeb } from "./web";
import type { Item } from "@/lib/data/types";

export type Row = { name: string; profile: Profile | null; cards: number };

/** Profiles first, then anyone named on a shared open card (open or in progress) who has no profile yet. Sealed cards never count:
 *  these cards are public to the desk. A profile matches card names the way Today's "Yours" does (normName: case, spaces, width). */
export function teamRows(profiles: readonly Profile[], items: Item[]): Row[] {
  const web = buildWeb(items.filter((i) => !i.sealed));
  const count = (n: string) => web.people.find((p) => normName(p.name) === normName(n))?.cards ?? 0;
  const rows: Row[] = profiles.map((p) => ({ name: p.name, profile: p, cards: count(p.name) }));
  for (const p of web.people) if (!profiles.some((q) => normName(q.name) === normName(p.name))) rows.push({ name: p.name, profile: null, cards: p.cards });
  return rows.sort((a, b) => a.name.localeCompare(b.name));
}

