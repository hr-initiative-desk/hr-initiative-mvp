// R27 project basics (Mo, Dec 6): a project's status, a short status note and a lead, set by a desk owner, plus rename.
// Shared by every adapter (local and Convex) so the rules are one. A project is still a name on cards and meetings (R16);
// this only adds what a desk owner says about the project as a whole. It is about the project, never a score of a person:
// the lead is a name, like a card's owner, and nothing ranks or rates anyone by it.
import { projectName } from "./projects";
import { MAX_PROJECT } from "./types";
import { scanSensitivity } from "@/lib/sensitivity";

export const PROJECT_STATUSES = ["not_started", "active", "at_risk", "on_hold", "done"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];
export type ProjectInfo = { project: string; status: ProjectStatus; note: string | null; lead: string | null };
export type ProjectInfoInput = { status: ProjectStatus; note?: string | null; lead?: string | null };

export const MAX_STATUS_NOTE = 160;
export const MAX_LEAD = 80;
export const MAX_PROJECT_INFO = 200;

const tidy = (s: unknown, max: number): string | null | false => {
  if (s === null || s === undefined) return null;
  if (typeof s !== "string") return false;
  const t = s.normalize("NFC").replace(/[\p{Cc}\p{Cf}\u2028\u2029<>]/gu, "").replace(/\s+/g, " ").trim();
  if (!t) return null;
  if (t.length > max) return false;
  return t;
};

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The project name as stored, or throws "bad" (blank, flagged by the sensitivity net, or longer than a project can be). */
export function checkedProject(project: string): string {
  if (typeof project !== "string" || project.trim().length > MAX_PROJECT) throw new Error("bad");
  const name = projectName(project);
  if (!name) throw new Error("bad");
  return name;
}

/**
 * The list with `project`'s info set (or removed when info is null). Throws "bad" for a bad name, status, note or lead,
 * and "full" past the cap. A note the sensitivity net flags is refused, because everyone on the desk reads it.
 */
export function withInfo(list: readonly ProjectInfo[], project: string, info: ProjectInfoInput | null): ProjectInfo[] {
  const name = checkedProject(project);
  const rest = list.filter((x) => !same(x.project, name));
  if (info === null) return sortInfo(rest);
  if (!PROJECT_STATUSES.includes(info.status)) throw new Error("bad");
  const note = tidy(info.note, MAX_STATUS_NOTE);
  const lead = tidy(info.lead, MAX_LEAD);
  if (note === false || lead === false) throw new Error("bad");
  if (note && scanSensitivity(note).categories.length) throw new Error("bad");
  if (lead && (!/[\p{L}]/u.test(lead) || scanSensitivity(lead).categories.length)) throw new Error("bad");
  if (rest.length >= MAX_PROJECT_INFO) throw new Error("full");
  return sortInfo([...rest, { project: name, status: info.status, note, lead }]);
}

export const sortInfo = (list: ProjectInfo[]) => [...list].sort((a, b) => a.project.localeCompare(b.project));

/** The info for one project (case-insensitive), or null. */
export const infoFor = (list: readonly ProjectInfo[], project: string | null | undefined) =>
  project ? list.find((x) => same(x.project, project)) ?? null : null;

/** Renames every entry of a name-keyed list (goals or info) from `from` to `to`. */
export const renameIn = <T extends { project: string }>(list: readonly T[], from: string, to: string): T[] =>
  list.map((x) => (same(x.project, from) ? { ...x, project: to } : x));

/** True when `name` is already a different project than `from` in any of the given names (case-insensitive). */
export const takenBy = (names: Iterable<string | null | undefined>, from: string, to: string) => {
  if (same(from, to)) return false;
  for (const n of names) if (n && same(n, to)) return true;
  return false;
};

/** A card owner's name as stored: trimmed, at most 80 characters, with a letter; null clears. Throws "bad" otherwise. */
export function ownerName(raw: string | null): string | null {
  const t = tidy(raw, MAX_LEAD);
  if (t === false) throw new Error("bad");
  if (t !== null && !/[\p{L}]/u.test(t)) throw new Error("bad");
  return t;
}
