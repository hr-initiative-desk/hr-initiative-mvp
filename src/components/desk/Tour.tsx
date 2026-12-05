"use client";

// The guided tour and the welcome banner from the Version 3 mockup. A small store (no context) so the rail button,
// the phone top bar and the Today banner can all start it. The overlay finds each stop's target on its page, rings it
// with a 2 px hairline (no glow), and places a card beside it, or along the bottom on a phone. Escape closes it;
// the arrow keys step. Motion stays off under reduced motion.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Compass } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import { Button } from "@/ui/kit";
import { TOUR_SEEN_KEY, TOUR_STEPS } from "@/lib/tour/steps";
import { copy } from "@/ui/copy";
import { setView } from "@/components/shell/useView";

type State = { on: boolean; k: number; seen: boolean };
let state: State = { on: false, k: 0, seen: true };
let booted = false;
const subs = new Set<() => void>();
const emit = (next: Partial<State>) => { state = { ...state, ...next }; subs.forEach((f) => f()); };
const subscribe = (f: () => void) => {
  subs.add(f);
  if (!booted) {
    booted = true;
    let seen = true;
    try { seen = !!window.localStorage.getItem(TOUR_SEEN_KEY); } catch { seen = false; }
    queueMicrotask(() => emit({ seen }));
  }
  return () => { subs.delete(f); };
};
const SERVER: State = { on: false, k: 0, seen: true };
const markSeen = () => { try { window.localStorage.setItem(TOUR_SEEN_KEY, "1"); } catch { /* private mode: the banner just comes back */ } };

// The tour visits every panel, so it switches to the Full view first.
export const startTour = () => { setView("full"); markSeen(); emit({ on: true, k: 0, seen: true }); };
export const skipTour = () => { markSeen(); emit({ seen: true }); };
/** Guide mode takes over the screen: it closes a running tour first so the two never overlap. */
export const stopTour = () => { if (state.on) emit({ on: false }); };
const endTour = () => {
  emit({ on: false });
  const btn = [...document.querySelectorAll<HTMLElement>("[data-tour-start]")].find((b) => b.getClientRects().length > 0);
  btn?.focus({ preventScroll: true });
};

export function useTour() { return useSyncExternalStore(subscribe, () => state, () => SERVER); }

/** The banner on Today until the tour is started or skipped once. */
export function WelcomeBanner() {
  const t = useTour();
  if (t.seen || t.on) return null;
  return (
    <section aria-labelledby="welcome-title" className="mb-5 grid grid-cols-[44px_minmax(0,1fr)] items-center gap-4 rounded-xl border border-laurel/35 bg-laurel-soft px-[18px] py-4 sm:grid-cols-[56px_minmax(0,1fr)_auto]">
      <span aria-hidden className="grid size-11 place-items-center rounded-xl border border-line bg-raised text-laurel sm:size-14"><Compass size={24} /></span>
      <div className="min-w-0">
        <h2 id="welcome-title" className="font-bold text-ink">{copy.tour.welcomeTitle}</h2>
        <p className="text-sm text-ink-body">{copy.tour.welcomeBody}</p>
      </div>
      <div className="col-span-2 flex flex-wrap gap-2 sm:col-span-1">
        <Button variant="primary" onClick={startTour}>{copy.tour.welcomeStart}</Button>
        <Button onClick={skipTour}>{copy.tour.welcomeSkip}</Button>
      </div>
    </section>
  );
}

const visible = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)].find((el) => el.getClientRects().length > 0 && el.getBoundingClientRect().width > 0) ?? null;
type Box = { ring: { left: number; top: number; width: number; height: number } | null; card: { left: number; top?: number; bottom?: number } };

