"use client";

// The Tour: Sprig presents how the app works, the first time someone walks in (the Version 3 mockup's tour, turned
// into an in-app presenter after David Keys's Sprig video tour). It only points and explains; it never presses
// anything. It ends on the two controls that matter after it: the AI help dial and Sprig daily, the helper that clicks
// through today's work (src/components/desk/Guide.tsx). The two stay separate on purpose: different jobs, one character.
//
// A small store (no context) so the rail button, the phone bar and the Today banner can all start it. Each stop finds
// its target, rings it with a 2 px hairline, and places Sprig's card where it covers none of it (placeCard). With the
// voice on, Sprig reads each stop and moves on a beat after the line ends; Pause holds it. Escape ends it; arrows step.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { useAgentic } from "@/components/desk/useAgentic";
import { preloadVoice, useVoice } from "@/components/desk/useVoice";
import { popSupported } from "@/components/desk/SprigPop";
import { useDesk } from "@/components/desk/DeskProvider";
import { Presenter } from "@/components/desk/Presenter";
import { Sprig } from "@/components/desk/Sprig";
import { Button } from "@/ui/kit";
import { TOUR_SEEN_KEY, TOUR_STEPS, type TourKind } from "@/lib/tour/steps";
import { WIDE, fitRing, placeCard } from "@/lib/presenter/place";
import { copy } from "@/ui/copy";
import { setView } from "@/components/shell/useView";
import { closeGuidePicker, setGuide, useGuide } from "@/components/desk/Guide";

type State = { on: boolean; k: number; seen: boolean; paused: boolean; voice: boolean; kind: TourKind; choose: boolean };
const VOICE_KEY = "hrid-tour-voice";
let state: State = { on: false, k: 0, seen: true, paused: false, voice: true, kind: "quick", choose: false };
let booted = false;
const subs = new Set<() => void>();
const emit = (next: Partial<State>) => {
  state = { ...state, ...next };
  if ("voice" in next) { try { window.localStorage.setItem(VOICE_KEY, state.voice ? "1" : "0"); } catch { /* blocked storage */ } }
  subs.forEach((f) => f());
};
const subscribe = (f: () => void) => {
  subs.add(f);
  if (!booted) {
    booted = true;
    let seen = true, voice = true;
    try { seen = !!window.localStorage.getItem(TOUR_SEEN_KEY); voice = window.localStorage.getItem(VOICE_KEY) !== "0"; } catch { seen = false; }
    queueMicrotask(() => emit({ seen, voice }));
  }
  return () => { subs.delete(f); };
};
const SERVER: State = { on: false, k: 0, seen: true, paused: false, voice: true, kind: "quick", choose: false };
const markSeen = () => { try { window.localStorage.setItem(TOUR_SEEN_KEY, "1"); } catch { /* private mode: the banner just comes back */ } };

// The tour visits every panel, so it switches to the Full view first. A button's click passes its event, so anything
// that is not a kind starts the quick tour.
export const startTour = (kind?: unknown) => { closeGuidePicker(); setView("full"); markSeen(); emit({ on: true, k: 0, seen: true, paused: false, choose: false, kind: kind === "full" ? "full" : "quick" }); };
/** The Tour buttons ask first: quick or full, never straight into one (Mo, Dec 6: "you're supposed to have a choice"). */
export const askTour = () => { closeGuidePicker(); emit({ choose: true }); };
export const skipTour = () => { markSeen(); emit({ seen: true }); };
/** Sprig daily takes over the screen: it closes a running tour first so the two never overlap. */
export const stopTour = () => { if (state.on) emit({ on: false }); };
const endTour = () => {
  emit({ on: false });
  // Focus goes back to a Tour button that is on screen, or to the main content when none is (a phone with the rail shut).
  const btn = [...document.querySelectorAll<HTMLElement>("[data-tour-start]")].find((b) => b.getClientRects().length > 0)
    ?? document.querySelector<HTMLElement>("main");
  if (btn && btn.tagName === "MAIN" && !btn.hasAttribute("tabindex")) btn.setAttribute("tabindex", "-1");
  btn?.focus({ preventScroll: true });
};

