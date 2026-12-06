"use client";

// Sprig at work (Mo, Dec 6: "Sprig pops up, does it for you"). A stop on Today's top card is not a link to a panel: pressed,
// Sprig comes up big, moves her hand to the work and does it while the person watches, narrating each step with a Stop.
// How far she goes follows the AI help level and the approval heat map (src/lib/sprig/stops.ts):
//   Auto     approves the routine proposals one card at a time and fills dates from project goals (with Undo). Sealed work,
//            work about one person, flagged or unclear cards, blanks and other apps' notes stay with the person, said plainly.
//   Fill in  reads everything and asks one confirm.
//   Suggest  walks the person to it and they press.
// Sealed proposals are never in her plan. Titles show on screen only (the person's own cards); nothing she speaks carries one.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { Check, Undo2, X } from "lucide-react";
import { useDesk, type Edits } from "@/components/desk/DeskProvider";
import { useAgentic } from "@/components/desk/useAgentic";
import { useNow } from "@/components/desk/useNow";
import { useVoice } from "@/components/desk/useVoice";
import { Presenter } from "@/components/desk/Presenter";
import { SprigHand } from "@/components/desk/SprigHand";
import { pointAt } from "@/components/desk/SprigStops";
import { runTask, useGuide } from "@/components/desk/Guide";
import { fillFor } from "@/lib/agentic/level";
import { actionable, goalFor } from "@/lib/deadlines/suggest";
import { proposalProject } from "@/lib/projects/summary";
import { gapsLeft, judgeProposal, stopMode, waitCounts, type StopKey, type Wait } from "@/lib/sprig/stops";
import { localDay } from "@/lib/guide/tasks";
import { Button } from "@/ui/kit";
import { sprigDo as c } from "@/ui/copy/sprigDo";

/* ---------- One small store: the top card's buttons start a run, the overlay shows it ---------- */
type Phase = "idle" | "hold" | "confirm" | "working" | "done";
type Mark = "done" | "yours";
type Confirm = { kind: "approve" | "dates"; ready: number; all: number };
type S = {
  req: { id: number; keys: StopKey[] } | null;
  stop: StopKey | null; phase: Phase; lines: string[]; k: number; n: number; said: string;
  left: { why: Wait; n: number }[]; extra: string[]; confirm: Confirm | null; canUndo: boolean;
  hand: { left: number; top: number } | null; marks: Partial<Record<StopKey, Mark>>; until: number;
};
const BLANK: S = { req: null, stop: null, phase: "idle", lines: [], k: 0, n: 0, said: "", left: [], extra: [], confirm: null, canUndo: false, hand: null, marks: {}, until: 0 };
let state: S = BLANK;
const subs = new Set<() => void>();
const emit = (next: Partial<S>) => { state = { ...state, ...next }; subs.forEach((f) => f()); };
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const useSprigDo = () => useSyncExternalStore(subscribe, () => state, () => BLANK);
/** Starts one stop, or each in turn. Pressing again while she works does nothing. */
export const startStops = (keys: StopKey[]) => { if (state.phase === "working" || state.phase === "confirm") return; emit({ req: { id: (state.req?.id ?? 0) + 1, keys } }); };
export const startStop = (key: StopKey) => startStops([key]);

let holdKeys: StopKey[] = [];
const rememberDay = () => { try { window.localStorage.setItem("hrid-sprig-do-day", localDay(new Date())); } catch { /* blocked storage */ } };
const startHeld = () => { const k = holdKeys; holdKeys = []; emit({ phase: "idle" }); startStops(k); };
let answer: ((yes: boolean) => void) | null = null;
let stopped = false;
let undoRun: (() => Promise<unknown> | void) | null = null;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const PACE = reduced() ? 0 : 1000;

/** Moves Sprig's hand to an element (its fingertip lands on it), scrolling it into view first. */
async function handTo(el: Element | null) {
  if (!el) return;
  el.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "center" });
  await sleep(reduced() ? 0 : 450);
  const r = el.getBoundingClientRect();
  emit({ hand: { left: r.left + Math.min(r.width * 0.7, r.width - 12), top: r.top + r.height / 2 } });
  await sleep(reduced() ? 0 : 500);
}

