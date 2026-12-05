// R-Tier 1. The desk agent's tools. Pure functions over a snapshot of the SHAREABLE board the browser sends (never a sealed card;
// the server drops anything the sensitivity net flags before the model sees it). Tools read; they never write. The agent can only
// PROPOSE changes and drafts through `finish`; a person approves each one in the app, so nothing reaches the board without a yes.
import { z } from "zod";
import { scanSensitivity } from "@/lib/sensitivity";

export const AgentCard = z.object({
  ref: z.string().max(12),
  title: z.string().max(300),
  status: z.enum(["open", "in_progress", "done"]),
  owner: z.string().max(80).nullable(),
  due: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  project: z.string().max(120).nullable(),
  fn: z.string().max(8),
  waitsOn: z.string().max(12).nullable(),
  people: z.number().int().min(0).max(50),
});
export type AgentCard = z.infer<typeof AgentCard>;

/** Second gate: a card whose title or names trip the net is dropped before any model reads it. Fails closed. */
export const cleanBoard = (cards: AgentCard[]) => {
  const kept = cards.filter((c) => scanSensitivity([c.title, c.owner ?? "", c.project ?? ""].join(" \n ")).categories.length === 0);
  const refs = new Set(kept.map((c) => c.ref));
  // A kept card never points at a dropped one: the model would see a ref it cannot read.
  return kept.map((c) => (c.waitsOn && !refs.has(c.waitsOn) ? { ...c, waitsOn: null } : c));
};

const day = 86_400_000;
const daysTo = (iso: string, today: string) => Math.round((Date.parse(iso) - Date.parse(today)) / day);

export const ListArgs = z.object({
  project: z.string().optional(),
  status: z.enum(["open", "in_progress", "done", "active"]).optional(),
  overdue: z.boolean().optional(),
  noOwner: z.boolean().optional(),
  noDate: z.boolean().optional(),
  dueWithinDays: z.number().int().min(0).max(60).optional(),
  blocked: z.boolean().optional(),
  text: z.string().max(80).optional(),
});
export const ProjectArgs = z.object({ project: z.string().optional() });
export const PersonArgs = z.object({ name: z.string().max(80) });
export const FollowArgs = z.object({ withinDays: z.number().int().min(0).max(14).optional() });

/** What a tool hands the model: the card, days left, and the card it waits on spelled out, so the model reads the real blocker
 *  instead of guessing which ref is which. */
const view = (c: AgentCard, today: string, byRef?: Map<string, AgentCard>) => {
  const w = c.waitsOn ? byRef?.get(c.waitsOn) : undefined;
  return { ...c, daysLeft: c.due ? daysTo(c.due, today) : null, ...(w ? { waitsOnTitle: w.title, waitsOnStatus: w.status } : {}) };
};

export function listCards(board: AgentCard[], a: z.infer<typeof ListArgs>, today: string) {
  const byRef = new Map(board.map((c) => [c.ref, c]));
  const t = a.text?.toLowerCase();
  return board.filter((c) =>
    (!a.project || (c.project ?? "Other work").toLowerCase() === a.project.toLowerCase()) &&
    (!a.status || (a.status === "active" ? c.status !== "done" : c.status === a.status)) &&
    (!a.overdue || (c.status !== "done" && !!c.due && daysTo(c.due, today) < 0)) &&
    (!a.noOwner || (c.status !== "done" && !c.owner)) &&
    (!a.noDate || (c.status !== "done" && !c.due)) &&
    (a.dueWithinDays === undefined || (c.status !== "done" && !!c.due && daysTo(c.due, today) >= 0 && daysTo(c.due, today) <= a.dueWithinDays)) &&
    (!a.blocked || (!!c.waitsOn && byRef.get(c.waitsOn)?.status !== "done")) &&
    (!t || c.title.toLowerCase().includes(t)),
  ).slice(0, 25).map((c) => view(c, today, byRef));
}

export function projectStatus(board: AgentCard[], a: z.infer<typeof ProjectArgs>, today: string) {
  const by = new Map<string, AgentCard[]>();
  for (const c of board) { const k = c.project ?? "Other work"; if (!a.project || k.toLowerCase() === a.project.toLowerCase()) by.set(k, [...(by.get(k) ?? []), c]); }
  return [...by.entries()].map(([project, cs]) => ({
    project, total: cs.length, done: cs.filter((c) => c.status === "done").length, inProgress: cs.filter((c) => c.status === "in_progress").length,
    overdue: cs.filter((c) => c.status !== "done" && c.due && daysTo(c.due, today) < 0).length,
    noOwner: cs.filter((c) => c.status !== "done" && !c.owner).length,
  }));
}

