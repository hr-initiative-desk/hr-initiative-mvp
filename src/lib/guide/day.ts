// Sprig daily, the pure part: today's most important things for the signed-in person, and the walk that takes them
// there. No React, no DOM. The overlay in src/components/desk/Guide.tsx runs the steps this builds.
//
// Same rule as every guide task: Sprig only makes safe screen moves by itself. Moving a card or approving a proposal
// changes the desk, so those are "yours" steps: Sprig points and waits, and "Press it for me" is the person's yes.
// Captions are fixed copy and never carry a card's words, so a sealed card is never spoken. Cards are found by id.
import { guide } from "@/ui/copy/guide";
import type { GuideStep } from "./tasks";
import { CHANGED } from "./tasks";

export type DayKind = "yes" | "late" | "soon" | "nodate" | "followups";
export type DayPick = { kind: DayKind; id: string | null; n: number };
type CardLike = { id: string; status: string; dueDate: string | null; ownerName: string | null; sealed: boolean };

/** How many things Sprig brings up in one day: enough to matter, few enough to finish. */
export const DAY_MAX = 4;
const SOON_DAYS = 3;

const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T12:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/**
 * Today's list, most important first: proposals waiting for a yes (nothing reaches the board without one), then the
 * person's own cards that are late, then due within three days, then their cards with no date, then drafted follow-ups.
 * `mine` says which cards are the person's (src/lib/people/mine.ts); it is never a guess from a first name.
 */
export function planDay(o: { proposals: number; items: CardLike[]; mine: (owner: string | null) => boolean; today: string; followups?: number }): DayPick[] {
  const out: DayPick[] = [];
  if (o.proposals > 0) out.push({ kind: "yes", id: null, n: o.proposals });
  const open = o.items.filter((i) => i.status !== "done" && o.mine(i.ownerName))
    .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || a.id.localeCompare(b.id));
  const soonEdge = addDays(o.today, SOON_DAYS);
  for (const i of open.filter((x) => x.dueDate !== null && x.dueDate < o.today)) out.push({ kind: "late", id: i.id, n: 1 });
  for (const i of open.filter((x) => x.dueDate !== null && x.dueDate >= o.today && x.dueDate <= soonEdge)) out.push({ kind: "soon", id: i.id, n: 1 });
  for (const i of open.filter((x) => x.dueDate === null)) out.push({ kind: "nodate", id: i.id, n: 1 });
  if ((o.followups ?? 0) > 0) out.push({ kind: "followups", id: null, n: o.followups! });
  return out.slice(0, DAY_MAX);
}

const esc = (id: string) => id.replace(/["\\]/g, "");
const card = (id: string) => `[data-item="${esc(id)}"]`;
const d = guide.day;

/** The walk through today's list. Every step names its page; cards are found by id on the Work board. */
export function daySteps(picks: DayPick[]): GuideStep[] {
  const steps: GuideStep[] = [{ key: "hello", path: "/", target: '[aria-labelledby="yours-title"]', fallback: '[aria-labelledby="ask-title"]', say: picks.length ? d.hello(picks.length) : d.clear, kind: "show" }];
  picks.forEach((p, n) => {
    const k = `${n}`;
    if (p.kind === "yes") {
      steps.push({ key: `${k}-yes`, path: "/intake", target: '[data-guide="proposal"]', fallback: '[aria-labelledby="needs-yes-title"]', say: d.yes.look(p.n), kind: "show" });
      steps.push({ key: `${k}-approve`, path: "/intake", target: '[data-guide="approve"]', say: d.yes.press, kind: "yours", offer: true, after: "items" });
      steps.push({ key: `${k}-added`, path: "/work", target: CHANGED, fallback: '[data-guide="card"]', say: d.yes.added, kind: "show", mark: "added" });
    } else if (p.kind === "followups") {
      steps.push({ key: `${k}-followups`, path: "/", target: '[aria-labelledby="followups-title"]', say: d.followups(p.n), kind: "show" });
    } else if (p.id) {
      steps.push({ key: `${k}-${p.kind}`, path: "/work", target: card(p.id), say: d[p.kind], kind: "show" });
      if (p.kind === "nodate") {
        // Opening a card is a safe screen move; closing it again keeps the rest of the walk usable.
        steps.push({ key: `${k}-open`, path: "/work", target: `${card(p.id)} [data-guide="card-open"]`, say: d.openIt, kind: "do", act: "openCard" });
        steps.push({ key: `${k}-inside`, path: "/work", target: '[aria-labelledby="drawer-title"]', say: d.inside, kind: "show" });
        steps.push({ key: `${k}-close`, path: "/work", target: card(p.id), say: d.closeIt, kind: "do", act: "closeCard" });
      } else {
        steps.push({ key: `${k}-move`, path: "/work", target: `${card(p.id)} [data-guide="move-on"]`, say: d.move, kind: "yours", offer: true, after: "moved" });
        steps.push({ key: `${k}-moved`, path: "/work", target: CHANGED, fallback: card(p.id), say: d.moved, kind: "show", mark: "moved" });
      }
    }
  });
  if (picks.length) steps.push({ key: "bye", path: "/", target: '[data-guide="agentic"]', fallback: '[data-guide-switch]', say: d.bye, kind: "show" });
  return steps;
}