export function useTour() { return useSyncExternalStore(subscribe, () => state, () => SERVER); }

/** The banner on Today until the tour is started or skipped once: Sprig says hello. */
export function WelcomeBanner() {
  const t = useTour();
  if (t.seen || t.on) return null;
  return (
    <section aria-labelledby="welcome-title" className="mb-5 grid grid-cols-[56px_minmax(0,1fr)] items-center gap-4 rounded-xl border border-laurel/45 bg-laurel-soft px-[18px] py-4 sm:grid-cols-[64px_minmax(0,1fr)_auto]">
      <Sprig size={56} />
      <div className="min-w-0">
        <h2 id="welcome-title" className="font-bold text-ink">{copy.tour.welcomeTitle}</h2>
        <p className="text-sm text-ink-body">{copy.tour.welcomeBody}</p>
      </div>
      <div className="col-span-2 flex flex-wrap gap-2 sm:col-span-1">
        <Button variant="primary" onClick={() => startTour("quick")} title={copy.tour.quickLen} data-tour-pick="quick">{copy.tour.welcomeStart}</Button>
        <Button onClick={() => startTour("full")} title={copy.tour.fullLen} data-tour-pick="full">{copy.tour.welcomeFull}</Button>
        <Button variant="ghost" onClick={skipTour}>{copy.tour.welcomeSkip}</Button>
      </div>
    </section>
  );
}

const visible = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)].find((el) => el.getClientRects().length > 0 && el.getBoundingClientRect().width > 0) ?? null;
const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
type Box = { ring: { left: number; top: number; width: number; height: number } | null; card: { left: number; top: number } };
/** Pacing, in ms: Sprig starts talking once the card has landed, and moves on a beat after the line ends. */
const PACE = { talkAfterLand: 500, afterLine: 2200 };