/** The work someone is named on, as cards. A list of work, never a rating of the person. */
export function workFor(board: AgentCard[], a: z.infer<typeof PersonArgs>, today: string) {
  const n = a.name.toLowerCase();
  const byRef = new Map(board.map((c) => [c.ref, c]));
  return board.filter((c) => c.status !== "done" && (c.owner ?? "").toLowerCase().includes(n)).map((c) => view(c, today, byRef));
}

/** Commitments to follow up: open work with an owner and a date that is late or due within `withinDays` (3 by default).
 *  Ordered by date, never grouped or counted per person. */
export function followUps(board: AgentCard[], a: z.infer<typeof FollowArgs>, today: string) {
  const within = a.withinDays ?? 3;
  const byRef = new Map(board.map((c) => [c.ref, c]));
  return board.filter((c) => c.status !== "done" && !!c.owner && !!c.due && daysTo(c.due, today) <= within)
    .sort((x, y) => daysTo(x.due!, today) - daysTo(y.due!, today) || x.title.localeCompare(y.title))
    .slice(0, 12).map((c) => view(c, today, byRef));
}

/* ---------- What the agent may propose ---------- */
// A plain union (anyOf in JSON Schema): both vendors accept it in tool arguments, unlike oneOf.
export const Action = z.union([
  z.object({ kind: z.literal("move"), ref: z.string(), to: z.enum(["open", "in_progress", "done"]), why: z.string().max(240) }),
  z.object({ kind: z.literal("link"), ref: z.string(), waitsOn: z.string(), why: z.string().max(240) }),
  z.object({ kind: z.literal("open"), ref: z.string(), why: z.string().max(240) }),
]);
export type Action = z.infer<typeof Action>;
export const Draft = z.object({ to: z.string().max(80), about: z.array(z.string()).max(10), text: z.string().max(900) });
export type Draft = z.infer<typeof Draft>;
export const Finish = z.object({
  summary: z.string().max(900),
  actions: z.array(Action).max(6),
  drafts: z.array(Draft).max(4),
});
export type Finish = z.infer<typeof Finish>;

/** Phrases that judge a person instead of describing work. The agent talks about cards, never about how someone is doing. */
export const JUDGING = /\b(lazy|underperform\w*|incompetent|unreliable|bad at|poor(?:ly)? perform\w*|(?:falling|fallen|is|are|so) behind|dropping the ball|needs? to (?:improve|step up)|step up|worst|best performer|(?:his|her|their) fault|to blame|not pulling)\b/i;
/** A person named next to a comparison or a tally of work reads as a ranking, even with no judging word. */
export const COMPARE = /\b(most|least|more than|fewer than|less than|only one|the only|none of|all of the|ahead of|compared)\b/i;
export const URLISH = /(https?:\/\/|www\.|\S+@\S+\.\S+|\b[a-z0-9-]+\.(?:com|net|org|io|co|ai)\b)/i;

/** Model text is read by people: swap card refs for the card's title, and no dashes (house rule). A ref the board does not know is cut. */
export function tidyText(t: string, byRef: Map<string, AgentCard>): string {
  return t
    .replace(/\(?\b[cC](\d{1,3})\b\)?/g, (m, n) => { const c = byRef.get(`c${n}`); return c ? `"${c.title.replace(/[.\s]+$/, "")}"` : ""; })
    .replace(/\s*[\u2014\u2013]\s*/g, ", ")
    .replace(/\s+,/g, ",").replace(/\s{2,}/g, " ").trim();
}

export type Checked = { finish: Finish; dropped: number };
/** Keeps only proposals that point at real cards on the board, drafts addressed to a real owner, and text that passes the net,
 *  never judges or ranks a person, and carries no link or address. */
