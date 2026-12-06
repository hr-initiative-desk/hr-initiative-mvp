import { useSyncExternalStore } from "react";

const RM = "(prefers-reduced-motion: reduce)";

/** True when the visitor asked for reduced motion. The server render assumes they did, so nothing moves before we know. */
export function useStill(): boolean {
  return useSyncExternalStore(
    (cb) => { const m = window.matchMedia(RM); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); },
    () => window.matchMedia(RM).matches,
    () => true,
  );
}
