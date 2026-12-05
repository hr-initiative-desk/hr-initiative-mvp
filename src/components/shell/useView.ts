"use client";

// Simple or Full. Simple (the default) hides the panels marked data-advanced, so a first visit shows the few things
// that need the person; Full shows everything. Pure CSS does the hiding, so nothing flashes before React loads.
import { useSyncExternalStore } from "react";

export type View = "simple" | "full";
const KEY = "hrid-view";

function subscribe(onChange: () => void) {
  const mo = new MutationObserver(onChange);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-view"] });
  return () => mo.disconnect();
}
const getView = (): View => (document.documentElement.getAttribute("data-view") === "full" ? "full" : "simple");

export function setView(v: View) {
  document.documentElement.setAttribute("data-view", v);
  try { localStorage.setItem(KEY, v); } catch { /* blocked storage: works for this visit */ }
}

export function useView(): [View | null, (v: View) => void] {
  return [useSyncExternalStore<View | null>(subscribe, getView, () => null), setView];
}
