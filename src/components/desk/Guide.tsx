"use client";

// Guide mode: a pointing hand that walks a person through a whole task, with a voice-over. Turned on and off with the
// switch at the top of the app. The plans live in src/lib/guide/tasks.ts; this file runs them on the live screen.
//
// The human stays in charge. By itself the hand only makes safe screen moves (go to a page, show every panel, open a
// card). For anything that changes the desk (approve, seal, read notes) it points and waits for the person's own click.
// Captions are fixed copy, never a card's words, and every spoken line still passes the sealed-work net in useVoice.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Hand, ListChecks, Mic, Pause, Play, Pointer, Sparkles, Square, Volume2, VolumeX, X } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import { useListen, useVoice } from "@/components/desk/useVoice";
import { useNow } from "@/components/desk/useNow";
import { stopTour, useTour } from "@/components/desk/Tour";
import { setView } from "@/components/shell/useView";
import { Button, fieldClass } from "@/ui/kit";
import { guide as g } from "@/ui/copy/guide";
import { GUIDE_TASKS, TASK_ORDER, asksNext, countDesk, localDay, nextTask, planTask, type SafeAction as GuideStepAct, type TaskKey } from "@/lib/guide/tasks";

/* ---------- A small store, so the switch, the picker and the overlay share one state without a context ---------- */
type State = { on: boolean; picker: boolean; task: TaskKey | null; run: number; k: number; paused: boolean; voice: boolean; talking: boolean; note: string | null };
const KEY = "hrid-guide";
const SERVER: State = { on: false, picker: false, task: null, run: 0, k: 0, paused: false, voice: true, talking: false, note: null };
let state: State = SERVER;
let booted = false;
const subs = new Set<() => void>();
const emit = (next: Partial<State>) => {
  state = { ...state, ...next };
  if ("on" in next || "voice" in next) { try { localStorage.setItem(KEY, JSON.stringify({ on: state.on, voice: state.voice })); } catch { /* blocked storage: works for this visit */ } }
  subs.forEach((f) => f());
};
const subscribe = (f: () => void) => {
  subs.add(f);
  if (!booted) {
    booted = true;
    let saved: { on?: boolean; voice?: boolean } = {};
    try { saved = JSON.parse(localStorage.getItem(KEY) ?? "{}"); } catch { /* no saved choice */ }
    queueMicrotask(() => emit({ on: !!saved.on, voice: saved.voice !== false }));
  }
  return () => { subs.delete(f); };
};
export function useGuide() { return useSyncExternalStore(subscribe, () => state, () => SERVER); }

export const setGuide = (on: boolean) => emit(on ? { on, picker: true, note: null } : { on, picker: false, task: null, k: 0, paused: false, talking: false });
const runTask = (task: TaskKey, note: string | null = null) => { stopTour(); setView("full"); emit({ on: true, picker: false, task, run: state.run + 1, k: 0, paused: false, note }); };
const endTask = (note: string | null = null) => emit({ task: null, k: 0, paused: false, talking: false, picker: !!note, note });

/* ---------- The switch at the top: state in colour and in words ---------- */
export function GuideSwitch() {
  const s = useGuide();
  const word = !s.on ? g.state.off : s.paused ? g.state.paused : s.talking ? g.state.talking : g.state.on;
  const tone = !s.on ? "off" : s.paused ? "paused" : s.talking ? "talking" : "on";
  const track = { off: "border-line-strong bg-stone-2", on: "border-laurel bg-laurel", paused: "border-laurel bg-laurel-soft", talking: "border-ok bg-ok" }[tone];
  const chip = { off: "border-line text-muted", on: "border-laurel bg-laurel-soft text-laurel-ink", paused: "border-laurel text-laurel-ink", talking: "border-ok bg-ok-soft text-ok" }[tone];
  return (
    <div className="flex items-center gap-2" data-guide-switch>
      <button
        type="button"
        role="switch"
        aria-checked={s.on}
        onClick={() => setGuide(!s.on)}
        title={g.switchHint}
        data-state={tone}
        className="group inline-flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg border border-line-strong bg-raised py-1 pl-2 pr-2.5 text-[0.9375rem] font-semibold text-ink transition-colors duration-150 hover:border-muted hover:bg-stone active:bg-stone-2"
      >
        <Hand size={18} aria-hidden className={s.on ? "text-laurel-ink" : "text-muted"} />
        {g.switchLabel}
        <span aria-hidden className={`relative inline-block h-[22px] w-10 rounded-full border transition-colors duration-200 ${track}`}>
          <span className={`absolute top-[2px] size-4 rounded-full bg-raised shadow-1 transition-[left] duration-200 ${s.on ? "left-[20px]" : "left-[2px]"}`} />
        </span>
        <span aria-hidden className={`rounded-[2px] border px-1.5 text-xs leading-5 ${chip}`}>{word}</span>
      </button>
      {s.on ? (
        <Button size="sm" icon={ListChecks} aria-expanded={s.picker} onClick={() => emit({ picker: !s.picker, note: null })} aria-label={g.tasksLabel} title={g.tasksHint}>
          <span className="hidden sm:inline">{g.tasks}</span>
        </Button>
      ) : null}
    </div>
  );
}

