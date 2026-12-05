// Guide mode, the pure part: the task library, picking a task from a question, and picking the next task from the
// desk's own counts. No React, no DOM: the overlay in src/components/desk/Guide.tsx runs these plans.
//
// The rule that keeps the human in charge: a step may only DO a safe, reversible screen move (go to a page, show every
// panel, open or close a card). Anything that changes the desk (approve, reject, seal, send) is a "yours" step: the hand
// points and waits for the person's own click.
import { guide } from "@/ui/copy/guide";

export type GuidePath = "/" | "/intake" | "/work" | "/people";
/** The only things the guide may do by itself. Each one is a screen move that changes no data. */
export type SafeAction = "full" | "openCard" | "closeCard";
export type GuideStep = {
  key: string;
  path: GuidePath;
  /** CSS selector of the thing to point at. Missing targets still show the caption. */
  target: string;
  say: string;
  /** "show": point and explain. "do": tap and run a safe action. "yours": point and wait for the person to click. */
  kind: "show" | "do" | "yours";
  act?: SafeAction;
};
export type TaskKey = keyof typeof guide.task;
export type GuideTask = { key: TaskKey; steps: GuideStep[] };

const panel = (id: string) => `[aria-labelledby="${id}-title"]`;
const mark = (id: string) => `[data-guide="${id}"]`;
const navTo = (href: string) => `[data-tour="nav"] a[href="${href}"]`;

const s = guide.task;
export const GUIDE_TASKS: Record<TaskKey, GuideTask> = {
  meeting: { key: "meeting", steps: [
    { key: "go", path: "/intake", target: navTo("/intake"), say: s.meeting.steps.go, kind: "show" },
    { key: "sources", path: "/intake", target: mark("sources"), say: s.meeting.steps.sources, kind: "show" },
    { key: "notes", path: "/intake", target: mark("notes"), say: s.meeting.steps.notes, kind: "show" },
    { key: "sample", path: "/intake", target: mark("sample"), say: s.meeting.steps.sample, kind: "show" },
    { key: "read", path: "/intake", target: mark("read"), say: s.meeting.steps.read, kind: "yours" },
    { key: "yes", path: "/intake", target: panel("needs-yes"), say: s.meeting.steps.yes, kind: "show" },
  ] },
  approve: { key: "approve", steps: [
    { key: "go", path: "/intake", target: navTo("/intake"), say: s.approve.steps.go, kind: "show" },
    { key: "list", path: "/intake", target: panel("needs-yes"), say: s.approve.steps.list, kind: "show" },
    { key: "card", path: "/intake", target: mark("proposal"), say: s.approve.steps.card, kind: "show" },
    { key: "approve", path: "/intake", target: mark("approve"), say: s.approve.steps.approve, kind: "yours" },
    { key: "board", path: "/intake", target: navTo("/work"), say: s.approve.steps.board, kind: "show" },
  ] },
  seal: { key: "seal", steps: [
    { key: "go", path: "/work", target: navTo("/work"), say: s.seal.steps.go, kind: "show" },
    { key: "card", path: "/work", target: mark("card"), say: s.seal.steps.card, kind: "show" },
    { key: "seal", path: "/work", target: mark("seal"), say: s.seal.steps.seal, kind: "yours" },
    { key: "people", path: "/people", target: panel("sealed"), say: s.seal.steps.people, kind: "show" },
    { key: "viewer", path: "/people", target: '[data-tour="viewer"]', say: s.seal.steps.viewer, kind: "show" },
  ] },
  owes: { key: "owes", steps: [
    { key: "go", path: "/people", target: navTo("/people"), say: s.owes.steps.go, kind: "show" },
    { key: "load", path: "/people", target: panel("load"), say: s.owes.steps.load, kind: "show" },
    { key: "web", path: "/people", target: panel("web"), say: s.owes.steps.web, kind: "show" },
    { key: "work", path: "/work", target: navTo("/work"), say: s.owes.steps.work, kind: "show" },
    { key: "views", path: "/work", target: '[data-tour="views"]', say: s.owes.steps.views, kind: "show" },
  ] },
  card: { key: "card", steps: [
    { key: "go", path: "/work", target: navTo("/work"), say: s.card.steps.go, kind: "show" },
    { key: "board", path: "/work", target: mark("card"), say: s.card.steps.board, kind: "show" },
    { key: "open", path: "/work", target: mark("card-open"), say: s.card.steps.open, kind: "do", act: "openCard" },
    { key: "drawer", path: "/work", target: '[aria-labelledby="drawer-title"]', say: s.card.steps.drawer, kind: "show" },
  ] },
  ask: { key: "ask", steps: [
    { key: "go", path: "/", target: navTo("/"), say: s.ask.steps.go, kind: "show" },
    { key: "box", path: "/", target: "#ask-in", say: s.ask.steps.box, kind: "show" },
    { key: "mic", path: "/", target: mark("mic"), say: s.ask.steps.mic, kind: "show" },
    { key: "brief", path: "/", target: panel("brief"), say: s.ask.steps.brief, kind: "show" },
  ] },
};
export const TASK_ORDER: TaskKey[] = ["meeting", "approve", "seal", "owes", "card", "ask"];

