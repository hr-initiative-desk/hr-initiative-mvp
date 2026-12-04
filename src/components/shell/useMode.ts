"use client";

import { useSyncExternalStore } from "react";

type Mode = "light" | "dark";

function subscribe(onChange: () => void) {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  const mo = new MutationObserver(onChange);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-mode"] });
  mq.addEventListener("change", onChange);
  return () => { mo.disconnect(); mq.removeEventListener("change", onChange); };
}

function getMode(): Mode {
  const attr = document.documentElement.getAttribute("data-mode");
  if (attr === "dark" || attr === "light") return attr;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/** Light or dark, with a toggle that remembers the choice (read before first paint by the layout script). */
export function useMode(): [Mode | null, () => void] {
  const mode = useSyncExternalStore<Mode | null>(subscribe, getMode, () => null);
  const toggle = () => {
    const next: Mode = mode === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-mode", next);
    try { localStorage.setItem("hrid-mode", next); } catch { /* blocked storage: works for this visit */ }
  };
  return [mode, toggle];
}
