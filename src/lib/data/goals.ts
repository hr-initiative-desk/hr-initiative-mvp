// R21 and R22 helpers shared by every adapter (local and Convex), so due dates and goal dates follow one rule.
import { projectName } from "./projects";
import { MAX_GOALS, MAX_PROJECT, type Goal } from "./types";

/** A real calendar day written as YYYY-MM-DD (no Feb 30, no 2026-13-01). */
export function isDay(s: unknown): s is string {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

/** A goal list with `project` set to `date` (or removed when date is null). Throws "bad" for a bad name or date and "full" past the cap. */
export function withGoal(list: readonly Goal[], project: string, date: string | null): Goal[] {
  // A name longer than a project can be is refused, never cut, so two long names cannot share one goal.
  if (project.trim().length > MAX_PROJECT) throw new Error("bad");
  const name = projectName(project);
  if (!name) throw new Error("bad");
  if (date !== null && !isDay(date)) throw new Error("bad");
  const rest = list.filter((g) => g.project.toLowerCase() !== name.toLowerCase());
  if (date === null) return sortGoals(rest);
  if (rest.length >= MAX_GOALS) throw new Error("full");
  return sortGoals([...rest, { project: name, date }]);
}

export const sortGoals = (list: Goal[]) => [...list].sort((a, b) => a.project.localeCompare(b.project));