export function checkFinish(input: Finish, board: AgentCard[]): Checked {
  const byRef = new Map(board.map((c) => [c.ref, c]));
  const f: Finish = {
    summary: tidyText(input.summary, byRef),
    actions: input.actions.map((a) => ({ ...a, why: tidyText(a.why, byRef) })),
    drafts: input.drafts.map((d) => ({ ...d, text: tidyText(d.text, byRef) })),
  };
  const owners = [...new Set(board.map((c) => c.owner).filter((o): o is string => !!o))];
  const first = (n: string) => n.trim().split(/\s+/)[0].toLowerCase();
  const says = (t: string, o: string) => new RegExp(`\\b${first(o).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(t);
  const namesPerson = (t: string) => owners.some((o) => says(t, o));
  const safe = (t: string) => scanSensitivity(t).categories.length === 0 && !JUDGING.test(t) && !URLISH.test(t) && !(namesPerson(t) && COMPARE.test(t));
  // A name in a reason must belong to the card, the card it waits on, or a card waiting on it: models swap owners between cards.
  const ownersNear = (c: AgentCard) => new Set([c, c.waitsOn ? byRef.get(c.waitsOn) : undefined, ...board.filter((x) => x.waitsOn === c.ref)].map((x) => x?.owner).filter((o): o is string => !!o).map(first));
  const wrongName = (t: string, allowed: Set<string>) => owners.some((o) => !allowed.has(first(o)) && says(t, o));
  const actions = f.actions.filter((a) => {
    const c = byRef.get(a.ref);
    if (!c || !safe(a.why) || wrongName(a.why, ownersNear(c))) return false;
    if (a.kind === "move") return c.status !== a.to;
    // A link is only for a card that waits on nothing yet; relinking a card that already waits on one rewrites the board's facts.
    if (a.kind === "link") return !c.waitsOn && byRef.has(a.waitsOn) && a.waitsOn !== a.ref && byRef.get(a.waitsOn)?.waitsOn !== a.ref;
    return true;
  });
  const owner = (to: string) => owners.find((o) => o.toLowerCase() === to.trim().toLowerCase() || first(o) === first(to));
  const drafts = f.drafts.filter((d) => !!owner(d.to) && safe(d.text)).map((d) => ({ ...d, to: owner(d.to)!, about: d.about.filter((r) => byRef.has(r)) }));
  // The spoken summary keeps only sentences that hold up: no suggestion of a link the rules held back, and no owner named
  // next to a card they do not own.
  const linked = actions.some((a) => a.kind === "link");
  const titled = (t: string) => board.filter((c) => t.toLowerCase().includes(c.title.replace(/[.\s]+$/, "").toLowerCase()));
  const holds = (sentence: string) => {
    if (!linked && /\blink/i.test(sentence)) return false;
    const cards = titled(sentence);
    const allowed = new Set(cards.flatMap((c) => [...ownersNear(c)]));
    return cards.length === 0 || !wrongName(sentence, allowed);
  };
  const kept = f.summary.split(/(?<=[.!?])\s+/).filter(holds).join(" ").trim();
  const summary = kept && safe(kept) ? kept : "";
  const dropped = f.actions.length - actions.length + f.drafts.length - drafts.length;
  return { finish: { summary, actions, drafts }, dropped };
}

/** Models stretch length limits; trim to the schema instead of throwing away a paid run. Unknown shapes still fail Finish. */
export function clampFinish(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const r = raw as Record<string, unknown>;
  const cut = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : v);
  const arr = (v: unknown, n: number) => (Array.isArray(v) ? v.slice(0, n) : []);
  return {
    summary: cut(r.summary ?? "", 900),
    actions: arr(r.actions, 6).map((a) => (a && typeof a === "object" ? { ...(a as object), why: cut((a as Record<string, unknown>).why ?? "", 240) } : a)),
    drafts: arr(r.drafts, 4).map((d) => (d && typeof d === "object" ? { ...(d as object), to: cut((d as Record<string, unknown>).to, 80), text: cut((d as Record<string, unknown>).text, 900), about: arr((d as Record<string, unknown>).about, 10) } : d)),
  };
}

/** Tool specs for the model. Same names and argument shapes for Claude and OpenAI. */
export const TOOLS = [
  { name: "list_cards", description: "List cards on the shareable board, filtered. Use flags to find overdue work, cards with no owner or date, blocked cards (waiting on an open card), work due soon, or a project's cards. Returns at most 25.", schema: ListArgs },
  { name: "project_status", description: "Counts per project: total, done, in progress, overdue, no owner. Omit project for all.", schema: ProjectArgs },
  { name: "work_for", description: "Open cards a person is named owner on. A list of work, never a judgment of the person.", schema: PersonArgs },
  { name: "follow_ups", description: "Commitments worth a kind follow-up: open cards with an owner and a date that is late or due within withinDays (default 3). Ordered by date. Use it before drafting check-ins; each draft is about one card's work.", schema: FollowArgs },
  { name: "finish", description: "End the run. Give a short spoken summary (2 to 4 sentences), up to 6 proposed actions on cards (move status, link a card that waits on nothing yet to the card it should wait on, or open a card for the person to look at) and up to 4 draft messages the person can copy and send. Every action and draft is only a proposal for a person to approve.", schema: Finish },
] as const;

export function runTool(name: string, args: unknown, board: AgentCard[], today: string): unknown {
  if (name === "list_cards") { const a = ListArgs.safeParse(args ?? {}); return a.success ? listCards(board, a.data, today) : { error: "bad arguments" }; }
  if (name === "project_status") { const a = ProjectArgs.safeParse(args ?? {}); return a.success ? projectStatus(board, a.data, today) : { error: "bad arguments" }; }
  if (name === "work_for") { const a = PersonArgs.safeParse(args ?? {}); return a.success ? workFor(board, a.data, today) : { error: "bad arguments" }; }
  if (name === "follow_ups") { const a = FollowArgs.safeParse(args ?? {}); return a.success ? followUps(board, a.data, today) : { error: "bad arguments" }; }
  return { error: `unknown tool ${name}` };
}
