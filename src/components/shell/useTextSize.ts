"use client";

import { useSyncExternalStore } from "react";

/** Text sizes offered, as a percent of the browser's own size. The root font size scales every rem on the page. */
export const TEXT_SIZES = [100, 112, 125, 150] as const;
export type TextSize = (typeof TEXT_SIZES)[number];
const KEY = "hrid-text";

export function parseTextSize(v: string | null | undefined): TextSize {
  const n = Number(v);
  return (TEXT_SIZES as readonly number[]).includes(n) ? (n as TextSize) : 100;
}

function subscribe(onChange: () => void) {
  const mo = new MutationObserver(onChange);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-text"] });
  return () => mo.disconnect();
}
const get = () => parseTextSize(document.documentElement.getAttribute("data-text"));

/** The text size, with a setter that remembers it (read before first paint by the layout script). */
export function useTextSize(): [TextSize, (s: TextSize) => void] {
  const size = useSyncExternalStore<TextSize>(subscribe, get, () => 100);
  const set = (s: TextSize) => {
    if (s === 100) document.documentElement.removeAttribute("data-text");
    else document.documentElement.setAttribute("data-text", String(s));
    try { localStorage.setItem(KEY, String(s)); } catch { /* blocked storage: works for this visit */ }
  };
  return [size, set];
}
