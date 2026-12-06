"use client";

// Sprig daily (called Guide mode until Dec 5): Sprig brings up today's most important things for the signed-in person
// and walks through them with a pointing hand and a voice, getting as close to done as it safely can. Turned on and off
// with the switch at the top of the app. Today's list lives in src/lib/guide/day.ts and the task library in
// src/lib/guide/tasks.ts; this file runs them on the live screen. The Tour (Tour.tsx) is the separate, one time
// walkthrough of how the app works; both use the same Sprig character and voice.
//
// The human stays in charge. By itself the hand only makes safe screen moves (go to a page, show every panel, open a
// card, fill a sample, switch a view, ask the desk a question). For anything that changes the desk (approve, seal, read
// notes) it points and waits: the person clicks the real button, or taps "Press it for me" and the hand presses it. Then
// it waits for the change to land, walks to where it shows (the board, the proposal list) and rings it.
// Captions are fixed copy, never a card's words, and every spoken line still passes the sealed-work net in useVoice.
//
// Pacing: the hand travels first, the voice starts once it lands, and a step only moves on after the line has finished
// plus a short pause, so nothing talks over itself.
import { HelpTip } from "@/components/shell/HelpTip";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Hand, ListChecks, Mic, Pause, Play, Sparkles, Square, Volume2, VolumeX, X } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import { preloadVoice, useListen, useVoice } from "@/components/desk/useVoice";
import { useNow } from "@/components/desk/useNow";
import { stopTour, useTour } from "@/components/desk/Tour";
import { Presenter } from "@/components/desk/Presenter";
import { Sprig } from "@/components/desk/Sprig";
import { SprigHand } from "@/components/desk/SprigHand";
import { useAgentic } from "@/components/desk/useAgentic";
import { BANDS, gate, type Band, type Gate } from "@/lib/agentic/risk";
const isBand = (v: unknown): v is Band => typeof v === "string" && (BANDS as readonly string[]).includes(v);
import type { Level } from "@/lib/agentic/level";
import { agentic as agenticCopy } from "@/ui/copy/agentic";
import { WIDE, fitRing, placeCard } from "@/lib/presenter/place";
import { daySteps, daySeed, planDay, type DayPick } from "@/lib/guide/day";
import { isMine } from "@/lib/people/mine";
import { setView } from "@/components/shell/useView";
import { Button, fieldClass } from "@/ui/kit";
import { guide as g } from "@/ui/copy/guide";
import { CHANGED, GUIDE_TASKS, TASK_ORDER, asksNext, changedSelector, countDesk, findChange, localDay, nextTask, planTask, snapDesk, type ChangeHint, type Changed, type DeskSnap, type GuideStep, type SafeAction as GuideStepAct, type TaskKey } from "@/lib/guide/tasks";

/* ---------- A small store, so the switch, the picker and the overlay share one state without a context ---------- */
type RunKey = TaskKey | "day";
type State = { on: boolean; picker: boolean; task: RunKey | null; day: GuideStep[]; run: number; k: number; paused: boolean; voice: boolean; talking: boolean; note: string | null; changed: Changed | null; waiting: string | null };
const KEY = "hrid-guide";
const SERVER: State = { on: false, picker: false, task: null, day: [], run: 0, k: 0, paused: false, voice: true, talking: false, note: null, changed: null, waiting: null };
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