/** The overlay: rendered once in the app frame. */
export function TourOverlay() {
  const t = useTour();
  // Every stop needs its panel on screen: keep the Full view for as long as the tour runs, even if someone switches mid-way.
  useEffect(() => { if (t.on) setView("full"); }, [t.on, t.k]);
  const path = usePathname();
  const router = useRouter();
  const voice = useVoice();
  const card = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<Box | null>(null);
  const [placedKey, setPlacedKey] = useState<string | null>(null);
  const reached = useRef<string | null>(null);
  // Which stop Sprig has started reading, and whether the voice ever actually started for it. If it never does (a blocked
  // speaker, no voices), the tour still moves on after a reading-time pause instead of waiting forever.
  const [heard, setHeard] = useState<string | null>(null);
  const [started, setStarted] = useState<string | null>(null);
  const guide = useGuide();
  const voiceRef = useRef(voice);
  useEffect(() => { voiceRef.current = voice; });
  const desk = useDesk();
  const steps = useMemo(() => TOUR_STEPS[t.kind].filter((s) => (s.key !== "try" || desk.mode === "guest") && (s.key !== "popout" || popSupported())), [t.kind, desk.mode]);
  const k = Math.min(t.k, steps.length - 1);
  const step = steps[k];
  // A stop about the AI help dial says what the current level does: never "set it to Auto" to someone already at Auto.
  const { level } = useAgentic();
  const words = useMemo(() => {
    const w: { h: string; b: string; bAuto?: string } | null = step ? copy.tour.steps[step.key as keyof typeof copy.tour.steps] : null;
    return w && level === "lineup" && w.bAuto ? { h: w.h, b: w.bAuto } : w;
  }, [step, level]);
  const last = k === steps.length - 1;
  const placed = !!step && placedKey === `${k}:${step.key}`;

  const place = useCallback((el: HTMLElement | null) => {
    const W = window.innerWidth, H = window.innerHeight;
    const cw = card.current?.offsetWidth ?? 372, ch = card.current?.offsetHeight ?? 220;
    if (!el) { setBox({ ring: null, card: placeCard(null, cw, ch, W, H) }); return; }
    const r = el.getBoundingClientRect(), pad = 6;
    const ring = fitRing({ left: r.left - pad, top: r.top - pad, width: r.width + pad * 2, height: r.height + pad * 2 }, ch, W, H);
    setBox({ ring, card: placeCard(ring, cw, ch, W, H) });
  }, []);

  // A stop on a Settings section: if the person picks another section there (the hash changes without a route change), the tour ends.
  useEffect(() => {
    const hash = step?.path?.split("#")[1];
    if (!t.on || !hash) return;
    let seen = false;
    const id = window.setInterval(() => {
      const now = window.location.hash.slice(1);
      if (now === hash) seen = true;
      else if (seen) { window.clearInterval(id); endTour(); }
    }, 400);
    return () => window.clearInterval(id);
  }, [t.on, step]);

  // Go to the stop's page, wait for its target, bring it into view, then keep the ring on it while the page moves.
  useEffect(() => {
    if (!t.on || !step) { reached.current = null; return; }
    if (step.path && path !== step.path.split("#")[0]) {
      // Left the stop's page by a nav link: the person has taken over, so the tour ends instead of pulling them back.
      if (reached.current === step.key) { reached.current = null; endTour(); return; }
      router.push(step.path);
      return;
    }
    reached.current = step.key;
    let frame = 0, focusFrame = 0, followFrame = 0, tries = 0, el: HTMLElement | null = null, found = false;
    // The card or the target can change size without a scroll (a longer line, a panel loading): place again then too.
    const sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => follow());
    if (sizes && card.current) sizes.observe(card.current);
    const find = () => {
      el = step.target ? visible(step.target) : null;
      if (step.target && !el && tries++ < 240) { frame = requestAnimationFrame(find); return; }
      found = true;
      if (el) sizes?.observe(el);
      if (el) {
        const behavior = reduced() ? "auto" : "smooth";
        // On a phone the card docks top or bottom, so the target goes near the top with room for its ring.
        if (window.innerWidth >= WIDE) el.scrollIntoView({ block: "center", behavior });
        else window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - 16), behavior });
      }
      // Let a smooth scroll settle (a long one, after a page change, runs well past a fixed pause): wait until the page has
      // stopped moving for a few frames, up to two seconds, then place the card (hidden until placed) and focus Next.
      let still = 0, lastY = -1, n = 0;
      const settle = () => {
        still = window.scrollY === lastY ? still + 1 : 0;
        lastY = window.scrollY;
        if (el && !reduced() && still < 4 && n++ < 120) { frame = requestAnimationFrame(settle); return; }
        place(el);
        setPlacedKey(`${k}:${step.key}`);
        focusFrame = requestAnimationFrame(() => card.current?.querySelector<HTMLButtonElement>("[data-tour-next]")?.focus({ preventScroll: true }));
      };
      frame = requestAnimationFrame(settle);
    };
    frame = requestAnimationFrame(find);
    // Scrolling keeps the ring on its target, but only once the search is over (a page change scrolls before it renders).
    const follow = () => { if (!found) return; cancelAnimationFrame(followFrame); followFrame = requestAnimationFrame(() => place(el)); };
    window.addEventListener("scroll", follow, { passive: true });
    window.addEventListener("resize", follow);
    // Something above the target can grow or shrink (a progress card ending, a banner closing) and move it with no scroll
    // or resize event: watch where it sits and bring the ring along.
    let at = "";
    const drift = setInterval(() => { if (!found || !el) return; const r = el.getBoundingClientRect(), now = `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}`; if (now !== at) { at = now; follow(); } }, 150);
    return () => { clearInterval(drift); cancelAnimationFrame(frame); cancelAnimationFrame(focusFrame); cancelAnimationFrame(followFrame); sizes?.disconnect(); window.removeEventListener("scroll", follow); window.removeEventListener("resize", follow); };
  }, [t.on, step, k, path, router, place]);

  // Sprig reads the stop once it has landed, and warms up the next line so there is no gap.
  useEffect(() => {
    if (!t.on || !placed || !words || t.paused || !t.voice) return;
    const id = `${k}:${step.key}`;
    if (heard === id) return;
    const timer = setTimeout(() => { setHeard(id); voiceRef.current.speak(words.b); }, reduced() ? 0 : PACE.talkAfterLand);
    const next = steps[k + 1];
    if (next) void preloadVoice(copy.tour.steps[next.key as keyof typeof copy.tour.steps].b);
    return () => clearTimeout(timer);
  }, [t.on, placed, words, t.paused, t.voice, k, step, steps, heard]);
  // Noted during render (no effect): once the voice is busy for this stop, the line really started.
  if (heard && voice.state !== "idle" && started !== heard) setStarted(heard);
  // With the voice on, the tour plays itself: a beat after the line ends it moves on. The last stop waits for Done.
  useEffect(() => {
    const id = step ? `${k}:${step.key}` : "";
    if (!t.on || !placed || t.paused || !t.voice || last || !words || voice.state !== "idle" || heard !== id) return;
    const read = Math.max(4000, Math.min(9000, words.b.length * 75));
    const timer = setTimeout(() => emit({ k: k + 1 }), started === id ? PACE.afterLine : read + PACE.afterLine);
    return () => clearTimeout(timer);
  }, [t.on, placed, t.paused, t.voice, last, voice.state, k, step, words, heard, started]);
  // Ending the tour (or turning the voice off) stops the voice.
  const stopVoice = voice.stop;
  useEffect(() => { if (!t.on || !t.voice) stopVoice(); }, [t.on, t.voice, stopVoice]);

  const go = useCallback((n: number) => { voiceRef.current.stop(); emit({ k: n }); }, []);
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

  if (t.choose && !t.on) return <TourChooser />;
  if (!t.on || !step || !words) return null;
  const pausePlay = () => {
    if (!t.paused) { voice.stop(); emit({ paused: true }); return; }
    setHeard(null); // play again reads the stop from the top
    emit({ paused: false });
  };
  const toggleVoice = () => { if (t.voice) voice.stop(); else setHeard(null); emit({ voice: !t.voice }); };
  return (
    <>
      {box?.ring && placed ? <div aria-hidden data-testid="tour-ring" className="pointer-events-none fixed z-[85] rounded-xl border-[3px] border-[#D9A11E] shadow-[0_0_0_4px_rgb(217_161_30/0.28),0_0_18px_rgb(217_161_30/0.45)] motion-safe:transition-all motion-safe:duration-300" style={box.ring} /> : null}
      <Presenter ref={card} labelledBy="tour-title" testId="tour-card" z={86} talking={voice.state !== "idle"} stepKey={`${k}:${step.key}`}
        style={box && placed ? box.card : { left: 12, bottom: 12, visibility: "hidden" }}>
        <p className="text-[0.8125rem] font-semibold text-muted"><span>{copy.tour.label}</span> <span aria-hidden>·</span> <span data-testid="tour-step">{copy.tour.stepOf(k + 1, steps.length)}</span></p>
        <h2 id="tour-title" className="mt-0.5 font-display text-lg font-bold leading-snug text-ink">{words.h}</h2>
        <p aria-live="polite" className="mt-1 text-[0.9375rem] leading-relaxed text-ink-body">{words.b}</p>
        <ol aria-label={copy.tour.label} className="mt-3 flex flex-wrap gap-1">
          {steps.map((s, i) => (
            <li key={s.key} aria-current={i === k ? "step" : undefined} className={`h-1.5 rounded-full motion-safe:transition-all motion-safe:duration-300 ${i === k ? "w-5 bg-laurel" : i < k ? "w-1.5 bg-laurel/60" : "w-1.5 bg-line-strong"}`} />
          ))}
        </ol>
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <Button size="sm" icon={t.paused ? Play : Pause} onClick={pausePlay} aria-pressed={t.paused} data-state={t.paused ? "paused" : "playing"}>{t.paused ? copy.tour.play : copy.tour.pause}</Button>
          <Button size="sm" icon={t.voice ? Volume2 : VolumeX} onClick={toggleVoice} aria-pressed={t.voice} data-state={t.voice ? "on" : "off"}>{`${copy.tour.voice}: ${t.voice ? copy.tour.voiceOn : copy.tour.voiceOff}`}</Button>
        </div>
        <div className="mt-3 flex items-center gap-2 border-t border-line pt-3">
          <button type="button" onClick={endTour} className="cursor-pointer text-sm font-semibold text-muted underline-offset-2 hover:text-ink hover:underline active:text-ink">{copy.tour.close}</button>
          <span className="flex-1" />
          {k > 0 ? <Button size="sm" variant="icon" icon={ArrowLeft} aria-label={copy.tour.back} onClick={() => go(k - 1)} /> : null}
          {last && t.kind === "quick" ? <Button size="sm" data-tour-full onClick={() => { voice.stop(); startTour("full"); }}>{copy.tour.toFull}</Button> : null}
          {last && !guide.on ? <Button size="sm" data-tour-daily onClick={() => { voice.stop(); emit({ on: false }); setGuide(true); }}>{copy.tour.tryDaily}</Button> : null}
          <Button size="sm" variant="primary" data-tour-next onClick={() => (last ? endTour() : go(k + 1))}>
            {last ? copy.tour.done : copy.tour.next}{last ? null : <ArrowRight size={16} aria-hidden />}
          </Button>
        </div>
        {voice.note ? <p className="mt-2 text-xs text-muted">{voice.note}</p> : null}
      </Presenter>
    </>
  );
}