type SayKind = keyof typeof c.say;
const turns: Partial<Record<SayKind, number>> = {};
/** Says the next wording of a kind of line, after any line still being spoken (up to 8 s), so Sprig never cuts herself off. */
async function speakNext(get: () => { voice: boolean; talking: boolean; speak: (t: string) => unknown }, kind: SayKind) {
  if (!get().voice) return;
  const list = c.say[kind], i = turns[kind] ?? Math.floor(Math.random() * list.length);
  turns[kind] = i + 1;
  const t0 = Date.now();
  while (get().talking && Date.now() - t0 < 8000) await sleep(150);
  get().speak(list[i % list.length]);
}

export function SprigDo() {
  const s = useSprigDo();
  const desk = useDesk();
  const { level } = useAgentic();
  const now = useNow();
  const g = useGuide();
  const voice = useVoice();
  const path = usePathname();
  const today = now ? localDay(now) : null;
  const live = useRef({ desk, level, today, voice: g.voice, speak: voice.speak, talking: voice.state !== "idle" });
  useEffect(() => { live.current = { desk, level, today, voice: g.voice, speak: voice.speak, talking: voice.state !== "idle" }; });

  const line = useCallback((text: string) => emit({ lines: [...state.lines, text].slice(-6), said: text }), []);
  // Sprig never talks over herself: a new line waits for the one before it to finish (up to a few seconds), and each kind
  // of line rotates through its wordings so a run of stops does not repeat itself.
  const say = useCallback((kind: SayKind) => speakNext(() => live.current, kind), []);

  /** What the proposals would be approved with, and which of them are routine. Sealed ones are judged "sealed" and never touched. */
  const planProposals = useCallback((skipDemo = false) => {
    const { desk: d, level: lv, today: day } = live.current;
    const all = d.project === null ? d.proposals : d.proposals.filter((p) => proposalProject(p, d.meetings) === d.project);
    const meetingDate = new Map(d.meetings.map((m) => [m.id, m.meetingDate]));
    const ready: { p: (typeof all)[number]; edits: Edits | undefined }[] = [];
    const left: Wait[] = [];
    for (const p of all) {
      if (skipDemo && d.meetings.find((x) => x.id === p.meetingId)?.demo) continue;
      const f = day ? fillFor(p.data, { level: lv === "suggest" ? "fill" : lv, profiles: d.profiles, meetingDate: meetingDate.get(p.meetingId), today: day, goal: goalFor(d.goals, proposalProject(p, d.meetings)) }) : {};
      const owner = p.data.owner.name ?? f.owner?.name ?? "", due = p.data.due.date ?? f.due?.date ?? "";
      const m = d.meetings.find((x) => x.id === p.meetingId);
      // A press by the person stands for the level it asks for: the same routine list Auto would run.
      const v = judgeProposal("lineup", p.data, { owner, due, filled: !p.data.owner.name || !p.data.due.date, outside: !m || !!m.source || !!m.fromApp });
      if (!v.go) { left.push(v.why); continue; }
      const edits: Edits = {};
      if ((owner.trim() || null) !== p.data.owner.name) edits.ownerName = owner.trim() || null;
      if ((due || null) !== p.data.due.date) edits.dueDate = due || null;
      ready.push({ p, edits: Object.keys(edits).length ? edits : undefined });
    }
    return { all: all.length, ready, left };
  }, []);

  const doWaiting = useCallback(async (mode: ReturnType<typeof stopMode>) => {
    if (mode === "walk") { emit({ phase: "idle", stop: null }); runTask("approve"); return; }
    pointAt("waiting-title");
    await sleep(reduced() ? 0 : 500);
    const plan = planProposals();
    if (!plan.all) { emit({ phase: "done", said: c.say.nothing[0], marks: { ...state.marks, waiting: "done" } }); void say("nothing"); return; }
    const leftN = waitCounts(plan.left);
    if (!plan.ready.length) { emit({ phase: "done", left: leftN, said: c.noRoutine, marks: { ...state.marks, waiting: "yours" } }); return; }
    if (mode === "confirm") {
      emit({ phase: "confirm", confirm: { kind: "approve", ready: plan.ready.length, all: plan.all }, left: leftN, said: c.confirm.lead(plan.ready.length, plan.all) });
      void say("ready");
      const yes = await new Promise<boolean>((res) => { answer = res; });
      answer = null;
      if (!yes) { emit({ phase: "idle", confirm: null, stop: null }); return; }
      emit({ phase: "working", confirm: null });
    }
    void say("start");
    line(c.routine(plan.ready.length, plan.all));
    line(c.noUndoYet);
    emit({ phase: "working", n: plan.ready.length, k: 0, left: leftN });
    let done = 0;
    for (const { p, edits } of plan.ready) {
      if (stopped) break;
      emit({ k: done + 1, said: c.approving(done + 1, plan.ready.length) });
      const panel = document.getElementById("waiting-title")?.closest("section");
      await handTo(panel?.querySelector("li button") ?? panel ?? null);
      if (stopped) break;
      // Presses the same Approve the person would, through the desk's own call (history, locks and the sealed checks apply).
      const ok = await live.current.desk.approve(p, edits);
      if (!ok) { line("Couldn't approve one. I stopped there."); break; }
      done++;
      line(c.approved(p.data.title));
      await sleep(PACE);
    }
    emit({ hand: null });
    const rest = plan.ready.length - done;
    if (stopped) { emit({ phase: "done", said: c.stopped, marks: { ...state.marks, waiting: "yours" } }); return; }
    emit({ phase: "done", said: c.doneApproved(done), left: leftN, marks: { ...state.marks, waiting: rest === 0 && !leftN.length ? "done" : "yours" } });
    void say("done");
  }, [line, planProposals, say]);

  const doGaps = useCallback(async (mode: ReturnType<typeof stopMode>) => {
    pointAt("needs-person-title");
    await sleep(reduced() ? 0 : 500);
    if (mode === "walk") { emit({ phase: "done", said: c.walk.gaps, marks: { ...state.marks, gaps: "yours" } }); return; }
    const { desk: d, today: day } = live.current;
    const byId = new Map(d.items.map((i) => [i.id, i]));
    const list = actionable(d.plans).flatMap((p) => {
      const i = byId.get(p.itemId);
      return p.reason === "noDate" && i && !i.sealed && i.status !== "done" && !i.dueDate ? [{ item: i, date: p.suggest }] : [];
    });
    if (list.length && mode === "confirm") {
      emit({ phase: "confirm", confirm: { kind: "dates", ready: list.length, all: list.length }, said: c.confirm.dates(list.length) });
      void say("ready");
      const yes = await new Promise<boolean>((res) => { answer = res; });
      answer = null;
      if (!yes) { emit({ phase: "idle", confirm: null, stop: null }); return; }
      emit({ confirm: null });
    }
    emit({ phase: "working", n: list.length, k: 0, said: c.working.gaps });
    void say("gapsStart");
    await handTo(document.getElementById("needs-person-title")?.closest("section") ?? null);
    let set = 0;
    if (list.length && !stopped) {
      if (await d.setDues(list)) {
        set = list.length;
        await sleep(450);
        const back = live.current.desk.notice?.back;
        if (back) { undoRun = () => back.run(); emit({ canUndo: true }); }
        line(c.gaps.did(set));
      }
    } else if (!list.length) line(c.gaps.noDates);
    emit({ hand: null });
    const rest = gapsLeft(live.current.desk.items, day ?? "");
    const extra = [rest.noOwner ? c.gaps.noOwner(rest.noOwner) : "", rest.late ? c.gaps.late(rest.late) : ""].filter(Boolean);
    const clear = !extra.length;
    emit({ phase: "done", said: set ? c.gaps.did(set) : clear ? c.gaps.clear : c.gaps.noDates, extra, marks: { ...state.marks, gaps: clear ? "done" : "yours" } });
    void say("done");
  }, [line, say]);

  const doShow = useCallback(async (key: "followups" | "brief") => {
    const id = key === "followups" ? "followups-title" : "brief-title";
    pointAt(id);
    await sleep(reduced() ? 0 : 500);
    await handTo(document.getElementById(id)?.closest("section") ?? null);
    emit({ phase: "done", said: c.show[key], hand: null, marks: { ...state.marks, [key]: "yours" } });
    void say("looked");
  }, [say]);

  // A new request from the top card: run each stop in turn, so "do all" is the same code as one stop.
  const lastReq = useRef(0);
  useEffect(() => {
    const r = s.req;
    if (!r || r.id === lastReq.current || path !== "/") return;
    lastReq.current = r.id;
    void (async () => {
      const mode = stopMode(live.current.level);
      stopped = false; undoRun = null;
      for (let i = 0; i < r.keys.length && !stopped; i++) {
        const key = r.keys[i];
        emit({ stop: key, phase: "working", lines: [], k: 0, n: 0, said: c.title[key], left: [], extra: [], confirm: null, canUndo: false });
        try {
          if (key === "waiting") await doWaiting(mode);
          else if (key === "gaps") await doGaps(mode);
          else await doShow(key);
        } catch (e) { emit({ phase: "done", said: e instanceof Error ? e.message : String(e), hand: null }); }
        if (state.phase === "idle") break;
        if (i < r.keys.length - 1 && !stopped) await sleep(1800);
      }
    })();
  }, [s.req, path, doWaiting, doGaps, doShow]);

  // Sprig pops up on her own: Today opens at Auto with Sprig daily on and routine work waiting. She says so, counts down
  // (with Stop and "Do it now") and then does it. Once per day; Stop or Not now keeps her quiet until tomorrow. The demo
  // desk's own waiting proposals wait for the person (PR 191), so they never start this.
  const offered = useRef(false);
  useEffect(() => {
    const { today: day } = live.current;
    if (offered.current || !g.on || level !== "lineup" || path !== "/" || !desk.loaded || !day || state.phase !== "idle") return;
    let seen = "";
    try { seen = window.localStorage.getItem("hrid-sprig-do-day") ?? ""; } catch { /* blocked storage: offered once per load */ }
    if (seen === day) return;
    const keys: StopKey[] = [];
    if (planProposals(true).ready.length) keys.push("waiting");
    if (actionable(desk.plans).some((p) => p.reason === "noDate")) keys.push("gaps");
    if (!keys.length) return;
    offered.current = true;
    emit({ phase: "hold", stop: keys[0], req: state.req, until: Date.now() + 8000, said: c.day(keys.length), lines: [], left: [], extra: [], confirm: null });
    holdKeys = keys;
  }, [g.on, level, path, desk.loaded, desk.proposals.length, desk.plans, planProposals]);
  // The countdown ends in the run, unless she was stopped.
  useEffect(() => {
    if (s.phase !== "hold") return;
    const t = setTimeout(() => { if (state.phase === "hold") { rememberDay(); startHeld(); } }, Math.max(0, s.until - Date.now()));
    return () => clearTimeout(t);
  }, [s.phase, s.until]);

  // Esc stops her.
  useEffect(() => {
    if (s.phase === "idle") return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { if (state.phase === "hold") { rememberDay(); emit({ phase: "idle", stop: null }); } else if (state.phase === "working") stopped = true; else if (state.phase === "confirm") answer?.(false); else emit({ phase: "idle", stop: null }); } };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [s.phase]);

  if (s.phase === "idle" || !s.stop) return null;
  const working = s.phase === "working";
  const holding = s.phase === "hold";
  return (
    <>
      {s.hand ? (
        <div aria-hidden data-testid="sprig-do-hand" className="pointer-events-none fixed z-[97] motion-safe:transition-[left,top] motion-safe:duration-500 motion-safe:ease-out" style={{ left: s.hand.left - 20, top: s.hand.top - 4 }}>
          <SprigHand size={56} />
        </div>
      ) : null}
      <Presenter labelledBy="sprig-do-title" testId="sprig-do" z={96} talking={working} stepKey={`${s.stop}:${s.phase}`} style={{ right: 12, bottom: 12 }}>
        <p className="text-[0.8125rem] font-semibold text-muted">{c.label}</p>
        <h2 id="sprig-do-title" className="mt-0.5 font-display text-lg font-bold leading-snug text-ink">{holding ? c.dayTitle : c.title[s.stop]}</h2>
        <p aria-live="polite" data-testid="sprig-do-said" className="mt-1 text-[0.9375rem] leading-relaxed text-ink-body">{s.said}</p>
        {working && s.n > 0 ? (
          <div role="progressbar" aria-valuemin={0} aria-valuemax={s.n} aria-valuenow={s.k} aria-label={c.label} className="mt-2 h-2 overflow-hidden rounded-[2px] border border-laurel-ink bg-raised">
            <div className="h-full bg-laurel-ink motion-safe:transition-[width] motion-safe:duration-500" style={{ width: `${Math.round((s.k / s.n) * 100)}%` }} />
          </div>
        ) : null}
        {s.lines.length ? (
          <ul data-testid="sprig-do-log" className="mt-2 flex flex-col gap-1 text-sm text-ink-body">
            {s.lines.map((l, i) => <li key={`${i}:${l}`} className="flex items-start gap-1.5"><Check size={14} aria-hidden className="mt-1 shrink-0 text-ok" /><span>{l}</span></li>)}
          </ul>
        ) : null}
        {s.phase === "done" && (s.left.length || s.extra.length) ? (
          <ul data-testid="sprig-do-left" className="mt-2 flex flex-col gap-1 rounded-lg border border-line bg-raised px-3 py-2 text-sm text-ink-body">
            {s.left.map((x) => <li key={x.why}>{c.left(x.n, x.why)}</li>)}
            {s.extra.map((x) => <li key={x}>{x}</li>)}
          </ul>
        ) : null}
        <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
          {working ? <Button size="sm" data-sprig-do-stop onClick={() => { stopped = true; }}>{c.stop}</Button> : null}
          {holding ? (
            <>
              <HoldLeft until={s.until} />
              <Button size="sm" data-sprig-do-stop onClick={() => { rememberDay(); holdKeys = []; emit({ phase: "idle", stop: null }); }}>{c.stop}</Button>
              <Button size="sm" variant="primary" data-sprig-do-now onClick={() => { rememberDay(); startHeld(); }}>{c.doNow}</Button>
            </>
          ) : null}
          {s.phase === "confirm" && s.confirm ? (
            <>
              <Button size="sm" onClick={() => answer?.(false)}>{c.notNow}</Button>
              <Button size="sm" variant="primary" data-sprig-do-yes onClick={() => answer?.(true)}>{s.confirm.kind === "approve" ? c.confirm.yes(s.confirm.ready) : c.confirm.datesYes(s.confirm.ready)}</Button>
            </>
          ) : null}
          {s.phase === "done" ? (
            <>
              {s.canUndo ? <Button size="sm" icon={Undo2} data-sprig-do-undo title={c.gaps.undoHint} onClick={() => { const u = undoRun; undoRun = null; emit({ canUndo: false }); void u?.(); }}>{c.undo}</Button> : null}
              <Button size="sm" variant="primary" icon={X} data-sprig-do-close onClick={() => emit({ phase: "idle", stop: null, hand: null })}>{c.close}</Button>
            </>
          ) : null}
        </div>
      </Presenter>
    </>
  );
}

function HoldLeft({ until }: { until: number }) {
  const [left, setLeft] = useState(8);
  useEffect(() => {
    const count = () => setLeft(Math.max(0, Math.ceil((until - Date.now()) / 1000)));
    const t = setInterval(count, 250);
    queueMicrotask(count);
    return () => clearInterval(t);
  }, [until]);
  return <span data-sprig-do-hold className="mr-auto rounded-[2px] border border-ai-mark bg-ai px-1.5 text-xs leading-5 text-ai-ink">{c.holding(left)}</span>;
}
