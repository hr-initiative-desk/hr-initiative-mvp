// R16 helpers shared by every adapter (local and Convex), so projects and roles follow one rule.
import { MAX_PROJECT } from "./types";

/** R16: a trimmed project name; blank falls back to the meeting title. */
export const projectName = (project: string | null | undefined, title: string): string | null => {
  const p = (project ?? "").trim();
  return (p || title.trim()).slice(0, MAX_PROJECT) || null;
};
/** R16: RASCI names only (no basis), each list copied. */
export const rolesOf = (r: { responsible: string | null; approve: string | null; consult: string[]; support: string[]; inform: string[] } | undefined | null) =>
  r ? { responsible: r.responsible, approve: r.approve, consult: [...r.consult], support: [...r.support], inform: [...r.inform] } : null;