/** Words that point at each task. Scored by how many appear; ties go to the earlier task in TASK_ORDER. */
const WORDS: Record<TaskKey, string[]> = {
  meeting: ["meeting", "notes", "transcript", "granola", "tactiq", "paste", "import", "read", "turn", "upload", "start", "begin", "call"],
  approve: ["approve", "yes", "proposal", "proposals", "accept", "suggestion", "suggested", "confirm", "review"],
  seal: ["seal", "sealed", "private", "privacy", "hide", "secret", "sensitive", "confidential", "lock"],
  owes: ["who", "owes", "owe", "owner", "people", "person", "load", "stuck", "blocked", "pressure", "busy", "waiting"],
  card: ["card", "open", "inside", "history", "detail", "details", "undo", "changed", "source", "where"],
  ask: ["ask", "question", "voice", "talk", "brief", "due", "week", "summary", "search", "find"],
};

const tokens = (q: string) => q.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);

/** Picks the task a question is about, or null when no task word appears. */
export function planTask(question: string): TaskKey | null {
  const words = tokens(question);
  if (!words.length) return null;
  let best: TaskKey | null = null, top = 0;
  for (const k of TASK_ORDER) {
    const hits = words.filter((w) => WORDS[k].includes(w)).length;
    if (hits > top) { top = hits; best = k; }
  }
  return best;
}

/** True when a question asks what to do next (handled by nextTask, not planTask). */
export const asksNext = (q: string) => /\b(what|which)\b.*\b(next|now|first|should)\b|^next\b|\bwhere do i start\b/i.test(q.trim());

export type DeskCounts = { proposals: number; items: number; late: number; noOwner: number };
type ItemLike = { status: string; dueDate: string | null; ownerName: string | null };

/** Counts only: the guide's reasons never carry a card's words, so nothing sealed can be spoken. */
export function countDesk(proposals: number, items: ItemLike[], today: string): DeskCounts {
  const live = items.filter((i) => i.status !== "done");
  return {
    proposals,
    items: items.length,
    late: live.filter((i) => i.dueDate !== null && i.dueDate < today).length,
    noOwner: live.filter((i) => !i.ownerName).length,
  };
}

/** The most useful next task, and why, from the desk as it is right now. */
export function nextTask(c: DeskCounts): { task: TaskKey; why: string } {
  if (c.proposals > 0) return { task: "approve", why: guide.why.proposals(c.proposals) };
  if (c.items === 0) return { task: "meeting", why: guide.why.empty };
  if (c.late > 0) return { task: "owes", why: guide.why.late(c.late) };
  if (c.noOwner > 0) return { task: "owes", why: guide.why.noOwner(c.noOwner) };
  return { task: "ask", why: guide.why.calm };
}

/** Local date as YYYY-MM-DD (never toISOString, which is UTC). */
export const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
