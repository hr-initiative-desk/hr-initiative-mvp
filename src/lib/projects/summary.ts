// Projects on the desk: counts per project for the rail, Today and the page filters.
// Pure, so it is unit tested. Counts describe work, never people: nothing here scores or ranks anyone.
import type { Item, Meeting, StoredProposal } from "@/lib/data/types";
import { matchesFilter } from "@/lib/brief/filter";

/** Items made before projects existed (no project field) land here. */
export const NO_PROJECT = "\u0000none";

/** Project colors reuse the workstream marks, the same way the Version 3 mockup does. */
const PALETTE = ["--w-tr-mark", "--w-pd-mark", "--w-ex-mark", "--w-er-mark", "--w-ta-mark", "--w-py-mark"] as const;

/** A project's color comes from its name, so it is the same for every viewer and never shifts when another project appears. */
export function colorOf(name: string): string {
  let h = 7;
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return PALETTE[h % PALETTE.length];
}

/**
 * Every number here counts shareable cards on the board, with the same rule Work's filter bar uses (lib/brief/filter),
 * so a number tapped on Today opens Work showing exactly that many cards. Sealed cards are never in these numbers:
 * `sealed` says how many there are, for a viewer who can already read them. `waiting` counts proposals, which are not cards yet.
 */
export type ProjectSummary = {
  key: string;
  name: string | null;
  color: string;
  /** Shareable cards on the board: total = open + inProgress + done. */
  total: number;
  open: number;
  inProgress: number;
  done: number;
  /** Proposals from this project's meetings still waiting for a yes in Intake. Not cards, so not in total. */
  waiting: number;
  /** Not done and no owner. Overlaps overdue: one card can be both. */
  noOwner: number;
  /** Not done and past its date. */
  overdue: number;
  /** Sealed cards this viewer can read, kept out of every other number. */
  sealed: number;
};

export const projectOf = (i: Pick<Item, "project">): string => i.project ?? NO_PROJECT;

/** A proposal's project is its meeting's (proposals and meetings are creator only, so this only runs on your own). */
export function proposalProject(p: StoredProposal, meetings: Meeting[]): string {
  return meetings.find((m) => m.id === p.meetingId)?.project ?? NO_PROJECT;
}

const dayDiff = (iso: string, now: Date) => {
  const [y, m, d] = iso.split("-").map(Number);
  const due = Date.UTC(y, m - 1, d);
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((due - today) / 86_400_000);
};
export const isOverdue = (i: Pick<Item, "dueDate" | "status">, now: Date) => i.status !== "done" && !!i.dueDate && dayDiff(i.dueDate, now) < 0;

/**
 * One summary per project, in the order the projects first appear on the board (oldest first), no-project last.
 * Colors follow that order, so a project keeps its color while its first card stays on the board. The caller passes only readable items;
 * sealed ones land only in `sealed`. Pass `includeSealed: false` for views that must not hint at sealed work at all.
 */
export function summarize(items: Item[], proposals: StoredProposal[], meetings: Meeting[], now: Date, opts: { includeSealed?: boolean } = {}): ProjectSummary[] {
  const by = new Map<string, ProjectSummary>();
  const get = (key: string) => {
    let s = by.get(key);
    if (!s) { s = { key, name: key === NO_PROJECT ? null : key, color: "", total: 0, open: 0, inProgress: 0, done: 0, waiting: 0, noOwner: 0, overdue: 0, sealed: 0 }; by.set(key, s); }
    return s;
  };
  for (const i of items) {
    if (i.sealed !== false) {
      if (opts.includeSealed !== false) get(projectOf(i)).sealed++;
      continue;
    }
    const s = get(projectOf(i));
    s.total++;
    if (matchesFilter(i, "open", now)) s.open++;
    if (matchesFilter(i, "inProgress", now)) s.inProgress++;
    if (matchesFilter(i, "done", now)) s.done++;
    if (matchesFilter(i, "noOwner", now)) s.noOwner++;
    if (matchesFilter(i, "overdue", now)) s.overdue++;
  }
  for (const p of proposals) {
    if (p.status !== "open") continue;
    if (p.data.sensitivity.level === "sealed" && opts.includeSealed === false) continue;
    get(proposalProject(p, meetings)).waiting++;
  }
  const list = [...by.values()].sort((a, b) => (a.name === null ? 1 : b.name === null ? -1 : 0));
  for (const s of list) s.color = s.name === null ? "--muted" : colorOf(s.name);
  return list;
}

/** Keep only what belongs to the picked project; null means every project. */
export function inProject<T extends Pick<Item, "project">>(list: T[], project: string | null): T[] {
  return project === null ? list : list.filter((i) => projectOf(i) === project);
}
