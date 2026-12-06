// R16 helpers shared by every adapter (local and Convex), so projects and roles follow one rule.
import { MAX_PROJECT } from "./types";
import { scanSensitivity } from "@/lib/sensitivity";

/**
 * R16: a trimmed project name, or null. Meetings are creator only, so the meeting title is never used as a fallback
 * (project names are seen by everyone on the desk). A name the sensitivity net flags is dropped, not stored.
 */
export const projectName = (project: string | null | undefined): string | null => {
  const p = (project ?? "").trim().slice(0, MAX_PROJECT);
  if (!p) return null;
  return scanSensitivity(p).categories.length ? null : p;
};
/** R16: RASCI names only (no basis), each list copied. */
export const rolesOf = (r: { responsible: string | null; approve: string | null; consult: string[]; support: string[]; inform: string[] } | undefined | null) =>
  r ? { responsible: r.responsible, approve: r.approve, consult: [...r.consult], support: [...r.support], inform: [...r.inform] } : null;

/** Which connected source a meeting came from, read off its idempotency key ("granola:<id>", "tactiq:<id>"). Pasted notes: null. */
export function sourceOf(clientKey: string | null | undefined): "granola" | "tactiq" | null {
  const head = clientKey?.split(":")[0];
  return head === "granola" || head === "tactiq" ? head : null;
}

/** True for the demo desk's meetings, read off the same key ("hrid-demo-v1", "hrid-demo-v2-..."; src/lib/demo/script.ts). */
export function isDemoKey(clientKey: string | null | undefined): boolean {
  return !!clientKey && clientKey.startsWith("hrid-demo-");
}

/** The source's own meeting id, read off the same key ("tactiq:<id>" gives "<id>"). Pasted notes: null. */
export function sourceIdOf(clientKey: string | null | undefined): string | null {
  return clientKey && sourceOf(clientKey) ? clientKey.slice(clientKey.indexOf(":") + 1) : null;
}
