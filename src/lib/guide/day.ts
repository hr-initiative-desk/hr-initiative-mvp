// Sprig daily, the pure part: today's most important things for the signed-in person, and the walk that takes them
// there. No React, no DOM. The overlay in src/components/desk/Guide.tsx runs the steps this builds.
//
// Same rule as every guide task: Sprig only makes safe screen moves by itself. Moving a card or approving a proposal
// changes the desk, so those are "yours" steps: Sprig points and waits, and "Press it for me" is the person's yes.
// Captions are fixed copy and never carry a card's words, so a sealed card is never spoken. Cards are found by id.
import { guide } from "@/ui/copy/guide";
import type { GuideStep } from "./tasks";
import { CHANGED } from "./tasks";

export type DayKind = "yes" | "late" | "soon" | "nodate";
export type DayPick = { kind: DayKind; id: string | null; n: number; sealed?: boolean };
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
 * Today's list, most important first: proposals waiting for a yes (the ones the heat map holds for a person), then the
 * person's own cards that are late, then due within three days, then their cards with no date.
 * `mine` says which cards are the person's (src/lib/people/mine.ts); it is never a guess from a first name.
 */
export function planDay(o: { proposals: number; items: CardLike[]; mine: (owner: string | null) => boolean; today: string }): DayPick[] {
  const out: DayPick[] = [];
  if (o.proposals > 0) out.push({ kind: "yes", id: null, n: o.proposals });
  const open = o.items.filter((i) => i.status !== "done" && o.mine(i.ownerName))
    .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || a.id.localeCompare(b.id));
  const soonEdge = addDays(o.today, SOON_DAYS);
  for (const i of open.filter((x) => x.dueDate !== null && x.dueDate < o.today)) out.push({ kind: "late", id: i.id, n: 1, sealed: i.sealed });
  for (const i of open.filter((x) => x.dueDate !== null && x.dueDate >= o.today && x.dueDate <= soonEdge)) out.push({ kind: "soon", id: i.id, n: 1, sealed: i.sealed });
  for (const i of open.filter((x) => x.dueDate === null)) out.push({ kind: "nodate", id: i.id, n: 1, sealed: i.sealed });
  return out.slice(0, DAY_MAX);
}

const esc = (id: string) => id.replace(/["\\]/g, "");
const card = (id: string) => `[data-item="${esc(id)}"]`;
const d = guide.day;

/** One line from a rotating list: the day picks where to start, the count of that kind in this walk picks the next. */
export const rotate = <T,>(list: readonly T[], seed: number, i: number): T => list[(((seed + i) % list.length) + list.length) % list.length];
/** A number that changes once a day, so tomorrow's walk opens with other words. */
export const daySeed = (day: string) => [...day].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) % 9973, 7);

/**
 * The walk through today's list (or one row of it, when `one`). Every step names its page; cards are found by id.
 * `seed` rotates the words (see `rotate`): two lines of one kind in a row never match.
 */
export function daySteps(picks: DayPick[], one = false, seed = 0): GuideStep[] {
  const v = d.vary;
  const used: Record<string, number> = {};
  const say = <T,>(kind: string, list: readonly T[]): T => { const i = used[kind] ?? 0; used[kind] = i + 1; return rotate(list, seed, i); };
  const hello = !picks.length ? say("clear", v.clear) : one ? say("helloOne", v.helloOne) : say("hello", v.hello)(picks.length);
  const steps: GuideStep[] = [{ key: "hello", path: "/", target: '[aria-labelledby="yours-title"]', fallback: '[aria-labelledby="ask-title"]', say: hello, sayAuto: picks.length ? `${hello} ${say("helloAuto", v.helloAuto)}` : undefined, kind: "show" }];
  picks.forEach((p, n) => {
    const k = `${n}`;
    if (p.kind === "yes") {
      steps.push({ key: `${k}-yes`, path: "/intake", target: '[data-guide="proposal"]', fallback: '[aria-labelledby="needs-yes-title"]', say: say("look", v.look)(p.n), kind: "show" });
      steps.push({ key: `${k}-approve`, path: "/intake", target: '[data-guide="approve"]', say: say("press", v.press), sayAuto: say("pressAuto", v.pressAuto), kind: "yours", offer: true, after: "items" });
      steps.push({ key: `${k}-added`, path: "/work", target: CHANGED, fallback: '[data-guide="card"]', say: say("added", v.added), kind: "show", mark: "added" });
    } else if (p.id) {
      steps.push({ key: `${k}-${p.kind}`, path: "/work", target: card(p.id), say: say(p.kind, v[p.kind]), kind: "show" });
      // A sealed card has no open link on the board (its words stay out of the guide), so Sprig only points at it.
      if (p.kind === "nodate" && p.sealed) steps.push({ key: `${k}-sealed`, path: "/work", target: card(p.id), say: d.sealedNoDate, kind: "show" });
      else if (p.kind === "nodate") {
        // Opening a card is a safe screen move; closing it again keeps the rest of the walk usable.
        steps.push({ key: `${k}-open`, path: "/work", target: `${card(p.id)} [data-guide="card-open"]`, say: say("openIt", v.openIt), kind: "do", act: "openCard" });
        steps.push({ key: `${k}-inside`, path: "/work", target: '[aria-labelledby="drawer-title"]', say: say("inside", v.inside), kind: "show" });
        steps.push({ key: `${k}-close`, path: "/work", target: card(p.id), say: say("closeIt", v.closeIt), kind: "do", act: "closeCard" });
      } else {
        steps.push({ key: `${k}-move`, path: "/work", target: `${card(p.id)} [data-guide="move-on"]`, say: say("move", v.move), sayAuto: say("moveAuto", v.moveAuto), kind: "yours", offer: true, after: "moved" });
        steps.push({ key: `${k}-moved`, path: "/work", target: CHANGED, fallback: card(p.id), say: say("moved", v.moved), kind: "show", mark: "moved" });
      }
    }
  });
  if (picks.length) steps.push({ key: "bye", path: "/", target: '[data-guide="agentic"]', fallback: '[data-guide-switch]', say: say("bye", v.bye), kind: "show" });
  return steps;
}
