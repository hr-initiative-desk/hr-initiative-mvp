"use client";

// Lands on what a click was about. After a navigation (or right away on the same page) it waits for the target to be
// drawn and visible, scrolls it to the middle, and gives it a post-it glow that fades (globals: [data-landed]).
// A link with a #hash gets the same landing. Focus moves to the target so a screen reader starts there too.
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { clearLanding, onLandRequest, pendingLanding, selectorFor, type LandTarget } from "@/lib/land/land";
import { copy } from "@/ui/copy";

const WAIT_MS = 6000;
const GLOW_MS = 3200;

function visible(el: Element): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.closest("dialog:not([open])")) return false;
  return el.getClientRects().length > 0;
}

export default function Landing() {
  const path = usePathname();
  const [said, setSaid] = useState("");
  const timers = useRef<number[]>([]);

  useEffect(() => {
    let poll = 0;
    const land = (t: LandTarget) => {
      window.clearInterval(poll);
      const started = Date.now();
      const tryNow = () => {
        const el = [...document.querySelectorAll(selectorFor(t))].find(visible) as HTMLElement | undefined;
        if (!el) { if (Date.now() - started > WAIT_MS) { window.clearInterval(poll); clearLanding(); } return; }
        window.clearInterval(poll);
        clearLanding();
        const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        el.scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" });
        // Restart the glow if the same target is landed on twice in a row.
        el.removeAttribute("data-landed");
        void el.offsetWidth;
        el.setAttribute("data-landed", "");
        if (!el.hasAttribute("tabindex") && !/^(A|BUTTON|INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) el.setAttribute("tabindex", "-1");
        el.focus({ preventScroll: true });
        const name = el.getAttribute("data-land-name") ?? el.querySelector("h2,h3")?.textContent ?? "";
        setSaid(name ? copy.land.shown(name) : "");
        timers.current.push(window.setTimeout(() => el.removeAttribute("data-landed"), GLOW_MS));
      };
      poll = window.setInterval(tryNow, 100);
      tryNow();
    };
    // The skip link (#main) is a jump, not a landing: no glow for it.
    const fromHash = () => { const h = decodeURIComponent(window.location.hash.slice(1)); if (h && h !== "main") land({ id: h, kind: "element" }); };
    const p = pendingLanding();
    if (p) land(p);
    else fromHash();
    const off = onLandRequest(land);
    const onHash = fromHash;
    window.addEventListener("hashchange", onHash);
    const ts = timers.current;
    return () => { off(); window.removeEventListener("hashchange", onHash); window.clearInterval(poll); ts.forEach((x) => window.clearTimeout(x)); };
  }, [path]);

  return <p role="status" aria-live="polite" className="sr-only">{said}</p>;
}
