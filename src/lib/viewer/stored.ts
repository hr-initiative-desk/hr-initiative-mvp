// The guest "Viewing as" choice, kept for this browser tab so a refresh mid demo does not switch back to "You".
// Tab storage (sessionStorage), so a new visit always starts as "You". Signed-in desks never read it.
export type StoredWho = "you" | "colleague";
export const WHO_KEY = "hrid-viewer-v1";

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function readWho(s: Store | undefined): StoredWho {
  try { return s?.getItem(WHO_KEY) === "colleague" ? "colleague" : "you"; } catch { return "you"; }
}

export function saveWho(s: Store | undefined, w: StoredWho): void {
  try {
    if (w === "colleague") s?.setItem(WHO_KEY, w);
    else s?.removeItem(WHO_KEY);
  } catch { /* blocked storage: the choice lasts for this page only */ }
}

/** The tab's sessionStorage, or undefined where it is missing or blocked. */
export function tabStore(): Store | undefined {
  try { return typeof window === "undefined" ? undefined : window.sessionStorage; } catch { return undefined; }
}