/** The tour closes the list so the two never stack. */
export const closeGuidePicker = () => { if (state.picker) emit({ picker: false }); };
/** For Sprig's page read: is the switch on, and turn it on without opening today's list over the read. */
export const guideOn = () => state.on;
export const setGuideQuiet = (on: boolean) => emit({ on, picker: false, note: null });
/** Sprig's page read opens today's list from its footer. */
export const openGuidePicker = () => { stopTour(); emit({ on: true, picker: true, note: null }); };
export const setGuide = (on: boolean) => emit(on ? { on, picker: true, note: null } : { on, picker: false, task: null, k: 0, paused: false, talking: false, changed: null, waiting: null });
export const runTask = (task: TaskKey, note: string | null = null) => { stopTour(); setView("full"); emit({ on: true, picker: false, task, run: state.run + 1, k: 0, paused: false, note, changed: null, waiting: null }); };
/** Today's walk: built from the list when it starts, so it points at the person's own cards by id. */
export const runDay = (picks: DayPick[], one = false) => { stopTour(); setView("full"); emit({ on: true, picker: false, task: "day", day: daySteps(picks, one, daySeed(localDay(new Date())) + state.run), run: state.run + 1, k: 0, paused: false, note: null, changed: null, waiting: null }); };
/** Sprig daily opens its list once on a person's first visit of each local day (only while the switch is on). */
const DAY_KEY = "hrid-sprig-daily-day";
const endTask = (note: string | null = null) => emit({ task: null, k: 0, paused: false, talking: false, picker: !!note, note, changed: null, waiting: null });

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
        <Sprig size={24} still mood={s.talking ? "talking" : "idle"} className={s.on ? "" : "opacity-60 grayscale"} />
        {g.switchLabel}
        <span aria-hidden className={`relative inline-block h-[22px] w-10 rounded-full border transition-colors duration-200 ${track}`}>
          <span className={`absolute top-[2px] size-4 rounded-full bg-raised shadow-1 transition-[left] duration-200 ${s.on ? "left-[20px]" : "left-[2px]"}`} />
        </span>
        <span aria-hidden className={`rounded-[2px] border px-1.5 text-xs leading-5 ${chip}`}>{word}</span>
      </button>
      <HelpTip tip="sprigDaily" />
      {s.on ? (
        <Button size="sm" icon={ListChecks} aria-expanded={s.picker} onClick={() => emit({ picker: !s.picker, note: null })} aria-label={g.tasksLabel} title={g.tasksHint}>
          <span className="hidden sm:inline">{g.tasks}</span>
        </Button>
      ) : null}
    </div>
  );
}

/** One line of today's list: kinds and counts only, never a card's words. */
const dayLine = (p: DayPick) => p.kind === "yes" ? g.day.pick.yes(p.n) : g.day.pick[p.kind];

