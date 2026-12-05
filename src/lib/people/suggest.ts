// Owner suggestion (R19). When the notes name no owner, the desk can suggest one from the desk's own profiles:
// the person who owns the card's area, or, failing that, the one person whose job title names what the card is about.
// It is a proposal only: a person presses "Use" and then approves the card, so nothing is ever assigned automatically.
//
// Red line (and EU AI Act Annex III, point 4: AI that allocates tasks to workers on personal traits or behaviour is high risk):
// the only inputs are the card's words and area, and each profile's title and areas, which describe the role, not the person.
// It never reads workload, card counts, tenure, history, speed or anything a person did. Ties are not broken by any of those:
// when two people fit equally, it says so and suggests no one.
import type { Profile } from "./profiles";

export type SuggestInput = { title: string; detail?: string | null; sourceQuote?: string | null; hrFunction: string; ownerName?: string | null };
export type Suggestion =
  | { kind: "pick"; name: string; because: "area" | "area_title" | "title"; area: string | null; word: string | null }
  | { kind: "tie"; names: string[]; area: string | null };

// Words in a job title that say nothing about what the person owns.
const GENERIC = new Set("and the of for with head lead leader senior junior chief principal associate assistant partner specialist coordinator manager director officer generalist business people team staff global regional interim acting vice president".split(" "));
const STOP = new Set("the a an and or of to for with on in by at from his her their its all new two three four this that".split(" "));
const stem = (w: string) => w.slice(0, 5);
const words = (s: string, drop: Set<string>) => s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N} ]+/gu, " ").split(/\s+/).filter((w) => w.length > 3 && !drop.has(w) && !STOP.has(w));

/** The title words of a profile that also appear in the card's text, as display words. */
function titleHits(p: Profile, text: Set<string>): string[] {
  return p.title ? words(p.title, GENERIC).filter((w) => text.has(stem(w))) : [];
}

/** Suggest an owner for a card with none. Returns null when the card already has an owner or nothing fits. Pure. */
export function suggestOwner(card: SuggestInput, profiles: readonly Profile[]): Suggestion | null {
  if (card.ownerName && card.ownerName.trim()) return null;
  const text = new Set(words([card.title, card.detail ?? "", card.sourceQuote ?? ""].join(" "), new Set()).map(stem));
  const area = card.hrFunction;
  const owners = profiles.filter((p) => p.areas.some((a) => a.toLowerCase() === area.toLowerCase()));
  if (owners.length === 1) return { kind: "pick", name: owners[0].name, because: "area", area, word: null };
  if (owners.length > 1) {
    const hit = owners.map((p) => ({ p, w: titleHits(p, text) })).filter((x) => x.w.length);
    if (hit.length === 1) return { kind: "pick", name: hit[0].p.name, because: "area_title", area, word: hit[0].w[0] };
    return { kind: "tie", names: owners.map((p) => p.name).sort((a, b) => a.localeCompare(b)), area };
  }
  const byTitle = profiles.map((p) => ({ p, w: titleHits(p, text) })).filter((x) => x.w.length);
  if (byTitle.length === 1) return { kind: "pick", name: byTitle[0].p.name, because: "title", area: null, word: byTitle[0].w[0] };
  return null;
}
