import { useSyncExternalStore } from "react";

const RM = "(prefers-reduced-motion: reduce)";

const never = () => () => {};

/** False on the server and for the first paint, true once the page is live in the browser. */
export function useHydrated(): boolean {
  return useSyncExternalStore(never, () => true, () => false);
}

/** True when the visitor asked for reduced motion. The server render assumes they did, so nothing moves before we know. */
export function useStill(): boolean {
  return useSyncExternalStore(
    (cb) => { const m = window.matchMedia(RM); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); },
    () => window.matchMedia(RM).matches,
    () => true,
  );
}
