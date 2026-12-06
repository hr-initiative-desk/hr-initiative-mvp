// Pop out Sprig: the pure parts. Counts only. Nothing here ever reads a card or proposal title, so nothing a person
// could not show on a shared screen can reach the pop-out window.
import type { StoredProposal } from "@/lib/data/types";

export type PopKind = "clear" | "need" | "sealed" | "quiet";
export type PopStatus = { kind: PopKind; count: number };
export type PopWords = { clear: string; quiet: string; sealed: string; need: (n: number) => string; needOne: string };

/** How many open proposals wait for a yes. `shared` is the number a viewer may show; `sealed` is only ever a number. */
export function waitingCounts(proposals: readonly Pick<StoredProposal, "data">[]): { shared: number; sealed: number } {
  let sealed = 0;
  for (const p of proposals) if (p.data.sensitivity.level === "sealed") sealed++;
  return { shared: proposals.length - sealed, sealed };
}

/** Quiet mode wins. Shared proposals show as a count; if only sealed ones wait, the status stays generic. */
export function popStatus(shared: number, sealed: number, quiet: boolean): PopStatus {
  if (quiet) return { kind: "quiet", count: 0 };
  if (shared > 0) return { kind: "need", count: shared };
  if (sealed > 0) return { kind: "sealed", count: 0 };
  return { kind: "clear", count: 0 };
}

export function statusLabel(s: PopStatus, w: PopWords): string {
  if (s.kind === "quiet") return w.quiet;
  if (s.kind === "sealed") return w.sealed;
  if (s.kind === "need") return s.count === 1 ? w.needOne : w.need(s.count);
  return w.clear;
}

/** What Sprig says out loud in his speech bubble: nothing when quiet or when nothing waits. Counts only, never a title. */
export function speechLine(s: PopStatus, say: { need: (n: number) => string; some: string }): string | null {
  if (s.kind === "need") return s.count === 1 ? say.some : say.need(s.count);
  if (s.kind === "sealed") return say.some;
  return null;
}

/** The laugh lasts this long. */
export const LAUGH_MS = 900;
/** The pop-out window's size, in CSS pixels. */
export const POP_SIZE = { width: 340, height: 600 } as const;
export const SPRIG_PX = 150;

/** Push to talk stops by itself after this long. */
export const LISTEN_MAX_MS = 60_000;
export const QUIET_KEY = "hrid-sprig-quiet";
