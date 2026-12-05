// Landing: when a click takes the person somewhere, land on the exact thing it was about.
// The caller names a target (a card or proposal id, or a panel's element id) and the shell's LandingWatcher finds it
// once the page has drawn it, scrolls it to the middle and gives it a post-it glow that fades. Ids only: no titles, no
// sealed content, nothing stored. A target that never shows (sealed for this viewer, or gone) simply does nothing.

export type LandTarget = { id: string; kind: "item" | "element" };

let pending: (LandTarget & { at: number }) | null = null;
const EVENT = "hrid-land";

/** Ask the shell to land on a card or proposal (data-land="<id>") or an element id, now or after a navigation. */
export function landOn(target: LandTarget): void {
  pending = { ...target, at: Date.now() };
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(EVENT, { detail: target }));
}

/** The target still waiting to be landed on, if it is fresh (a stale one never fires on a later visit). */
export function pendingLanding(now = Date.now(), maxAgeMs = 6000): LandTarget | null {
  if (!pending || now - pending.at > maxAgeMs) return null;
  return { id: pending.id, kind: pending.kind };
}

export function clearLanding(): void { pending = null; }

export function onLandRequest(fn: (t: LandTarget) => void): () => void {
  const h = (e: Event) => fn((e as CustomEvent<LandTarget>).detail);
  window.addEventListener(EVENT, h);
  return () => window.removeEventListener(EVENT, h);
}

/** CSS selector for a target. Ids are escaped so an odd id can never become a selector of its own. */
export function selectorFor(t: LandTarget): string {
  // Escape quotes and backslashes, and turn control characters (newlines and the like) into CSS hex escapes,
  // so no id can end the string or make querySelector throw.
  const esc = t.id.replace(/["\\]/g, "\\$&").replace(/[\u0000-\u001f\u007f]/g, (c) => `\\${c.charCodeAt(0).toString(16)} `);
  return t.kind === "item" ? `[data-land="${esc}"]` : `[id="${esc}"]`;
}
