"use client";

import { useSyncExternalStore } from "react";
import { copy } from "@/ui/copy";

type Mode = "light" | "dark";

function subscribe(onChange: () => void) {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  const mo = new MutationObserver(onChange);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-mode"] });
  mq.addEventListener("change", onChange);
  return () => {
    mo.disconnect();
    mq.removeEventListener("change", onChange);
  };
}

function getMode(): Mode {
  const attr = document.documentElement.getAttribute("data-mode");
  if (attr === "dark" || attr === "light") return attr;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export default function ThemeToggle() {
  const mode = useSyncExternalStore<Mode | null>(subscribe, getMode, () => null);

  function toggle() {
    const next: Mode = mode === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-mode", next);
    try {
      localStorage.setItem("hrid-mode", next);
    } catch {
      // Storage can be blocked; the toggle still works for this visit.
    }
  }

  const label =
    mode === "dark" ? copy.theme.toggleToLight : copy.theme.toggleToDark;

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-md border border-line bg-raised px-3 text-sm font-semibold text-ink hover:bg-stone focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-laurel"
    >
      <span aria-hidden="true">{mode === "dark" ? "☾" : "☀"}</span>
      <span className="hidden sm:inline">
        {mode === "dark" ? copy.theme.labelDark : copy.theme.labelLight}
      </span>
    </button>
  );
}