/* ---------- The picker: today's list first, then ask in your own words, or pick a task ---------- */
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
  const today = now ? localDay(now) : null;
  const picks = useMemo(() => today ? planDay({ proposals: desk.proposals.length, items: desk.items, mine: (o) => isMine(o, desk.myNames), today }) : [], [today, desk.proposals.length, desk.items, desk.myNames]);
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

  // On arrival: the first visit of each local day opens today's list (only while Sprig daily is on, never mid-task).
  const tour = useTour();
  useEffect(() => {
    if (!s.on || !today) return;
    let last: string | null = null;
    try { last = localStorage.getItem(DAY_KEY); localStorage.setItem(DAY_KEY, today); } catch { /* blocked storage: no arrival list */ return; }
    // Seen today already, or switched on just now (the switch opens the list itself): nothing to do.
    if (last === today || last === null) return;
    // Never over a running task, the tour or an open card (the page behind a card is inert).
    if (!state.task && !state.picker && !tour.on && !desk.openId) emit({ picker: true, note: g.day.newDay });
  }, [s.on, today, tour.on, desk.openId]);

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
      <div className="grid grid-cols-[52px_minmax(0,1fr)_auto] items-start gap-3">
        <Sprig size={52} step={s.picker ? "open" : "closed"} />
        <div className="min-w-0">
          <h2 id="guide-picker-title" className="font-display text-xl font-bold text-ink">{g.pickerTitle}</h2>
          <p className="mt-0.5 text-sm text-ink-body">{s.note ?? g.pickerBody}</p>
        </div>
        <Button variant="icon" size="sm" icon={X} aria-label={g.close} onClick={() => emit({ picker: false })} />
      </div>

      <section aria-labelledby="sprig-day-title" data-testid="sprig-day" className="mt-4 rounded-xl border border-laurel/45 bg-laurel-soft p-3">
        <h3 id="sprig-day-title" className="text-sm font-semibold text-laurel-ink">{g.day.title}</h3>
        {picks.length ? (
          <>
            <ol className="mt-2 flex flex-col gap-1.5">
              {picks.map((p, i) => (
                <li key={`${p.kind}:${p.id ?? i}`}>
                  <button type="button" data-day-pick={p.kind} onClick={() => runDay([p], true)}
                    className="grid w-full cursor-pointer grid-cols-[22px_minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-line bg-raised px-2.5 py-2 text-left text-[0.9375rem] text-ink transition-colors duration-150 hover:border-muted hover:bg-stone active:bg-stone-2">
                    <span aria-hidden className="grid size-[22px] place-items-center rounded-[2px] border border-laurel/50 text-xs font-semibold text-laurel-ink">{i + 1}</span>
                    <span className="min-w-0">{dayLine(p)}</span>
                    <span className="text-xs font-semibold text-muted">{g.day.startOne}</span>
                  </button>
                </li>
              ))}
            </ol>
            <Button variant="primary" icon={Play} className="mt-3 w-full justify-center" data-guide-first data-day-start onClick={() => runDay(picks)}>{g.day.start}</Button>
          </>
        ) : (
          <>
            <p className="mt-1 text-sm text-ink-body">{g.day.none}</p>
            <button type="button" data-guide-first onClick={() => runTask(next.task, next.why)}
              className="mt-2 grid w-full cursor-pointer grid-cols-[32px_minmax(0,1fr)] items-center gap-2.5 rounded-lg border border-line bg-raised p-2.5 text-left transition-colors duration-150 hover:border-muted hover:bg-stone active:bg-stone-2">
              <span aria-hidden className="grid size-8 place-items-center rounded-lg border border-line text-laurel-ink"><Sparkles size={16} /></span>
              <span className="min-w-0"><b className="block text-sm text-ink">{g.nextTitle}</b><span className="text-sm text-ink-body">{next.why} {g.task[next.task].name}.</span></span>
            </button>
          </>
        )}
      </section>

      <form className="mt-4 flex gap-2" onSubmit={(e: FormEvent) => { e.preventDefault(); ask(q); }}>
        <label htmlFor="guide-ask" className="sr-only">{g.askLabel}</label>
        <input id="guide-ask" value={listen.listening ? listen.heard : q} readOnly={listen.listening} onChange={(e) => { setQ(e.target.value); setUnsure(false); }}
          placeholder={listen.listening ? g.listening : g.askPlaceholder} maxLength={160} autoComplete="off" className={`${fieldClass} flex-1`} />
        <Button variant="icon" icon={listen.listening ? Square : Mic} aria-label={listen.listening ? g.talkStop : g.talk} onClick={listen.listening ? listen.stop : listen.start}
          data-state={listen.listening ? "listening" : "off"} className={listen.listening ? "border-ok! bg-ok-soft! text-ok!" : undefined} />
        <Button type="submit" variant="primary" disabled={!q.trim() || listen.listening}>{g.askButton}</Button>
      </form>
      {unsure || listen.note ? <p role="status" className="mt-2 text-sm text-porphyry">{unsure ? g.notSure : listen.note}</p> : null}

      <h3 className="mt-4 text-sm font-semibold text-muted">{g.day.otherTasks}</h3>
      <ul className="mt-2 flex flex-col gap-2" aria-label={g.tasks}>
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
const HAND = 56;
/** The countdown before the hand presses a button the AI help level allows. It starts once Sprig has finished her
 * line (Mo, 2026-12-06: the press cut her off mid sentence), so it can be a little shorter than before. */
const AUTO_MS = 3000;
/** A breath between the end of a line and the countdown starting; and how long to wait for a voice that never starts. */
const AFTER_TALK = 500, VOICE_START_MAX = 3500;
/** Pacing, in ms. The hand's glide is 700 ms, so the voice waits for it to land; a finished line gets a pause before
 * the next step, long enough to look at what was shown. */
const PACE = { talkAfterLand: 650, afterLine: 2200, navAim: 900, navGo: 380, act: 1100, pressAfter: 450, moveAfterChange: 1200, waitMax: 45_000 };
/** Where a step points: the thing that just changed, else its fallback. */
const targetsOf = (step: GuideStep, changed: Changed | null): string[] =>
  step.target === CHANGED ? [changed ? changedSelector(changed) : "", step.fallback ?? ""].filter(Boolean) : [step.target, step.fallback ?? ""].filter(Boolean);
/** Types into a React-controlled field the way a person would, one letter at a time, then submits its form. */
function typeInto(el: HTMLInputElement, text: string, alive: () => boolean, done: () => void) {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  el.focus({ preventScroll: true });
  let n = 0;
  const tick = () => {
    if (!alive()) return;
    n += 1;
    set?.call(el, text.slice(0, n));
    el.dispatchEvent(new Event("input", { bubbles: true }));
    if (n < text.length) setTimeout(tick, reduced() ? 0 : 45);
    else setTimeout(() => { if (alive()) { el.form?.requestSubmit(); done(); } }, reduced() ? 0 : 350);
  };
  tick();
}

