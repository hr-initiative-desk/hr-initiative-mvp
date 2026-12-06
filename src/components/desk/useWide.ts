"use client";

import { useSyncExternalStore } from "react";

const QUERY = "(min-width: 1536px)";
const subscribe = (cb: () => void) => {
  const q = window.matchMedia(QUERY);
  q.addEventListener("change", cb);
  return () => q.removeEventListener("change", cb);
};

/** True at the 2xl breakpoint (1536px), where Today has room for the plant as its own right rail. */
export function useWide() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
}
