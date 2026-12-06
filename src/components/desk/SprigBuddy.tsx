"use client";

// Sprig on watch: what Sprig daily's switch means. While it is on, Sprig sits at the top of every page (the buddy
// button beside the switch) and:
//   1. On a click, reads the page and lists what it can do for the person and what is theirs to do (src/lib/sprig/read.ts).
//   2. Steps in by itself when something happens: new proposals, a card going late, dates it can fill, stale work,
//      notes left unread, a quiet page with waiting work, or the person coming back (src/lib/sprig/triggers.ts).
// How far it goes on its own follows the AI help level (src/lib/sprig/autonomy.ts): screen moves only when asked,
// desk changes by itself only at Line up and only after a countdown with Stop, approvals never (it walks the person to
// the button). Sealed cards are out of every count, and every line is fixed copy with counts only.
// Visuals stay simple on purpose: the big Sprig redesign is a separate design pass.
import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { X } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import { useAgentic } from "@/components/desk/useAgentic";
import { useNow } from "@/components/desk/useNow";
import { useVoice } from "@/components/desk/useVoice";
import { useTour } from "@/components/desk/Tour";
import { Sprig } from "@/components/desk/Sprig";
import { closeGuidePicker, guideOn, openGuidePicker, runDay, runTask, setGuideQuiet, useGuide } from "@/components/desk/Guide";
import { actsAlone, HOLD_MS, sprigMay, type Verdict } from "@/lib/sprig/autonomy";
import { gate } from "@/lib/agentic/risk";
import { BLAST, readPage, sprigSnap, type SprigAct, type SprigSnap, type Suggestion } from "@/lib/sprig/read";
import { changeNudge, timeNudge, WATCH, type Nudge, type NudgeKind } from "@/lib/sprig/triggers";
import { planDay } from "@/lib/guide/day";
import { localDay } from "@/lib/guide/tasks";
import { actionable } from "@/lib/deadlines/suggest";
import { isMine } from "@/lib/people/mine";
import { Button } from "@/ui/kit";
import { sprig as c } from "@/ui/copy/sprig";
import { agentic as a } from "@/ui/copy/agentic";

/* ---------- One small store: the buddy button, the page read and the nudge share it ---------- */
type Hold = { act: SprigAct; until: number };
/** `at`: open the read just under the Sprig that was clicked (the greeting one), instead of above the corner. */
type State = { panel: boolean; nudge: Nudge | null; hold: Hold | null; said: string | null; at: { left: number; top: number } | null };
const SERVER: State = { panel: false, nudge: null, hold: null, said: null, at: null };
let state: State = SERVER;
const subs = new Set<() => void>();
const emit = (next: Partial<State>) => { state = { ...state, ...next }; subs.forEach((f) => f()); };
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const useSprig = () => useSyncExternalStore(subscribe, () => state, () => SERVER);

/** "Not now" keeps a kind of nudge quiet for the rest of the local day. */
const SNOOZE = "hrid-sprig-snooze";
const snoozed = (kind: NudgeKind, day: string) => {
  try { const s = JSON.parse(localStorage.getItem(SNOOZE) ?? "{}") as { day?: string; kinds?: string[] }; return s.day === day && !!s.kinds?.includes(kind); } catch { return false; }
};
const snooze = (kind: NudgeKind, day: string) => {
  try {
    const s = JSON.parse(localStorage.getItem(SNOOZE) ?? "{}") as { day?: string; kinds?: string[] };
    const kinds = s.day === day ? [...new Set([...(s.kinds ?? []), kind])] : [kind];
    localStorage.setItem(SNOOZE, JSON.stringify({ day, kinds }));
  } catch { /* blocked storage: quiet for this visit only */ }
};

/** Opens Sprig's page read (turning Sprig daily on first if it is off). */
export const openSprigRead = (from?: HTMLElement) => {
  if (!guideOn()) setGuideQuiet(true);
  closeGuidePicker();
  const r = from?.getBoundingClientRect();
  emit({ panel: true, nudge: null, hold: null, at: r ? { left: r.left, top: r.bottom + 14 } : null });
};