/** Quick tour or full walkthrough: the choice a Tour click opens (the RIVANI Welcome pattern). */
function TourChooser() {
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    card.current?.querySelector<HTMLButtonElement>("[data-tour-pick]")?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") emit({ choose: false }); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const pick = (kind: TourKind) => startTour(kind);
  return (
    <Presenter ref={card} labelledBy="tour-choose-title" testId="tour-chooser" z={86} talking={false} stepKey="choose" style={{ right: 12, bottom: 12 }}>
      <h2 id="tour-choose-title" className="font-display text-lg font-bold leading-snug text-ink">{copy.tour.chooseTitle}</h2>
      <p className="mt-1 text-sm text-ink-body">{copy.tour.chooseBody}</p>
      <div className="mt-3 flex flex-col gap-2">
        {(["quick", "full"] as const).map((kind) => (
          <button key={kind} type="button" data-tour-pick={kind} onClick={() => pick(kind)}
            className="cursor-pointer rounded-xl border border-line-strong bg-raised p-3 text-left transition-colors duration-150 hover:border-ink hover:bg-stone focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink active:bg-stone-2">
            <span className="block font-bold text-ink">{kind === "quick" ? copy.tour.quickTitle : copy.tour.fullTitle}</span>
            <span className="mt-0.5 block text-sm text-ink-body">{kind === "quick" ? copy.tour.quickBody : copy.tour.fullBody}</span>
            <span className="mt-1 block text-xs font-semibold text-muted">{kind === "quick" ? copy.tour.quickLen : copy.tour.fullLen}</span>
          </button>
        ))}
      </div>
      <div className="mt-3 flex items-center border-t border-line pt-3">
        <button type="button" onClick={() => emit({ choose: false })} className="cursor-pointer text-sm font-semibold text-muted underline-offset-2 hover:text-ink hover:underline">{copy.tour.welcomeSkip}</button>
      </div>
    </Presenter>
  );
}
