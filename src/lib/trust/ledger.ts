// Earned autonomy (after solo-recruit-os docs/product/trust-graduation-v1.md, tightened for HR).
// Every kind of proposal (its HR area) starts at "one at a time". Clean approvals, made one by one with no edits,
// earn an OFFER of a quick yes for that area. The person turns it on or not; one click turns it off; two rejections
// while it is on turn it off by itself. A quick yes is still a person's click on a checked list, never an action
// the desk takes alone. Two things never graduate: sealed proposals and proposals about one named person.
// Pure functions only: the hook that stores the ledger lives in src/components/desk/useTrust.ts.
import type { Proposal } from "@/lib/extraction/postpass";

export const THRESHOLD = 5;
const KEEP = 10;
export const STRIKES = 2;

export type Outcome = "clean" | "edited" | "rejected";
export type AreaTrust = { outcomes: Outcome[]; on: boolean; strikes: number };
export type Ledger = Record<string, AreaTrust>;

const blank = (): AreaTrust => ({ outcomes: [], on: false, strikes: 0 });
const of = (l: Ledger, area: string) => l[area] ?? blank();

/** Clean approvals in a row, newest last. */
export function streak(t: AreaTrust | undefined): number {
  if (!t) return 0;
  let n = 0;
  for (let i = t.outcomes.length - 1; i >= 0 && t.outcomes[i] === "clean"; i--) n++;
  return n;
}

/** Sealed work and work about one named person stay one at a time, whatever the streak. */
export function canGraduate(p: Proposal): boolean {
  return p.sensitivity.level === "standard" && p.sensitivity.categories.length === 0;
}

/** True when the proposal may sit in the quick yes list: its area is on, and nothing on it needs a person's eyes
 *  (an owner and a date are stated, and the grounding pass raised no flag). */
export function quickEligible(p: Proposal, l: Ledger): boolean {
  return canGraduate(p) && of(l, p.hr_function).on && !!p.owner.name && !!p.due.date && p.flags.length === 0;
}

/** Record one person-made decision. Returns the new ledger and whether this decision switched the area off. */
export function record(l: Ledger, area: string, outcome: Outcome): { ledger: Ledger; dropped: boolean } {
  const t = of(l, area);
  const outcomes = [...t.outcomes, outcome].slice(-KEEP);
  const strikes = t.on && outcome === "rejected" ? t.strikes + 1 : t.strikes;
  const dropped = t.on && strikes >= STRIKES;
  const next: AreaTrust = {
    outcomes,
    on: t.on && !dropped,
    strikes: dropped ? 0 : strikes,
  };
  return { ledger: { ...l, [area]: next }, dropped };
}

/** Areas whose streak has earned an offer the person has not answered yet. */
export function offers(l: Ledger): string[] {
  return Object.keys(l).filter((a) => !l[a].on && streak(l[a]) >= THRESHOLD);
}

export const turnOn = (l: Ledger, area: string): Ledger => ({ ...l, [area]: { ...of(l, area), on: true, strikes: 0 } });
/** Back to one at a time, and the streak starts over. */
export const turnOff = (l: Ledger, area: string): Ledger => ({ ...l, [area]: { outcomes: [], on: false, strikes: 0 } });
/** "Not now": the streak starts over, so the offer comes back only after another full one. */
export const decline = (l: Ledger, area: string): Ledger => ({ ...l, [area]: { ...of(l, area), outcomes: [] } });

/** Read a stored ledger, dropping anything malformed rather than trusting it. */
export function parse(raw: string | null): Ledger {
  try {
    const v = JSON.parse(raw ?? "{}");
    if (!v || typeof v !== "object") return {};
    const out: Ledger = {};
    for (const [k, t] of Object.entries(v as Record<string, Partial<AreaTrust>>)) {
      if (!t || !Array.isArray(t.outcomes)) continue;
      out[k] = {
        outcomes: t.outcomes.filter((o): o is Outcome => o === "clean" || o === "edited" || o === "rejected").slice(-KEEP),
        on: t.on === true,
        strikes: typeof t.strikes === "number" ? t.strikes : 0,
      };
    }
    return out;
  } catch { return {}; }
}
