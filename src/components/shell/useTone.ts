"use client";

import { useSyncExternalStore } from "react";

/** Color choices in the Accessibility menu. Standard is the app's own palette; the others sit on top of light or dark. */
export const TONES = ["standard", "warm", "contrast"] as const;
export type Tone = (typeof TONES)[number];
const KEY = "hrid-tone";

export function parseTone(v: string | null | undefined): Tone {
  return v === "warm" || v === "contrast" ? v : "standard";
}

function subscribe(onChange: () => void) {
  const mo = new MutationObserver(onChange);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-tone"] });
  return () => mo.disconnect();
}
const get = () => parseTone(document.documentElement.getAttribute("data-tone"));

/** The color tone, with a setter that remembers it (read before first paint by the layout script). */
export function useTone(): [Tone, (t: Tone) => void] {
  const tone = useSyncExternalStore<Tone>(subscribe, get, () => "standard");
  const set = (t: Tone) => {
    if (t === "standard") document.documentElement.removeAttribute("data-tone");
    else document.documentElement.setAttribute("data-tone", t);
    try { localStorage.setItem(KEY, t); } catch { /* blocked storage: works for this visit */ }
  };
  return [tone, set];
}
