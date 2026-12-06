// Guide mode, the pure part: the task library, picking a task from a question, and picking the next task from the
// desk's own counts. No React, no DOM: the overlay in src/components/desk/Guide.tsx runs these plans.
//
// The rule that keeps the human in charge: a step may only DO a safe screen move by itself (go to a page, show every
// panel, open or close a card, fill a sample, switch a view, ask the desk a question). Anything that changes the desk
// (approve, seal, read notes with AI) is a "yours" step: the hand points and waits for the person, unless the AI help
// level lets the desk do it by itself (Auto, low or medium risk on the heat map): then Sprig presses it after a short
// countdown with Stop, and the step says so in `sayAuto`. Sealing, sealed and one-person cards always wait.
import { guide } from "@/ui/copy/guide";

export type GuidePath = "/" | "/intake" | "/work" | "/people";
/** The only things the guide may do by itself. Each one is a screen move that changes no data. */
export type SafeAction = "full" | "openCard" | "closeCard" | "sample" | "mapView" | "askSample";
/** What a "yours" step waits to see change on the desk before it moves on, so the next step can show the result. */
export type GuideAfter = "proposals" | "items" | "sealed" | "moved";
/** The target that means "the thing that just changed": a new proposal, a new card or a card just sealed. */
export const CHANGED = "@changed";
export type GuideStep = {
  key: string;
  path: GuidePath;
  /** CSS selector of the thing to point at, or CHANGED for the result of the last "yours" step. Missing targets still show the caption. */
  target: string;
  /** Where to point when the target is CHANGED and nothing changed (or it is off screen). */
  fallback?: string;
  say: string;
  /** The words at Auto, where Sprig presses a "yours" step itself or Auto changes what happens next. Unset: `say`. */
  sayAuto?: string;
  /** "show": point and explain. "do": tap and run a safe action. "yours": point and wait for the person to click. */
  kind: "show" | "do" | "yours";
  act?: SafeAction;
  /** "yours" steps only: offer "Press it for me" in the caption. The person's tap there is their yes. */
  offer?: boolean;
  /** "yours" steps only: wait for this change on the desk before moving on. */
  after?: GuideAfter;
  /** Ring label for a step that shows a change, such as "Just added". */
  mark?: "added" | "found" | "sealed" | "answer" | "moved";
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
    { key: "sample", path: "/intake", target: mark("sample"), say: s.meeting.steps.sample, kind: "do", act: "sample" },
    { key: "read", path: "/intake", target: mark("read"), say: s.meeting.steps.read, sayAuto: s.meeting.steps.readAuto, kind: "yours", offer: true, after: "proposals" },
    { key: "yes", path: "/intake", target: CHANGED, fallback: panel("needs-yes"), say: s.meeting.steps.yes, sayAuto: s.meeting.steps.yesAuto, kind: "show", mark: "found" },
  ] },
  approve: { key: "approve", steps: [
    { key: "go", path: "/intake", target: navTo("/intake"), say: s.approve.steps.go, kind: "show" },
    { key: "list", path: "/intake", target: panel("needs-yes"), say: s.approve.steps.list, kind: "show" },
    { key: "card", path: "/intake", target: mark("proposal"), say: s.approve.steps.card, kind: "show" },
    { key: "approve", path: "/intake", target: mark("approve"), say: s.approve.steps.approve, sayAuto: s.approve.steps.approveAuto, kind: "yours", offer: true, after: "items" },
    { key: "board", path: "/work", target: CHANGED, fallback: mark("card"), say: s.approve.steps.board, kind: "show", mark: "added" },
  ] },
  seal: { key: "seal", steps: [
    { key: "go", path: "/work", target: navTo("/work"), say: s.seal.steps.go, kind: "show" },
    { key: "card", path: "/work", target: mark("card"), say: s.seal.steps.card, kind: "show" },
    { key: "seal", path: "/work", target: mark("seal"), say: s.seal.steps.seal, kind: "yours", offer: true, after: "sealed" },
    { key: "sealed", path: "/work", target: CHANGED, fallback: mark("card"), say: s.seal.steps.sealed, kind: "show", mark: "sealed" },
    { key: "people", path: "/people", target: panel("sealed"), say: s.seal.steps.people, kind: "show" },
    { key: "viewer", path: "/people", target: '[data-tour="viewer"]', say: s.seal.steps.viewer, kind: "show" },
  ] },
  owes: { key: "owes", steps: [
    { key: "go", path: "/people", target: navTo("/people"), say: s.owes.steps.go, kind: "show" },
    { key: "load", path: "/people", target: panel("load"), say: s.owes.steps.load, kind: "show" },
    { key: "web", path: "/people", target: panel("web"), say: s.owes.steps.web, kind: "show" },
    { key: "work", path: "/work", target: navTo("/work"), say: s.owes.steps.work, kind: "show" },
    { key: "views", path: "/work", target: mark("view-map"), say: s.owes.steps.views, kind: "do", act: "mapView" },
    { key: "map", path: "/work", target: mark("map"), fallback: '[data-tour="views"]', say: s.owes.steps.map, kind: "show" },
  ] },
  card: { key: "card", steps: [
    { key: "go", path: "/work", target: navTo("/work"), say: s.card.steps.go, kind: "show" },
    { key: "board", path: "/work", target: mark("card"), say: s.card.steps.board, kind: "show" },
    { key: "open", path: "/work", target: mark("card-open"), say: s.card.steps.open, kind: "do", act: "openCard" },
    { key: "drawer", path: "/work", target: '[aria-labelledby="drawer-title"]', say: s.card.steps.drawer, kind: "show" },
  ] },
  ask: { key: "ask", steps: [
    { key: "go", path: "/", target: navTo("/"), say: s.ask.steps.go, kind: "show" },
    { key: "box", path: "/", target: "#ask-in", say: s.ask.steps.box, kind: "do", act: "askSample" },
    { key: "answer", path: "/", target: `[data-guide="answer"][data-q="${guide.askSample}"]`, fallback: "#ask-in", say: s.ask.steps.answer, kind: "show", mark: "answer" },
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

/* ---------- Seeing what a "yours" step changed, so the next step can point at it ---------- */
export type DeskSnap = { proposals: Set<string>; items: Set<string>; sealed: Set<string>; status: Map<string, string> };
export type Changed = { kind: "proposal" | "item"; id: string };
type HasId = { id: string };

/** Ids only: what the desk holds right before the person acts. */
export const snapDesk = (proposals: HasId[], items: (HasId & { sealed: boolean; status?: string })[]): DeskSnap => ({
  proposals: new Set(proposals.map((p) => p.id)),
  items: new Set(items.map((i) => i.id)),
  sealed: new Set(items.filter((i) => i.sealed).map((i) => i.id)),
  status: new Map(items.map((i) => [i.id, i.status ?? ""])),
});

/** What the person pressed: the proposal they approved or the card they sealed, so a teammate's change never counts. */
export type ChangeHint = { proposal?: string | null; item?: string | null };
type ItemLike2 = HasId & { sealed: boolean; proposalId?: string | null; status?: string };

/** The first thing that changed the way the step waits for, or null while nothing has. */
export function findChange(after: GuideAfter, snap: DeskSnap, proposals: HasId[], items: ItemLike2[], hint: ChangeHint = {}): Changed | null {
  if (after === "proposals") { const p = proposals.find((x) => !snap.proposals.has(x.id)); return p ? { kind: "proposal", id: p.id } : null; }
  if (after === "items") {
    const i = items.find((x) => !snap.items.has(x.id) && (!hint.proposal || x.proposalId === hint.proposal));
    return i ? { kind: "item", id: i.id } : null;
  }
  if (after === "moved") {
    // Only the card the person pressed counts, so a teammate moving another card never ends the wait.
    const i = items.find((x) => x.id === hint.item && snap.status.has(x.id) && snap.status.get(x.id) !== (x.status ?? ""));
    return i ? { kind: "item", id: i.id } : null;
  }
  const i = items.find((x) => x.sealed && !snap.sealed.has(x.id) && (!hint.item || x.id === hint.item));
  return i ? { kind: "item", id: i.id } : null;
}

/** The selector for a changed thing (ids are generated, so they are quoted as attribute values). */
export const changedSelector = (c: Changed) => `[data-${c.kind}="${c.id.replace(/["\\]/g, "")}"]`;