/* ---------- Sprig by the greeting on Today: big, animated, right after the person's name (Mo's mockup) ---------- */
// Only while Sprig daily is on: the switch is how the person decides when Sprig is there. No box around it, just Sprig,
// large enough to see what it is; a small label shows on hover or focus. A click opens the page read under it.
export function GreetingSprig() {
  const s = useSprig();
  const g = useGuide();
  if (!g.on) return null;
  return (
    <button type="button" data-sprig-daily aria-expanded={s.panel} aria-label={s.nudge ? `${c.buddy}. ${c.badge(1)}` : c.buddy} title={c.buddyHint}
      onClick={(e) => { if (state.panel) emit({ panel: false }); else openSprigRead(e.currentTarget); }}
      className="group relative inline-grid cursor-pointer place-items-center rounded-xl p-1 transition-colors duration-150 hover:bg-laurel-soft focus-visible:bg-laurel-soft active:bg-stone-2">
      <Sprig size={120} mood={g.talking ? "talking" : "idle"} className="sprig-greet" />
      <span className="pointer-events-none absolute -bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-[2px] border border-laurel/60 bg-laurel-soft px-1.5 text-xs font-semibold leading-5 text-laurel-ink opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">{c.greetOn}</span>
      {s.nudge ? <span aria-hidden data-sprig-badge className="absolute right-1 top-1 grid size-5 place-items-center rounded-full border-2 border-raised bg-porphyry text-[0.6875rem] font-bold text-white">1</span> : null}
    </button>
  );
}

/* ---------- The buddy: Sprig in the bottom right corner of every page while Sprig daily is on ---------- */
// Big enough to know what it is at a glance, out of the way of the page. It steps aside while the Tour or a guided
// walk runs (Sprig is presenting there already). On phones it sits higher, clear of the Undo bar.
function SprigBuddyButton({ open, nudge, talking }: { open: boolean; nudge: boolean; talking: boolean }) {
  return (
    <button type="button" data-sprig-buddy aria-expanded={open} aria-label={nudge ? `${c.buddy}. ${c.badge(1)}` : c.buddy} title={c.buddyHint}
      onClick={() => { if (state.panel) emit({ panel: false }); else { closeGuidePicker(); emit({ panel: true, nudge: null, hold: null, at: null }); } }}
      className="fixed bottom-20 right-3 z-[85] flex cursor-pointer items-center gap-2 rounded-xl border border-laurel/60 bg-raised p-1.5 shadow-2 transition-colors duration-150 hover:border-laurel hover:bg-laurel-soft active:bg-stone-2 sm:bottom-5 sm:right-5 sm:pr-4">
      <span className="relative inline-grid size-14 place-items-center rounded-lg bg-laurel-soft">
        <Sprig size={52} mood={talking ? "talking" : "idle"} />
        {nudge ? <span aria-hidden data-sprig-badge className="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full border-2 border-raised bg-porphyry text-[0.6875rem] font-bold text-white">1</span> : null}
      </span>
      <span className="hidden text-left sm:block">
        <b className="block font-display text-base leading-tight text-ink">{c.name}</b>
        <span className="text-xs font-semibold text-laurel-ink">{c.watching}</span>
      </span>
    </button>
  );
}

const verdictTone: Record<Verdict, string> = {
  do: "border-line text-muted",
  hold: "border-ai-mark bg-ai text-ai-ink",
  ask: "border-line text-muted",
  no: "border-line text-muted",
};

