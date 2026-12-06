"use client";

// Lands on what a click was about. After a navigation (or right away on the same page) it waits for the target to be
// drawn and visible, scrolls it to the middle, and gives it a post-it glow that fades (globals: [data-landed]).
// A link with a #hash gets the same landing. Focus moves to the target so a screen reader starts there too, unless the
// person has already moved focus somewhere else while the page was loading.
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { clearLanding, onLandRequest, pendingLanding, selectorFor, type LandTarget } from "@/lib/land/land";
import { copy } from "@/ui/copy";

const WAIT_MS = 6000;
const GLOW_MS = 3200;

function visible(el: Element): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.closest("dialog:not([open])")) return false;
  return el.getClientRects().length > 0;
}

/** The hash as an id, or null when it is empty, the skip link, or not valid percent-encoding. */
function hashId(): string | null {
  try {
    const h = decodeURIComponent(window.location.hash.slice(1));
    return h && h !== "main" ? h : null;
  } catch { return null; }
}

export default function Landing() {
  const path = usePathname();
  const [said, setSaid] = useState("");

  useEffect(() => {
    let poll = 0;
    const timers: number[] = [];
    // Everything this run marked, so a cleanup (navigation, strict mode) never leaves a glow or a tabindex behind.
    const marked = new Set<{ el: HTMLElement; tab: boolean }>();
    const unmark = (m: { el: HTMLElement; tab: boolean }) => { m.el.removeAttribute("data-landed"); if (m.tab) m.el.removeAttribute("tabindex"); marked.delete(m); };
    let settle: AbortController | null = null;
    const land = (t: LandTarget) => {
      window.clearInterval(poll);
      settle?.abort();
      const started = Date.now();
      const focusAtStart = document.activeElement;
      const tryNow = () => {
        let el: HTMLElement | undefined;
        try { el = [...document.querySelectorAll(selectorFor(t))].find(visible) as HTMLElement | undefined; } catch { el = undefined; }
        if (!el) { if (Date.now() - started > WAIT_MS) { window.clearInterval(poll); clearLanding(); } return; }
        window.clearInterval(poll);
        clearLanding();
        const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        el.scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" });
        // Restart the glow if the same target is landed on twice in a row.
        el.removeAttribute("data-landed");
        void el.offsetWidth;
        el.setAttribute("data-landed", "");
        const tab = !el.hasAttribute("tabindex") && !/^(A|BUTTON|INPUT|SELECT|TEXTAREA)$/.test(el.tagName);
        if (tab) el.setAttribute("tabindex", "-1");
        const moved = document.activeElement !== focusAtStart && document.activeElement !== document.body;
        if (!moved) el.focus({ preventScroll: true });
        const name = el.getAttribute("data-land-name") ?? el.querySelector("h2,h3")?.textContent ?? "";
        setSaid(name ? copy.land.shown(name) : "");
        // The page can still be settling (the desk loads, panels arrive) and pull the view away from the scroll. Check once the
        // scroll has had time to finish and put the target back in view, unless the person has scrolled, typed or tapped since.
        // A newer landing or leaving the page cancels the check.
        const ac = new AbortController();
        settle = ac;
        for (const ev of ["wheel", "touchstart", "keydown", "pointerdown"]) window.addEventListener(ev, () => ac.abort(), { passive: true, signal: ac.signal });
        const recheck = window.setTimeout(() => {
          if (!ac.signal.aborted && el.isConnected) {
            const r = el.getBoundingClientRect();
            if (r.bottom < 0 || r.top > window.innerHeight) el.scrollIntoView({ block: "center", behavior: "auto" });
          }
          ac.abort();
        }, 1600);
        ac.signal.addEventListener("abort", () => window.clearTimeout(recheck));
        const m = { el, tab };
        marked.add(m);
        timers.push(window.setTimeout(() => unmark(m), GLOW_MS));
      };
      poll = window.setInterval(tryNow, 100);
      tryNow();
    };
    const fromHash = () => { const h = hashId(); if (h) land({ id: h, kind: "element" }); };
    const p = pendingLanding();
    if (p) land(p);
    else fromHash();
    const off = onLandRequest(land);
    window.addEventListener("hashchange", fromHash);
    return () => {
      off(); window.removeEventListener("hashchange", fromHash); window.clearInterval(poll); settle?.abort();
      timers.forEach((x) => window.clearTimeout(x));
      [...marked].forEach(unmark);
    };
  }, [path]);

  return <p role="status" aria-live="polite" className="sr-only">{said}</p>;
}
