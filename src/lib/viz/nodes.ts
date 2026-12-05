// Shared model for the due radar and the pressure map: one node per open card or waiting proposal, the filters the
// enlarged view offers, and the blast radius of a card (what waits on it, what it waits on, who it reaches).
// Pure and unit tested. Sealed work never becomes a node, so it never reaches a tooltip, a line or a count.
// Reach is a count of people named on the work, never a judgment of anyone.
import type { Item, StoredProposal } from "@/lib/data/types";
import { daysUntil } from "@/ui/format";

export type NodeStatus = "open" | "in_progress" | "proposal";
export type VizNode = {
  id: string;
  title: string;
  kind: "card" | "proposal";
  fn: string;
  owner: string | null;
  dueDate: string | null;
  status: NodeStatus;
  /** Owner and date both set. */
  complete: boolean;
  /** Id of the visible card this one waits on, or null. */
  waitsOn: string | null;
  /** Distinct names on the work (RASCI, else the owner). */
  people: string[];
};

const names = (r: Item["roles"] | null | undefined, owner: string | null): string[] => {
  if (!r) return owner ? [owner] : [];
  const out = roleNames(r);
  return out.length ? out : owner ? [owner] : [];
};
const roleNames = (r: NonNullable<Item["roles"]>): string[] => {
  const all = [r.responsible, r.approve, ...r.consult, ...r.support, ...r.inform].filter((n): n is string => !!n && !!n.trim());
  const seen = new Map<string, string>();
  for (const n of all) if (!seen.has(n.trim().toLowerCase())) seen.set(n.trim().toLowerCase(), n.trim());
  return [...seen.values()];
};

/** Open, unsealed cards and standard proposals as nodes. A link to a card that is not itself a node is dropped. */
export function buildNodes(items: Item[], proposals: StoredProposal[]): VizNode[] {
  const cards: VizNode[] = items.filter((i) => i.sealed === false && i.status !== "done").map((i) => ({
    id: i.id, title: i.title, kind: "card", fn: i.hrFunction, owner: i.ownerName, dueDate: i.dueDate,
    status: i.status === "in_progress" ? "in_progress" : "open", complete: !!i.ownerName && !!i.dueDate,
    waitsOn: i.waitsOn ?? null, people: names(i.roles, i.ownerName),
  }));
  const ids = new Set(cards.map((c) => c.id));
  for (const c of cards) if (c.waitsOn && !ids.has(c.waitsOn)) c.waitsOn = null;
  const props: VizNode[] = proposals.filter((p) => p.status === "open" && p.data.sensitivity.level === "standard").map((p) => {
    const r = p.data.rasci;
    return {
      id: p.id, title: p.data.title, kind: "proposal", fn: p.data.hr_function, owner: p.data.owner.name, dueDate: p.data.due.date,
      status: "proposal", complete: !!p.data.owner.name && !!p.data.due.date, waitsOn: null,
      people: names({ responsible: r.responsible, approve: r.approve, consult: r.consult, support: r.support, inform: r.inform }, p.data.owner.name),
    };
  });
  return [...cards, ...props];
}

export type Blast = {
  /** Cards that wait on this one, directly or down a chain. */
  blocks: string[];
  /** Cards this one waits on, directly or up a chain. */
  waitsOn: string[];
  /** Everyone named on this card or on anything it blocks: who feels a slip. */
  reach: string[];
  /** Pairs [from, to] meaning "from waits on to", for drawing lines. */
  links: [string, string][];
};

export const NO_BLAST: Blast = { blocks: [], waitsOn: [], reach: [], links: [] };

/** The knock-on impact of one card. Loops (which the backend refuses) cannot hang it. */
export function blastOf(nodes: VizNode[], id: string | null): Blast {
  const me = id ? nodes.find((n) => n.id === id) : undefined;
  if (!me) return NO_BLAST;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const waiters = new Map<string, string[]>();
  for (const n of nodes) if (n.waitsOn) waiters.set(n.waitsOn, [...(waiters.get(n.waitsOn) ?? []), n.id]);
  const blocks: string[] = [];
  const links: [string, string][] = [];
  const seen = new Set([me.id]);
  const queue = [me.id];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const w of waiters.get(cur) ?? []) {
      links.push([w, cur]);
      if (seen.has(w)) continue;
      seen.add(w); blocks.push(w); queue.push(w);
    }
  }
  const up: string[] = [];
  let cur = me.waitsOn;
  let prev = me.id;
  const upSeen = new Set([me.id]);
  while (cur && byId.has(cur) && !upSeen.has(cur)) {
    links.push([prev, cur]);
    up.push(cur); upSeen.add(cur); prev = cur; cur = byId.get(cur)!.waitsOn;
  }
  const reach = new Map<string, string>();
  for (const n of [me, ...blocks.map((b) => byId.get(b)!)]) for (const p of n.people) if (!reach.has(p.toLowerCase())) reach.set(p.toLowerCase(), p);
  return { blocks, waitsOn: up, reach: [...reach.values()].sort((a, b) => a.localeCompare(b)), links };
}

/** How many open cards wait on each card (directly or down a chain). */
export function blockCounts(nodes: VizNode[]): Map<string, number> {
  return new Map(nodes.map((n) => [n.id, blastOf(nodes, n.id).blocks.length]));
}

export type StatusFilter = "all" | "board" | "proposal" | "gaps" | "late";
export type VizFilter = { areas: string[]; owner: string | null; status: StatusFilter; q: string };
export const NO_FILTER: VizFilter = { areas: [], owner: null, status: "all", q: "" };
export const isFiltered = (f: VizFilter) => f.areas.length > 0 || f.owner !== null || f.status !== "all" || f.q.trim() !== "";

export const isLate = (n: Pick<VizNode, "dueDate">, now: Date) => !!n.dueDate && daysUntil(n.dueDate, now) < 0;

/** Does a node pass the filter? Search looks at the title, owner and every name on it. */
export function matches(n: VizNode, f: VizFilter, now: Date): boolean {
  if (f.areas.length && !f.areas.includes(n.fn)) return false;
  if (f.owner !== null && (n.owner ?? "") !== f.owner) return false;
  if (f.status === "board" && n.kind !== "card") return false;
  if (f.status === "proposal" && n.kind !== "proposal") return false;
  if (f.status === "gaps" && n.complete) return false;
  if (f.status === "late" && !isLate(n, now)) return false;
  const q = f.q.trim().toLowerCase();
  if (q && ![n.title, n.owner ?? "", ...n.people].some((s) => s.toLowerCase().includes(q))) return false;
  return true;
}

/** Owners present, for the owner filter. Blank owners are offered as "" (no owner). */
export function ownersOf(nodes: VizNode[]): string[] {
  return [...new Set(nodes.map((n) => n.owner ?? ""))].sort((a, b) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b)));
}

/** Areas present, in a stable order, for the legend and the area filter. */
export function areasOf(nodes: VizNode[]): string[] {
  return [...new Set(nodes.map((n) => n.fn))].sort();
}