/* ---------- The picker: what next, ask in your own words, or pick a task ---------- */
export function GuidePicker() {
  const s = useGuide();
  const desk = useDesk();
  const [q, setQ] = useState("");
  const [unsure, setUnsure] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const now = useNow();
  // Late cards are judged on the local day, read after mount (never while prerendering).
  const counts = useMemo(() => countDesk(desk.proposals.length, desk.items, now ? localDay(now) : "0000-00-00"), [desk.proposals.length, desk.items, now]);
  const next = nextTask(counts);
  const ask = useCallback((text: string) => {
    if (!text.trim()) return;
    if (asksNext(text)) { runTask(next.task, next.why); setQ(""); return; }
    const t = planTask(text);
    if (t) { runTask(t); setQ(""); setUnsure(false); } else setUnsure(true);
  }, [next]);
  const askRef = useRef(ask);
  useEffect(() => { askRef.current = ask; }, [ask]);
  const onHeard = useCallback((t: string) => { setQ(t); askRef.current(t); }, []);
  const listen = useListen(onHeard);

  useEffect(() => {
    if (!s.picker) return;
    requestAnimationFrame(() => box.current?.querySelector<HTMLElement>("[data-guide-first]")?.focus({ preventScroll: true }));
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") emit({ picker: false }); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [s.picker]);

  if (!s.on || !s.picker || s.task) return null;
  return (
    <div ref={box} role="dialog" aria-modal="false" aria-labelledby="guide-picker-title" data-testid="guide-picker"
      className="fixed inset-x-3 bottom-3 z-[90] max-h-[80dvh] overflow-y-auto rounded-xl border border-line bg-raised p-[18px] shadow-2 sm:inset-x-auto sm:bottom-auto sm:right-[max(3vw,16px)] sm:top-[64px] sm:w-[400px]">
      <div className="flex items-start justify-between gap-3">
        <h2 id="guide-picker-title" className="font-display text-xl font-bold text-ink">{g.pickerTitle}</h2>
        <Button variant="icon" size="sm" icon={X} aria-label={g.close} onClick={() => emit({ picker: false })} />
      </div>
      {s.note ? <p className="mt-2 rounded-lg border border-laurel/40 bg-laurel-soft px-3 py-2 text-sm text-ink">{s.note}</p> : null}
      <p className="mt-1 text-[0.9375rem] text-ink-body">{g.pickerBody}</p>

      <button type="button" data-guide-first onClick={() => runTask(next.task, next.why)}
        className="mt-4 grid w-full cursor-pointer grid-cols-[40px_minmax(0,1fr)] items-center gap-3 rounded-xl border border-laurel/50 bg-laurel-soft p-3 text-left transition-colors duration-150 hover:border-laurel active:bg-stone-2">
        <span aria-hidden className="grid size-10 place-items-center rounded-lg border border-line bg-raised text-laurel-ink"><Sparkles size={18} /></span>
        <span className="min-w-0"><b className="block text-ink">{g.nextTitle}</b><span className="text-sm text-ink-body">{next.why} {g.task[next.task].name}.</span></span>
      </button>

      <form className="mt-4 flex gap-2" onSubmit={(e: FormEvent) => { e.preventDefault(); ask(q); }}>
        <label htmlFor="guide-ask" className="sr-only">{g.askLabel}</label>
        <input id="guide-ask" value={listen.listening ? listen.heard : q} readOnly={listen.listening} onChange={(e) => { setQ(e.target.value); setUnsure(false); }}
          placeholder={listen.listening ? g.listening : g.askPlaceholder} maxLength={160} autoComplete="off" className={`${fieldClass} flex-1`} />
        <Button variant="icon" icon={listen.listening ? Square : Mic} aria-label={listen.listening ? g.talkStop : g.talk} onClick={listen.listening ? listen.stop : listen.start}
          data-state={listen.listening ? "listening" : "off"} className={listen.listening ? "border-ok! bg-ok-soft! text-ok!" : undefined} />
        <Button type="submit" variant="primary" disabled={!q.trim() || listen.listening}>{g.askButton}</Button>
      </form>
      {unsure || listen.note ? <p role="status" className="mt-2 text-sm text-porphyry">{unsure ? g.notSure : listen.note}</p> : null}

      <ul className="mt-4 flex flex-col gap-2" aria-label={g.tasks}>
        {TASK_ORDER.map((k) => (
          <li key={k}>
            <button type="button" onClick={() => runTask(k)} className="w-full cursor-pointer rounded-lg border border-line bg-raised px-3 py-2.5 text-left transition-colors duration-150 hover:border-muted hover:bg-stone active:bg-stone-2">
              <b className="block text-[0.9375rem] text-ink">{g.task[k].name}</b>
              <span className="text-sm text-muted">{g.task[k].blurb}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------- The overlay: hand, ring and caption, running one task step by step ---------- */
const visible = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)].find((el) => el.getClientRects().length > 0 && el.getBoundingClientRect().width > 0) ?? null;
const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
type Pt = { x: number; y: number };
type Ring = { left: number; top: number; width: number; height: number };
/** Where the fingertip goes: the middle of a small control, or just inside the top left of a big panel. */
const aim = (r: DOMRect): Pt => (r.width > 260 || r.height > 140 ? { x: r.left + 56, y: r.top + 26 } : { x: r.left + r.width / 2, y: r.top + r.height / 2 });
const HAND = 36;

export function GuideOverlay() {
  const s = useGuide();
  const desk = useDesk();
  const tour = useTour();
  const path = usePathname();
  const router = useRouter();
  const voice = useVoice();
  const card = useRef<HTMLDivElement>(null);
  const [hand, setHand] = useState<Pt | null>(null);
  const [ring, setRing] = useState<Ring | null>(null);
  const [cardPos, setCardPos] = useState<{ left: number; top?: number; bottom?: number } | null>(null);
  const [tap, setTap] = useState(0);
  // Keyed by run, task and step, so a new step (or a rerun of the same task) always starts unplaced, with no reset.
  const [placedAt, setPlacedAt] = useState<string | null>(null);
  const [missingAt, setMissingAt] = useState<string | null>(null);
  const [aimAt, setAimAt] = useState<string | null>(null);
  const [drawer, setDrawer] = useState<HTMLDialogElement | null>(null);
  const target = useRef<HTMLElement | null>(null);
  const heard = useRef(false);
  const reached = useRef<string | null>(null);
  const acted = useRef<string | null>(null);
  const pend = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const deskRef = useRef(desk);
  const voiceRef = useRef(voice);
  useEffect(() => { deskRef.current = desk; voiceRef.current = voice; });

  const task = s.task ? GUIDE_TASKS[s.task] : null;
  const steps = task?.steps ?? [];
  const k = Math.min(s.k, Math.max(0, steps.length - 1));
  const step = task ? steps[k] : null;
  const last = k === steps.length - 1;
  const stepId = task && step ? `${s.run}:${task.key}:${k}` : null;
  const placed = !!stepId && placedAt === stepId;
  const missing = !!stepId && missingAt === stepId;
  const aimed = !!stepId && aimAt === stepId;

  /** Ends the task: stop talking, close a card the guide opened (so the picker is usable), and put focus back. */
  const finish = useCallback((note: string | null) => {
    clearTimeout(pend.current);
    voiceRef.current.stop();
    if (deskRef.current.openId) deskRef.current.openItem(null);
    endTask(note);
    if (!note) requestAnimationFrame(() => visible('[data-guide-switch] [role="switch"]')?.focus({ preventScroll: true }));
  }, []);
  const go = useCallback((n: number) => { clearTimeout(pend.current); voiceRef.current.stop(); emit({ k: n, talking: false }); }, []);
  const advanceRef = useRef<() => void>(() => {});
  useEffect(() => {
    advanceRef.current = () => {
      if (!task) return;
      if (k < steps.length - 1) go(k + 1);
      else { finish(g.finished); if (state.voice) voiceRef.current.speak(g.finished); }
    };
  });
  const advance = useCallback(() => advanceRef.current(), []);

  // A new run closes an open card first: a card drawer makes the rest of the page inert.
  useEffect(() => { if (state.task && state.k === 0 && deskRef.current.openId) deskRef.current.openItem(null); }, [s.run]);
  // The tour and the guide never run together: starting the tour ends a guided task.
  useEffect(() => { if (tour.on && state.task) finish(null); }, [tour.on, finish]);
  // The switch turning off stops the voice (ending a task stops it in finish, so the closing line can still play).
  const stopVoice = voice.stop;
  useEffect(() => { if (!s.on) stopVoice(); }, [s.on, stopVoice]);
  useEffect(() => { emit({ talking: voice.state !== "idle" && !!s.task }); }, [voice.state, s.task]);
  // While a card drawer is open the page behind it is inert, so the overlay renders inside that dialog.
  useEffect(() => {
    const f = requestAnimationFrame(() => setDrawer(desk.openId ? document.querySelector<HTMLDialogElement>("dialog.drawer[open]") : null));
    return () => cancelAnimationFrame(f);
  }, [desk.openId]);
  useEffect(() => () => clearTimeout(pend.current), [stepId]);

  const place = useCallback((el: HTMLElement | null) => {
    const W = window.innerWidth, H = window.innerHeight;
    const cw = card.current?.offsetWidth ?? 380, ch = card.current?.offsetHeight ?? 240;
    const wide = W >= 861;
    if (!el) { setRing(null); setCardPos(wide ? { left: W - cw - 24, bottom: 24 } : { left: 12, bottom: 12 }); return; }
    const r = el.getBoundingClientRect(), pad = 6;
    setRing({ left: r.left - pad, top: r.top - pad, width: r.width + pad * 2, height: r.height + pad * 2 });
    setHand(aim(r));
    if (!wide) { setCardPos({ left: 12, bottom: 12 }); return; }
    let x = r.right + 20, y = Math.max(r.top, 12);
    if (x + cw > W - 12) {
      if (r.left - cw - 20 >= 12) x = r.left - cw - 20;
      else { x = Math.max(12, Math.min(W - cw - 12, r.left)); y = r.bottom + 18; if (y + ch > H - 12) y = r.top - ch - 18; if (y < 12) { x = W - cw - 16; y = H - ch - 16; } }
    }
    setCardPos({ left: x, top: Math.max(12, Math.min(H - ch - 12, y)) });
  }, []);

  /** The only things the guide does by itself. Each changes the screen, never the desk's data. */
  const act = useCallback((el: HTMLElement | null, id: string, a: GuideStepAct) => {
    acted.current = id;
    setTap((t) => t + 1);
    if (a === "openCard" && el?.matches('[data-guide="card-open"]')) el.click();
    else if (a === "closeCard") deskRef.current.openItem(null);
    else if (a === "full") setView("full");
  }, []);

  // Run the step: walk to its page by tapping the nav link, find the target, point at it, speak, and do a safe action.
  useEffect(() => {
    heard.current = false; target.current = null;
    if (!s.on || !step || !stepId) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const wait = (ms: number, f: () => void) => { timers.push(setTimeout(f, reduced() ? 0 : ms)); };
    let frame = 0, tries = 0, alive = true;
    const cleanup = () => { alive = false; cancelAnimationFrame(frame); timers.forEach(clearTimeout); };
    if (path !== step.path) {
      // Left the step's page by their own click: the person has taken over, so the guide steps back instead of pulling them.
      if (reached.current === stepId) { reached.current = null; wait(0, () => finish(null)); return cleanup; }
      // Otherwise the hand goes to the page link and taps it, so the person sees how to get there.
      const link = visible(`[data-tour="nav"] a[href="${step.path}"]`);
      wait(0, () => {
        setAimAt(stepId);
        if (link) { const r = link.getBoundingClientRect(); setHand(aim(r)); setRing({ left: r.left - 4, top: r.top - 4, width: r.width + 8, height: r.height + 8 }); }
      });
      wait(700, () => { setTap((t) => t + 1); wait(260, () => { if (alive) router.push(step.path); }); });
      return cleanup;
    }
    reached.current = stepId;
    const find = () => {
      const el = visible(step.target);
      if (!el && tries++ < 150) { frame = requestAnimationFrame(find); return; }
      target.current = el;
      if (el) {
        const behavior = reduced() ? "auto" : "smooth";
        if (window.innerWidth >= 861) el.scrollIntoView({ block: "center", behavior });
        else window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - 24), behavior });
      } else setMissingAt(stepId);
      // Let a smooth scroll settle before measuring, then show the card, focus Next and talk.
      wait(el ? 380 : 0, () => {
        if (!alive) return;
        place(el); setPlacedAt(stepId); setAimAt(stepId);
        frame = requestAnimationFrame(() => card.current?.querySelector<HTMLButtonElement>("[data-guide-next]")?.focus({ preventScroll: true }));
        if (state.voice && !state.paused) voiceRef.current.speak(step.say);
        if (step.kind === "do" && step.act && el) wait(900, () => { if (alive && !state.paused) act(el, stepId, step.act!); });
      });
    };
    frame = requestAnimationFrame(find);
    const follow = () => { if (target.current?.isConnected) place(target.current); };
    window.addEventListener("scroll", follow, { passive: true });
    window.addEventListener("resize", follow);
    return () => { cleanup(); window.removeEventListener("scroll", follow); window.removeEventListener("resize", follow); };
    // The step runs once per step id and page; place, act and finish are stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.on, stepId, path]);

  // A "yours" step moves on once, shortly after the person clicks the thing the hand points at.
  useEffect(() => {
    if (!placed || !step || step.kind !== "yours" || !target.current) return;
    const el = target.current;
    const clicked = () => { clearTimeout(pend.current); pend.current = setTimeout(advance, 700); };
    el.addEventListener("click", clicked, { once: true });
    return () => el.removeEventListener("click", clicked);
  }, [placed, step, advance]);

  // Autoplay: after the voice finishes (or a reading pause when the voice is off), go to the next step.
  // A "yours" step never moves on by itself, the last step waits for Done so there is time to look around, and Pause
  // stops everything.
  useEffect(() => { if (voice.state !== "idle") heard.current = true; }, [voice.state]);
  useEffect(() => {
    if (!placed || !step || s.paused || step.kind === "yours" || last) return;
    const read = Math.max(3200, Math.min(8000, step.say.length * 62));
    const ms = !s.voice ? read : voice.state !== "idle" ? null : heard.current ? 900 : read + 1500;
    if (ms === null) return;
    const t = setTimeout(advance, reduced() ? Math.max(ms, 2500) : ms);
    return () => clearTimeout(t);
  }, [placed, step, last, s.paused, s.voice, voice.state, advance]);

  // Keys, like the tour: Escape ends the task (unless a dialog wants it), arrows step. Typing, radio groups, tab lists
  // and any other open dialog keep their keys.
  useEffect(() => {
    if (!s.task) return;
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.closest('[role="radiogroup"],[role="tablist"]'))) return;
      const open = document.querySelector("dialog[open]");
      if (e.key === "Escape") { if (!open) finish(null); return; }
      if (open && !(card.current && open.contains(card.current))) return;
      if (e.key === "ArrowRight") advance();
      else if (e.key === "ArrowLeft" && k > 0) go(k - 1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [s.task, k, advance, go, finish]);

  if (!s.on || !task || !step || typeof document === "undefined") return null;
  const host = drawer && drawer.isConnected && drawer.open ? drawer : document.body;
  const words = g.task[task.key];
  const pausePlay = () => {
    if (!s.paused) { voice.stop(); emit({ paused: true }); return; }
    emit({ paused: false });
    if (s.voice) voice.speak(step.say);
    if (step.kind === "do" && step.act && stepId && acted.current !== stepId && target.current) act(target.current, stepId, step.act);
  };
  const toggleVoice = () => { if (s.voice) voice.stop(); emit({ voice: !s.voice }); };

  return createPortal(
    <>
      {ring && aimed ? <div aria-hidden className="pointer-events-none fixed z-[95] rounded-xl border-2 border-laurel motion-safe:transition-all motion-safe:duration-500" style={ring} /> : null}
      {hand && aimed ? (
        <div aria-hidden data-testid="guide-hand" className="pointer-events-none fixed z-[97] motion-safe:transition-[left,top] motion-safe:duration-700 motion-safe:ease-[cubic-bezier(.2,.8,.2,1)]"
          style={{ left: hand.x - HAND * 0.36, top: hand.y - HAND * 0.08 }}>
          {tap ? <span key={tap} className="guide-tap absolute left-[calc(36%-14px)] top-[calc(8%-14px)] size-7 rounded-full border-2 border-laurel" /> : null}
          <span key={`h${tap}`} className="guide-hand block text-ink"><Pointer size={HAND} strokeWidth={1.6} fill="var(--raised)" /></span>
        </div>
      ) : null}
      <div ref={card} role="dialog" aria-modal="false" aria-labelledby="guide-title" data-testid="guide-card"
        className="fixed z-[96] w-[min(380px,calc(100vw-24px))] rounded-xl border border-line bg-raised p-[18px] text-ink shadow-2"
        style={cardPos && placed ? cardPos : { left: 12, bottom: 12, visibility: "hidden" }}>
        <p className="flex flex-wrap items-center gap-2 text-[0.8125rem] font-semibold text-muted">
          <span>{words.name}</span><span aria-hidden>{g.sep}</span><span>{g.stepOf(k + 1, steps.length)}</span>
          {step.kind === "yours" ? <span className="rounded-[2px] border border-laurel bg-laurel-soft px-1.5 text-xs leading-5 text-laurel-ink">{g.yourTurn}</span> : null}
          {step.kind === "do" ? <span className="rounded-[2px] border border-ok bg-ok-soft px-1.5 text-xs leading-5 text-ok">{g.didIt}</span> : null}
        </p>
        <p id="guide-title" aria-live="polite" className="mt-2 text-[1.0625rem] leading-relaxed text-ink">{step.say}</p>
        {missing ? <p className="mt-2 text-sm text-muted">{g.missing}</p> : null}
        {s.note && k === 0 ? <p className="mt-2 text-sm text-ink-body">{s.note}</p> : null}
        <ol aria-label={g.progress} className="mt-3 flex gap-1.5">
          {steps.map((st, i) => (
            <li key={st.key} aria-current={i === k ? "step" : undefined} className={`h-1.5 rounded-full transition-all duration-300 ${i === k ? "w-6 bg-laurel" : i < k ? "w-1.5 bg-laurel/60" : "w-1.5 bg-line-strong"}`}>
              <span className="sr-only">{g.stepOf(i + 1, steps.length)}</span>
            </li>
          ))}
        </ol>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button size="sm" icon={s.paused ? Play : Pause} onClick={pausePlay} aria-pressed={s.paused}>{s.paused ? g.play : g.pause}</Button>
          <Button size="sm" icon={s.voice ? Volume2 : VolumeX} onClick={toggleVoice} aria-pressed={s.voice} data-state={s.voice ? "on" : "off"}>{`${g.voice}: ${s.voice ? g.voiceOn : g.voiceOff}`}</Button>
        </div>
        <div className="mt-3 flex items-center gap-2 border-t border-line pt-3">
          <button type="button" onClick={() => finish(null)} className="cursor-pointer text-sm font-semibold text-muted underline-offset-2 hover:text-ink hover:underline active:text-ink">{g.skip}</button>
          <span className="flex-1" />
          {k > 0 ? <Button size="sm" variant="icon" icon={ArrowLeft} aria-label={g.back} onClick={() => go(k - 1)} /> : null}
          <Button size="sm" variant="primary" data-guide-next onClick={advance}>{last ? g.done : g.next}{last ? null : <ArrowRight size={16} aria-hidden />}</Button>
        </div>
        {voice.note ? <p className="mt-2 text-xs text-muted">{voice.note}</p> : null}
      </div>
    </>,
    host,
  );
}