export function GuideOverlay() {
  const s = useGuide();
  const desk = useDesk();
  const tour = useTour();
  const path = usePathname();
  const router = useRouter();
  const voice = useVoice();
  const { level, setLevel } = useAgentic();
  const levelName = agenticCopy.levels[level].name;
  const card = useRef<HTMLDivElement>(null);
  const [hand, setHand] = useState<Pt | null>(null);
  const [ring, setRing] = useState<Ring | null>(null);
  const [cardPos, setCardPos] = useState<{ left: number; top: number } | null>(null);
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
  const [actedAt, setActedAt] = useState<string | null>(null);
  const [hit, setHit] = useState<{ id: string; changed: boolean } | null>(null);
  const snap = useRef<DeskSnap | null>(null);
  const hint = useRef<ChangeHint>({});
  const deadline = useRef(0);
  const spoke = useRef<string | null>(null);
  const pend = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const deskRef = useRef(desk);
  /** What the card says for this step at this level; the voice reads the same words. */
  const sayRef = useRef("");
  const voiceRef = useRef(voice);
  useEffect(() => { deskRef.current = desk; voiceRef.current = voice; });

  const task = s.task === "day" ? { key: "day" as const, steps: s.day } : s.task ? GUIDE_TASKS[s.task] : null;
  const steps = task?.steps ?? [];
  const k = Math.min(s.k, Math.max(0, steps.length - 1));
  const step = task ? steps[k] : null;
  const last = k === steps.length - 1;
  const stepId = task && step ? `${s.run}:${task.key}:${k}` : null;
  const placed = !!stepId && placedAt === stepId;
  const missing = !!stepId && missingAt === stepId;
  const aimed = !!stepId && aimAt === stepId;
  const waiting = !!stepId && s.waiting === stepId;
  // The ring gets a label when it shows the result of the person's action (or the desk's answer).
  // Only when the ring found the real result (never its fallback), so a label never sits on the wrong thing.
  const marked = !!step?.mark && hit?.id === stepId && hit.changed;

  /** Ends the task: stop talking, close a card the guide opened (so the picker is usable), and put focus back. */
  const finish = useCallback((note: string | null) => {
    clearTimeout(pend.current);
    voiceRef.current.stop();
    if (deskRef.current.openId) deskRef.current.openItem(null);
    endTask(note);
    if (!note) requestAnimationFrame(() => visible('[data-guide-switch] [role="switch"]')?.focus({ preventScroll: true }));
  }, []);
  const go = useCallback((n: number) => { clearTimeout(pend.current); voiceRef.current.stop(); emit({ k: n, talking: false, waiting: null }); }, []);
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
  // While the card sits over live progress (a running read), it fades so everyone can watch the bar move behind it,
  // then comes back to full once the run ends or the card moves off it.
  const [seeThrough, setSeeThrough] = useState(false);
  useEffect(() => {
    if (!s.task) return;
    const check = () => {
      const c = card.current?.getBoundingClientRect();
      const over = !!c && [...document.querySelectorAll<HTMLElement>('[data-run="running"]')].some((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.left < c.right && r.right > c.left && r.top < c.bottom && r.bottom > c.top;
      });
      setSeeThrough((v) => (v === over ? v : over));
    };
    const t = setInterval(check, 200);
    return () => { clearInterval(t); setSeeThrough(false); };
  }, [s.task]);

  const place = useCallback((el: HTMLElement | null) => {
    const W = window.innerWidth, H = window.innerHeight;
    const cw = card.current?.offsetWidth ?? 372, ch = card.current?.offsetHeight ?? 240;
    if (!el) { setRing(null); setCardPos(placeCard(null, cw, ch, W, H)); return; }
    const r = el.getBoundingClientRect(), pad = 6;
    const ring = fitRing({ left: r.left - pad, top: r.top - pad, width: r.width + pad * 2, height: r.height + pad * 2 }, ch, W, H);
    setRing(ring);
    setHand(aim(r));
    // The card never sits on the thing Sprig points at (src/lib/presenter/place.ts).
    setCardPos(placeCard(ring, cw, ch, W, H));
  }, []);

  /** The only things the guide does by itself. Each changes the screen, never the desk's data. */
  const act = useCallback((el: HTMLElement | null, id: string, a: GuideStepAct, alive: () => boolean = () => true) => {
    acted.current = id;
    setTap((t) => t + 1);
    const done = () => setActedAt(id);
    if (a === "openCard" && el?.matches('[data-guide="card-open"]')) el.click();
    else if (a === "sample" && el?.matches('[data-guide="sample"]')) el.click();
    else if (a === "mapView" && el?.matches('[data-guide="view-map"]')) el.click();
    else if (a === "askSample" && el instanceof HTMLInputElement && el.id === "ask-in") {
      // Asking stops any voice, so the guide finishes its own line first, then types.
      let n = 0;
      const when = () => { if (!alive()) return; if (voiceRef.current.state !== "idle" && n++ < 60) { setTimeout(when, 200); return; } typeInto(el, g.askSample, alive, done); };
      when();
      return;
    }
    else if (a === "closeCard") deskRef.current.openItem(null);
    else if (a === "full") setView("full");
    done();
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
      wait(PACE.navAim, () => { setTap((t) => t + 1); wait(PACE.navGo, () => { if (alive) router.push(step.path); }); });
      return cleanup;
    }
    reached.current = stepId;
    const sels = targetsOf(step, state.changed);
    const find = () => {
      // The first choice gets about a second to appear (a new card is still rendering); then the fallback is fine too.
      const pick = tries < 60 ? sels.slice(0, 1) : sels;
      let el: HTMLElement | null = null, n = 0;
      for (; n < pick.length && !el; n++) el = visible(pick[n]);
      // Cards only show on the Work board view: if another view hides them, switch back (a safe screen move).
      if (!el && tries === 30 && step.path === "/work" && !/view-|map/.test(step.target)) {
        const board = visible('[data-guide="view-board"][aria-pressed="false"]');
        if (board) { board.click(); setTap((t) => t + 1); }
      }
      if (!el && tries++ < 150) { frame = requestAnimationFrame(find); return; }
      target.current = el;
      setHit({ id: stepId, changed: !!el && n === 1 && (step.target !== CHANGED || !!state.changed) });
      if (el) {
        const behavior = reduced() ? "auto" : "smooth";
        if (window.innerWidth >= WIDE) el.scrollIntoView({ block: "center", behavior });
        else window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - 24), behavior });
      } else setMissingAt(stepId);
      // Let a smooth scroll settle before measuring, then show the card, focus Next and talk.
      wait(el ? 380 : 0, () => {
        if (!alive) return;
        place(el); setPlacedAt(stepId); setAimAt(stepId);
        // Focus stays on Next: a person pressing Enter through the steps must never land on "Press it for me".
        frame = requestAnimationFrame(() => card.current?.querySelector<HTMLButtonElement>("[data-guide-next]")?.focus({ preventScroll: true }));
        // The hand lands first, then the voice starts. Meanwhile the next line warms up, so it starts without a gap.
        wait(PACE.talkAfterLand, () => { if (alive && state.voice && !state.paused && spoke.current !== stepId) { spoke.current = stepId; voiceRef.current.speak(sayRef.current || step.say); } });
        const next = steps[k + 1]?.say ?? g.finished;
        if (state.voice) void preloadVoice(next);
        if (step.kind === "do" && step.act && el) wait(PACE.act, () => { if (alive && !state.paused) act(el, stepId, step.act!, () => alive); });
      });
    };
    frame = requestAnimationFrame(find);
    const follow = () => { if (target.current?.isConnected) place(target.current); };
    window.addEventListener("scroll", follow, { passive: true });
    window.addEventListener("resize", follow);
    // A card or target that changes size without a scroll (a longer line, a drawer opening) is placed again too.
    const sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => follow());
    if (sizes && card.current) sizes.observe(card.current);
    const watch = setInterval(() => { if (target.current && sizes) { sizes.observe(target.current); clearInterval(watch); } }, 200);
    // Something above the target can grow or shrink (the read's progress card ending, a new card arriving) and move it
    // with no scroll or resize event: watch where it sits and bring the ring, hand and card along.
    let at = "";
    const drift = setInterval(() => {
      const el = target.current;
      if (!el?.isConnected) return;
      const r = el.getBoundingClientRect(), now = `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}`;
      if (now !== at) { const first = at === ""; at = now; if (!first) follow(); }
    }, 150);
    return () => { cleanup(); clearInterval(watch); clearInterval(drift); sizes?.disconnect(); window.removeEventListener("scroll", follow); window.removeEventListener("resize", follow); };
    // The step runs once per step id and page; place, act and finish are stable, and steps follows stepId.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.on, stepId, path]);

  // A "yours" step moves on once the person clicks the thing the hand points at (or taps "Press it for me"). When it
  // waits for a change, it holds until the new proposal, card or seal lands, then the next step points at it.
  useEffect(() => {
    if (!placed || !step || step.kind !== "yours" || !target.current || !stepId) return;
    const el = target.current;
    const clicked = () => {
      clearTimeout(pend.current);
      if (step.after) {
        // Taken at the click (this listener runs before the app's own handler), keyed to what was pressed.
        snap.current = snapDesk(deskRef.current.proposals, deskRef.current.items);
        hint.current = { proposal: el.closest<HTMLElement>("[data-proposal]")?.dataset.proposal ?? null, item: el.closest<HTMLElement>("[data-item]")?.dataset.item ?? null };
        deadline.current = Date.now() + PACE.waitMax;
        emit({ waiting: stepId });
      }
      else pend.current = setTimeout(advance, 700);
    };
    el.addEventListener("click", clicked, { once: true });
    return () => el.removeEventListener("click", clicked);
  }, [placed, step, stepId, advance]);
  useEffect(() => {
    if (!waiting || !step?.after || !snap.current) return;
    const c = findChange(step.after, snap.current, desk.proposals, desk.items, hint.current);
    if (c) { emit({ changed: c }); clearTimeout(pend.current); pend.current = setTimeout(() => { emit({ waiting: null }); advance(); }, PACE.moveAfterChange); return; }
    // Nothing landed (a slow reader, a failed call): move on anyway, and the next step points at its fallback.
    const t = setTimeout(() => { emit({ waiting: null }); advance(); }, Math.max(0, deadline.current - Date.now()));
    return () => clearTimeout(t);
  }, [waiting, step, desk.proposals, desk.items, advance]);
  /** The hand presses the real button (the AI help level allows it here, after the countdown). */
  const pressForMe = () => {
    const el = target.current;
    if (!el || !stepId) return;
    voice.stop();
    setTap((t) => t + 1);
    clearTimeout(pend.current);
    pend.current = setTimeout(() => { if (el.isConnected) el.click(); }, reduced() ? 0 : PACE.pressAfter);
  };

  // How far the walk goes by itself follows AI help: the heat map's gate decides each "yours" step. At "auto" the hand
  // presses after a short countdown with Stop; otherwise the step is the person's, with a button to switch to Auto
  // when Auto would allow it. Sealing and sealed or one-person cards always wait for the person.
  const gateFor = useCallback((lvl: Level): Gate => {
    const el = target.current;
    if (!step || step.kind !== "yours" || !el) return "one";
    if (step.after === "proposals") return gate(lvl, "medium");
    if (step.after === "moved") return gate(lvl, "low");
    if (step.after === "items") {
      // Intake has already scored the card the same way its own hold does (filled owners and dates, other apps' notes,
      // a person's edits): read that, so the walk never calls a card "yours" that Intake would land by itself, or the
      // other way round. No score (a teammate's view, still loading) means it waits.
      const li = el.closest<HTMLElement>("[data-proposal]");
      const b = lvl === "lineup" ? li?.dataset.riskAuto : li?.dataset.risk;
      return isBand(b) ? gate(lvl, b) : "one";
    }
    return "one";
  }, [step]);
  /** The level allows this step by itself here (Auto, low or medium risk): the words say Sprig presses it, not the person. */
  const autoHere = placed && !missing && gateFor(level) === "auto";
  const mayNow = autoHere && !waiting;
  // The words follow the level too: a step Sprig presses at Auto never tells the person to press it, and a line about
  // what Auto does is only said at Auto (Mo, 2026-12-06: the walk asked him to press while he was already at Auto).
  // At Auto the Intake hold may already have put every complete, safe proposal on the board before the walk reaches
  // Approve: then there is nothing left to press, so Sprig says so and moves on instead of "Your turn, press Approve".
  const landedByAuto = !!step && step.kind === "yours" && step.after === "items" && level === "lineup"
    && (missing || (placed && !!target.current && !target.current.isConnected));
  const said = !step ? "" : landedByAuto ? g.auto.landed
    : step.sayAuto && (step.kind === "yours" ? autoHere : level === "lineup") ? step.sayAuto : step.say;
  useEffect(() => { sayRef.current = said; });
  const mayAtAuto = placed && !missing && gateFor("lineup") === "auto";
  const [stopped, setStopped] = useState<string | null>(null);
  const [left, setLeft] = useState(0);
  const autoRun = mayNow && stopped !== stepId && !s.paused;
  // Sprig finishes what she is saying before the countdown starts: the press stops the voice, so starting the clock while
  // she talks cut her off mid line. With the voice off (or a voice that never starts) a short reading pause stands in.
  const [quietAt, setQuietAt] = useState<string | null>(null);
  useEffect(() => {
    if (!autoRun || !stepId || quietAt === stepId) return;
    if (s.voice && voice.state !== "idle") return;
    const ms = !s.voice ? 1200 : heard.current ? AFTER_TALK : PACE.talkAfterLand + VOICE_START_MAX;
    const t = setTimeout(() => setQuietAt(stepId), reduced() ? 0 : ms);
    return () => clearTimeout(t);
  }, [autoRun, stepId, quietAt, s.voice, voice.state]);
  const counting = autoRun && quietAt === stepId;
  useEffect(() => {
    if (!counting) return;
    const until = Date.now() + (reduced() ? 1500 : AUTO_MS);
    const count = () => setLeft(Math.max(0, Math.ceil((until - Date.now()) / 1000)));
    count();
    const t = setInterval(count, 250);
    const go = setTimeout(() => pressForMe(), until - Date.now());
    return () => { clearInterval(t); clearTimeout(go); };
    // pressForMe reads the target ref; the countdown restarts only for a new step or a change of level.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [counting, stepId]);

  // Autoplay: after the voice finishes (or a reading pause when the voice is off), go to the next step.
  // A "yours" step never moves on by itself, the last step waits for Done so there is time to look around, and Pause
  // stops everything.
  useEffect(() => { if (voice.state !== "idle") heard.current = true; }, [voice.state]);
  useEffect(() => {
    if (!placed || !step || s.paused || (step.kind === "yours" && !landedByAuto) || last) return;
    if (step.kind === "do" && step.act && target.current && actedAt !== stepId) return; // let the hand finish its move first
    const read = Math.max(4000, Math.min(9000, step.say.length * 75));
    const ms = !s.voice ? read : voice.state !== "idle" ? null : heard.current ? PACE.afterLine : read + PACE.talkAfterLand + 1500;
    if (ms === null) return;
    const t = setTimeout(advance, reduced() ? Math.max(ms, 2500) : ms);
    return () => clearTimeout(t);
  }, [placed, step, stepId, last, s.paused, s.voice, voice.state, actedAt, advance, landedByAuto]);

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
  const taskName = task.key === "day" ? g.day.title : g.task[task.key].name;
  const pausePlay = () => {
    if (!s.paused) { voice.stop(); emit({ paused: true }); return; }
    emit({ paused: false });
    if (s.voice) { spoke.current = stepId; voice.speak(said); }
    if (step.kind === "do" && step.act && stepId && acted.current !== stepId && target.current) { const id = stepId; act(target.current, id, step.act, () => !!state.task && `${state.run}:${state.task}:${state.k}` === id); }
  };
  const toggleVoice = () => { if (s.voice) voice.stop(); emit({ voice: !s.voice }); };

  return createPortal(
    <>
      {ring && aimed ? (
        <div aria-hidden data-testid="guide-ring" data-marked={marked ? step.mark : undefined} className="pointer-events-none fixed z-[95] rounded-xl border-[3px] border-[#D9A11E] shadow-[0_0_0_4px_rgb(217_161_30/0.28),0_0_18px_rgb(217_161_30/0.45)] motion-safe:transition-all motion-safe:duration-500" style={ring}>
          {marked ? <span key={stepId} className="guide-flash absolute inset-0 rounded-[10px] bg-laurel-soft" /> : null}
          {marked ? <span className="absolute -top-3.5 left-2 rounded-[2px] border border-laurel bg-laurel-soft px-1.5 text-xs font-semibold leading-5 text-laurel-ink">{g.marks[step.mark!]}</span> : null}
        </div>
      ) : null}
      {hand && aimed ? (
        <div aria-hidden data-testid="guide-hand" className="pointer-events-none fixed z-[97] motion-safe:transition-[left,top] motion-safe:duration-700 motion-safe:ease-[cubic-bezier(.2,.8,.2,1)]"
          style={{ left: hand.x - HAND * 0.36, top: hand.y - HAND * 0.08 }}>
          {tap ? <span key={tap} className="guide-tap absolute left-[calc(36%-18px)] top-[calc(8%-18px)] size-9 rounded-full border-2 border-laurel" /> : null}
          <span key={`h${tap}`} className="guide-hand block"><SprigHand size={HAND} /></span>
        </div>
      ) : null}
      <Presenter ref={card} labelledBy="guide-title" testId="guide-card" z={96} talking={s.talking} stepKey={stepId ?? ""} seeThrough={seeThrough}
        style={cardPos && placed ? cardPos : { left: 12, bottom: 12, visibility: "hidden" }}>
        <p className="flex flex-wrap items-center gap-2 text-[0.8125rem] font-semibold text-muted">
          <span>{taskName}</span><span aria-hidden>{g.sep}</span><span data-testid="guide-step">{g.stepOf(k + 1, steps.length)}</span>
          {landedByAuto ? <span className="rounded-[2px] border border-ai-mark bg-ai px-1.5 text-xs leading-5 text-ai-ink">{g.auto.chip}</span>
            : step.kind === "yours" && autoRun ? <span className="rounded-[2px] border border-ai-mark bg-ai px-1.5 text-xs leading-5 text-ai-ink">{g.auto.chip}</span>
            : step.kind === "yours" ? <span className="rounded-[2px] border border-laurel bg-laurel-soft px-1.5 text-xs leading-5 text-laurel-ink">{g.yourTurn}</span> : null}
          {step.kind === "do" ? <span className="rounded-[2px] border border-ok bg-ok-soft px-1.5 text-xs leading-5 text-ok">{g.didIt}</span> : null}
        </p>
        <p id="guide-title" aria-live="polite" className="mt-1.5 text-[1rem] leading-relaxed text-ink" data-guide-landed={landedByAuto ? "" : undefined}>{said}</p>
        {missing && !landedByAuto ? <p className="mt-2 text-sm text-muted">{g.missing}</p> : null}
        {waiting ? <p role="status" className="mt-2 rounded-lg border border-laurel/40 bg-laurel-soft px-3 py-2 text-sm text-ink">{g.working}</p> : null}
        {step.kind === "yours" && step.offer && placed && !missing && !waiting && !landedByAuto ? (
          autoRun ? (
            <div data-guide-auto className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-ai-mark bg-ai px-3 py-2">
              <span className="min-w-0 flex-1 text-sm text-ai-ink" data-guide-auto-state={counting ? "count" : "talk"}>{counting ? g.auto.doing(left) : g.auto.afterTalk}</span>
              <Button size="sm" onClick={() => setStopped(stepId)}>{g.auto.stop}</Button>
            </div>
          ) : (
            <div data-guide-yours className="mt-3">
              <p className="text-sm text-ink-body" data-guide-why={autoHere ? (s.paused ? "paused" : "stopped") : mayAtAuto ? "switch" : "always"}>
                {autoHere ? (s.paused ? g.auto.paused : g.auto.stopped) : mayAtAuto ? g.auto.yours(levelName) : g.auto.always}
              </p>
              {mayAtAuto && level !== "lineup" ? <Button size="sm" icon={Hand} className="mt-2" data-guide-auto-switch onClick={() => { setStopped(null); setLevel("lineup"); }}>{g.auto.switch}</Button> : null}
            </div>
          )
        ) : null}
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
          <Button size="sm" variant={step.kind === "yours" && step.offer && !missing ? "quiet" : "primary"} data-guide-next onClick={advance}>{last ? g.done : g.next}{last ? null : <ArrowRight size={16} aria-hidden />}</Button>
        </div>
        {voice.note ? <p className="mt-2 text-xs text-muted">{voice.note}</p> : null}
      </Presenter>
    </>,
    host,
  );
}