/* ---------- The watcher, the page read and the nudge ---------- */
export function SprigWatch() {
  const s = useSprig();
  const g = useGuide();
  const tour = useTour();
  const desk = useDesk();
  const { level } = useAgentic();
  const path = usePathname();
  const router = useRouter();
  const voice = useVoice();
  const now = useNow();
  const today = now ? localDay(now) : null;

  const picks = useMemo(() => today ? planDay({ proposals: desk.proposals.length, items: desk.items, mine: (o) => isMine(o, desk.myNames), today }) : [], [today, desk.proposals.length, desk.items, desk.myNames]);
  // Sealed proposals stay out of Sprig's counts, like sealed cards.
  const openProposals = useMemo(() => desk.proposals.filter((p) => p.data.sensitivity.level !== "sealed").length, [desk.proposals]);
  const snap: SprigSnap | null = useMemo(() => !today || !desk.loaded ? null : sprigSnap({
    proposals: openProposals, items: desk.items, plans: desk.plans.values(), notes: desk.meetings.some((m) => m.notes.trim() === desk.draft.notes.trim()) ? "" : desk.draft.notes, today, now: now ? now.getTime() : 0,
    lastChange: (id) => desk.lastEvent[id]?.at, picks: picks.length,
  }), [now, today, desk.loaded, openProposals, desk.items, desk.plans, desk.draft.notes, desk.meetings, desk.lastEvent, picks.length]);
  const read = useMemo(() => snap ? readPage(path, snap) : [], [path, snap]);

  /** Runs one thing Sprig can do. Desk changes go through the desk's own calls, so history and Undo come with them. */
  const run = useCallback(async (act: SprigAct) => {
    emit({ panel: false, nudge: null, hold: null, said: null });
    const d = desk;
    if (act === "walkDay") runDay(picks);
    else if (act === "approveWalk") runTask("approve");
    else if (act === "goIntake") router.push("/intake");
    else if (act === "goWork") router.push("/work");
    else if (act === "showLate" || act === "showNoOwner" || act === "showStale") {
      d.setWorkFilter(act === "showLate" ? "overdue" : act === "showNoOwner" ? "noOwner" : "inProgress");
      router.push("/work");
    } else if (act === "sample") { d.loadSample(); router.push("/intake"); }
    else if (act === "fillDates") {
      const byId = new Map(d.items.map((i) => [i.id, i]));
      const list = actionable(d.plans).flatMap((p) => {
        const i = byId.get(p.itemId);
        return p.reason === "noDate" && i && !i.sealed && i.status !== "done" && !i.dueDate ? [{ item: i, date: p.suggest }] : [];
      });
      if (list.length && await d.setDues(list)) emit({ said: c.did.fillDates(list.length) });
    } else if (act === "readNotes") {
      if (path !== "/intake") router.push("/intake");
      emit({ said: (await d.readNotes()) ? (gate(level, "medium") === "auto" ? c.did.readNotesAuto : c.did.readNotes) : c.did.readFailed });
    }
  }, [desk, picks, router, path, level]);

  // Watching: a change on the desk, time passing, or the person coming back can bring up one nudge.
  const prev = useRef<SprigSnap | null>(null);
  const lastNudge = useRef(0);
  const lastInput = useRef(0);
  const hiddenAt = useRef<number | null>(null);
  const away = useRef(0);
  const ctx = useRef({ g, tour, desk, level, today, snap, path, s });
  useEffect(() => { ctx.current = { g, tour, desk, level, today, snap, path, s }; });

  const offer = useCallback((n: Nudge) => {
    const x = ctx.current;
    const t = Date.now();
    // Quiet while anything else is in front of the person, and never two nudges close together.
    if (!x.g.on || x.tour.on || x.g.task || x.g.picker || x.desk.openId || x.s.panel || x.s.nudge || x.s.hold || !x.today) return false;
    if (t - lastNudge.current < WATCH.gap || snoozed(n.kind, x.today)) return false;
    lastNudge.current = t;
    const v = sprigMay(x.level, BLAST[n.act]);
    // Only desk changes Sprig may make alone start on their own, and always after a hold. Screen moves wait for a tap:
    // Sprig never pulls the person to another page uninvited.
    // Nudges that come from the person going quiet (idle, back) never start anything: nobody may be watching the Stop.
    const holds = actsAlone(v) && BLAST[n.act] !== "screen" && n.kind !== "idle" && n.kind !== "back";
    emit({ nudge: n, said: null, hold: holds ? { act: n.act, until: t + HOLD_MS } : null });
    return true;
  }, []);

  // A change that could not show yet (something else was in front) waits for the next quiet moment, newest wins.
  const pending = useRef<Nudge | null>(null);
  useEffect(() => {
    if (!snap) return;
    if (!g.on) { prev.current = snap; pending.current = null; return; }
    const n = changeNudge(prev.current, snap);
    prev.current = snap;
    // New proposals on Intake are already in view there: no need to point at them.
    if (n && !(n.kind === "arrivals" && path === "/intake") && !offer(n)) pending.current = n;
  }, [snap, offer, path, g.on]);

  useEffect(() => {
    if (!g.on) { emit({ panel: false, nudge: null, hold: null }); return; }
    lastInput.current = Date.now();
    const input = () => { lastInput.current = Date.now(); };
    const vis = () => {
      if (document.hidden) hiddenAt.current = Date.now();
      else if (hiddenAt.current) { away.current = Date.now() - hiddenAt.current; hiddenAt.current = null; }
    };
    window.addEventListener("pointerdown", input, { passive: true });
    window.addEventListener("keydown", input);
    document.addEventListener("visibilitychange", vis);
    const tick = setInterval(() => {
      const x = ctx.current;
      if (!x.snap || document.hidden) return;
      if (pending.current && x.path !== "/intake" && offer(pending.current)) { pending.current = null; return; }
      const idleMs = Date.now() - lastInput.current;
      const n = timeNudge({ path: x.path, snap: x.snap, idleMs, awayMs: Math.max(away.current, idleMs >= WATCH.away ? idleMs : 0) });
      if (n && offer(n)) { away.current = 0; lastInput.current = Date.now(); }
    }, 5000);
    return () => { clearInterval(tick); window.removeEventListener("pointerdown", input); window.removeEventListener("keydown", input); document.removeEventListener("visibilitychange", vis); };
  }, [g.on, offer]);

  // A held action counts down, then runs unless the person pressed Stop.
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (!s.hold) return;
    const h = s.hold;
    const count = () => setLeft(Math.max(0, Math.ceil((h.until - Date.now()) / 1000)));
    count();
    const t = setInterval(count, 250);
    const go = setTimeout(() => {
      if (state.hold !== h) return;
      const x = ctx.current;
      // The level or the switch may have changed during the countdown, or the person left the tab: then nothing runs.
      if (!x.g.on || document.hidden || sprigMay(x.level, BLAST[h.act]) !== "hold") { emit({ nudge: null, hold: null }); return; }
      // One run per kind per day, so a failed read never loops into more model calls.
      if (state.nudge && x.today) snooze(state.nudge.kind, x.today);
      void run(h.act);
    }, Math.max(0, h.until - Date.now()));
    return () => { clearInterval(t); clearTimeout(go); };
  }, [s.hold, run]);

  // The tour, a guided task, today's list or an open card takes the front: the read and the nudge step back.
  useEffect(() => { if ((tour.on || g.task || g.picker) && (state.panel || state.nudge)) emit({ panel: false, nudge: null, hold: null }); }, [tour.on, g.task, g.picker]);
  // Moving to another page or opening a card cancels a countdown and puts the nudge away: Sprig never acts on a page
  // the person has left.
  useEffect(() => { if (state.nudge || state.hold) emit({ nudge: null, hold: null }); }, [path, desk.openId]);
  // A short "I did it" line clears itself.
  useEffect(() => { if (!s.said) return; const t = setTimeout(() => emit({ said: null }), 9000); return () => clearTimeout(t); }, [s.said]);
  // Opening the read says one fixed line, when the voice is on.
  const speak = voice.speak;
  useEffect(() => { if (s.panel && g.voice) speak(c.readSay(read.length)); /* once per open */ // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.panel]);
  useEffect(() => {
    if (!s.panel) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") emit({ panel: false }); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [s.panel]);

  if (!g.on) return null;
  // The read and the nudge open just above the corner Sprig, so it is clear who is talking.
  const box = "fixed inset-x-3 bottom-[152px] z-[90] max-h-[calc(100dvh-170px)] overflow-y-auto rounded-xl border border-line bg-raised p-4 shadow-2 sm:inset-x-auto sm:bottom-[100px] sm:right-5 sm:max-h-[calc(100dvh-120px)] sm:w-[400px]";
  // Sprig steps aside while it presents the Tour or walks a task: the overlay there is Sprig already.
  // On Today, Sprig already sits by the greeting, so the corner stays clear: one Sprig on screen at a time.
  const buddy = tour.on || g.task || path === "/" ? null : <SprigBuddyButton open={s.panel} nudge={!!s.nudge} talking={g.talking} />;
  const line = (x: Suggestion) => {
    if (x.key === "approve") return c.line.approve(x.n, gate(level, "medium") === "auto");
    const l = c.line[x.key as keyof typeof c.line];
    return typeof l === "function" ? (l as (n: number) => string)(x.n) : l;
  };

  if (s.panel) {
    const mine = read.filter((x) => x.by === "sprig"), yours = read.filter((x) => x.by === "you");
    const row = (x: Suggestion) => {
      const v: Verdict = x.by === "you" ? "no" : x.act ? sprigMay(level, BLAST[x.act]) : "no";
      return (
        <li key={x.key} data-sprig-read={x.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-line bg-raised px-3 py-2.5">
          <span className="min-w-0">
            <span className="block text-[0.9375rem] text-ink">{line(x)}</span>
            {x.by === "sprig" ? <span title={c.verdictHint[v]} data-verdict={v} className={`mt-1 inline-block rounded-[2px] border px-1.5 text-xs leading-5 ${verdictTone[v]}`}>{c.verdict[v]}</span> : null}
          </span>
          {x.act ? <Button size="sm" variant={x === read[0] ? "primary" : "quiet"} onClick={() => void run(x.act!)}>{c.button[x.act]}</Button> : null}
        </li>
      );
    };
    return (
      <>{buddy}
      <div role="dialog" aria-modal="false" aria-labelledby="sprig-read-title" data-testid="sprig-read"
        className={s.at ? `${box} sm:bottom-auto sm:left-[var(--at-l)] sm:right-auto sm:top-[var(--at-t)] sm:max-h-[calc(100dvh-var(--at-t)-16px)]` : box}
        style={s.at ? ({ "--at-l": `${Math.round(s.at.left)}px`, "--at-t": `${Math.round(s.at.top)}px` } as React.CSSProperties) : undefined}>
        <div className="grid grid-cols-[48px_minmax(0,1fr)_auto] items-start gap-3">
          <Sprig size={48} step="read" mood={g.talking ? "talking" : "idle"} />
          <div className="min-w-0">
            <h2 id="sprig-read-title" className="font-display text-xl font-bold text-ink">{c.readTitle}</h2>
            <p className="mt-0.5 text-sm text-ink-body">{read.length ? c.readBody : c.nothing}</p>
          </div>
          <Button variant="icon" size="sm" icon={X} aria-label={c.close} onClick={() => emit({ panel: false })} />
        </div>
        {mine.length ? <><h3 className="mt-4 text-sm font-semibold text-muted">{c.canDo}</h3><ul className="mt-2 flex flex-col gap-2">{mine.map(row)}</ul></> : null}
        {yours.length ? <><h3 className="mt-4 text-sm font-semibold text-muted">{c.yours}</h3><ul className="mt-2 flex flex-col gap-2">{yours.map(row)}</ul></> : null}
        <p className="mt-4 text-xs text-muted">{c.level(a.levels[level].name)} {c.rule}</p>
        <Button className="mt-3 w-full justify-center" onClick={() => { emit({ panel: false }); openGuidePicker(); }}>{c.dayList}</Button>
      </div>
      </>
    );
  }

  if (s.nudge || s.said) {
    const n = s.nudge;
    return (
      <>{buddy}
      <div role="status" aria-live="polite" data-testid="sprig-nudge" data-nudge={n?.kind ?? "said"} className={`${box} sm:w-[360px]`}>
        <div className="grid grid-cols-[40px_minmax(0,1fr)_auto] items-start gap-3">
          <Sprig size={40} step={n?.kind ?? "said"} />
          <p className="min-w-0 pt-1 text-[0.9375rem] text-ink">{n ? c.nudge[n.kind](n.n) : s.said}</p>
          <Button variant="icon" size="sm" icon={X} aria-label={c.close} onClick={() => { if (n && today) snooze(n.kind, today); emit({ nudge: null, hold: null, said: null }); }} />
        </div>
        {n ? (
          <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
            {s.hold ? (
              <>
                <span data-sprig-hold className="mr-auto rounded-[2px] border border-ai-mark bg-ai px-1.5 text-xs leading-5 text-ai-ink">{c.holding(left)}</span>
                <Button size="sm" onClick={() => { if (today) snooze(n.kind, today); emit({ nudge: null, hold: null, said: c.did.stopped }); }}>{c.stop}</Button>
                <Button size="sm" variant="primary" onClick={() => void run(n.act)}>{c.doNow}</Button>
              </>
            ) : (
              <>
                <Button size="sm" title={c.notNowHint} onClick={() => { if (today) snooze(n.kind, today); emit({ nudge: null }); }}>{c.notNow}</Button>
                <Button size="sm" variant="primary" onClick={() => void run(n.act)}>{c.button[n.act]}</Button>
              </>
            )}
          </div>
        ) : null}
      </div>
      </>
    );
  }
  return buddy;
}