/** The overlay: rendered once in the app frame. */
export function TourOverlay() {
  const t = useTour();
  // Every stop needs its panel on screen: keep the Full view for as long as the tour runs, even if someone switches mid-way.
  useEffect(() => { if (t.on) setView("full"); }, [t.on, t.k]);
  const desk = useDesk();
  const path = usePathname();
  const router = useRouter();
  const card = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<Box | null>(null);
  const reached = useRef<string | null>(null);
  const steps = desk.mode === "guest" ? TOUR_STEPS : TOUR_STEPS.filter((s) => s.key !== "try");
  const k = Math.min(t.k, steps.length - 1);
  const step = steps[k];

  const place = useCallback((el: HTMLElement | null) => {
    const W = window.innerWidth, H = window.innerHeight;
    const cw = card.current?.offsetWidth ?? 360, ch = card.current?.offsetHeight ?? 220;
    const wide = W >= 861;
    if (!el) { setBox({ ring: null, card: wide ? { left: W - cw - 24, bottom: 24 } : { left: 12, bottom: 12 } }); return; }
    const r = el.getBoundingClientRect(), pad = 6;
    const ring = { left: r.left - pad, top: r.top - pad, width: r.width + pad * 2, height: r.height + pad * 2 };
    if (!wide) { setBox({ ring, card: { left: 12, bottom: 12 } }); return; }
    let x = r.right + 16, y = Math.max(r.top, 12);
    if (x + cw > W - 12) {
      if (r.left - cw - 16 >= 12) x = r.left - cw - 16;
      else { x = Math.max(12, Math.min(W - cw - 12, r.left)); y = r.bottom + 14; if (y + ch > H - 12) y = r.top - ch - 14; if (y < 12) { x = W - cw - 16; y = H - ch - 16; } }
    }
    setBox({ ring, card: { left: x, top: Math.max(12, Math.min(H - ch - 12, y)) } });
  }, []);

  // Go to the stop's page, wait for its target, bring it into view, then keep the ring on it while the page moves.
  useEffect(() => {
    if (!t.on || !step) { reached.current = null; return; }
    if (path !== step.path) {
      // Left the stop's page by a nav link: the person has taken over, so the tour ends instead of pulling them back.
      if (reached.current === step.key) { reached.current = null; endTour(); return; }
      router.push(step.path);
      return;
    }
    reached.current = step.key;
    let frame = 0, focusFrame = 0, followFrame = 0, tries = 0, el: HTMLElement | null = null, found = false;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const find = () => {
      el = visible(step.target);
      if (!el && tries++ < 240) { frame = requestAnimationFrame(find); return; }
      found = true;
      if (el) {
        const behavior = reduce ? "auto" : "smooth";
        // On a phone the card sits along the bottom, so the target goes near the top with room for its ring.
        if (window.innerWidth >= 861) el.scrollIntoView({ block: "center", behavior });
        else window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - 16), behavior });
      }
      frame = requestAnimationFrame(() => {
        place(el);
        // The card is hidden until placed, so focus Next on the frame after it shows.
        focusFrame = requestAnimationFrame(() => card.current?.querySelector<HTMLButtonElement>("[data-tour-next]")?.focus({ preventScroll: true }));
      });
    };
    frame = requestAnimationFrame(find);
    // Scrolling keeps the ring on its target, but only once the search is over (a page change scrolls before it renders).
    const follow = () => { if (!found) return; cancelAnimationFrame(followFrame); followFrame = requestAnimationFrame(() => place(el)); };
    window.addEventListener("scroll", follow, { passive: true });
    window.addEventListener("resize", follow);
    return () => { cancelAnimationFrame(frame); cancelAnimationFrame(focusFrame); cancelAnimationFrame(followFrame); window.removeEventListener("scroll", follow); window.removeEventListener("resize", follow); };
  }, [t.on, step, path, router, place]);

  const go = useCallback((n: number) => emit({ k: n }), []);
  useEffect(() => {
    if (!t.on) return;
    const key = (e: KeyboardEvent) => {
      // Leave typing, pickers and an open card drawer alone: the keys belong to them.
      const el = e.target as HTMLElement | null;
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.closest('[role="radiogroup"],[role="tablist"]'))) return;
      if (document.querySelector("dialog[open]")) return;
      if (e.key === "Escape") endTour();
      else if (e.key === "ArrowRight" && k < steps.length - 1) go(k + 1);
      else if (e.key === "ArrowLeft" && k > 0) go(k - 1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [t.on, k, steps.length, go]);

  if (!t.on || !step) return null;
  const words = copy.tour.steps[step.key as keyof typeof copy.tour.steps];
  const last = k === steps.length - 1;
  return (
    <>
      {box?.ring ? <div aria-hidden className="pointer-events-none fixed z-[85] rounded-xl border-2 border-laurel motion-safe:transition-all motion-safe:duration-300" style={box.ring} /> : null}
      <div
        ref={card}
        role="dialog"
        aria-modal="false"
        aria-labelledby="tour-title"
        className="fixed z-[86] w-[min(360px,calc(100vw-24px))] rounded-xl border border-line bg-raised p-[18px] shadow-2"
        style={box ? box.card : { left: 12, bottom: 12, visibility: "hidden" }}
      >
        <p className="text-[0.8125rem] font-semibold text-muted">{copy.tour.stepOf(k + 1, steps.length)}</p>
        <h2 id="tour-title" className="mb-2 mt-1 font-display text-xl font-bold text-ink">{words.h}</h2>
        <p className="text-[0.9375rem] leading-relaxed text-ink-body">{words.b}</p>
        <div className="mt-4 flex items-center gap-2">
          <Button size="sm" onClick={endTour}>{copy.tour.close}</Button>
          <span className="flex-1" />
          {k > 0 ? <Button size="sm" icon={ArrowLeft} onClick={() => go(k - 1)}>{copy.tour.back}</Button> : null}
          <Button size="sm" variant="primary" data-tour-next onClick={() => (last ? endTour() : go(k + 1))}>
            {last ? copy.tour.done : copy.tour.next}{last ? null : <ArrowRight size={16} aria-hidden />}
          </Button>
        </div>
      </div>
    </>
  );
}
