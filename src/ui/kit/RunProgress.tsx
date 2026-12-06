"use client";
// The one progress card for anything that runs longer than a blink: reading notes, checking sources, drafting a document,
// the desk agent's plan, sends and loads. Rules (DESIGN.md + Mo, Dec 6):
// - Determinate when the steps are known (step labels, a bar that fills as steps finish); honest indeterminate when not
//   (a glide plus the seconds so far). It creeps inside a running step so it never looks frozen, and never reads full
//   until the work says it is done (src/ui/kit/run.ts).
// - Done, failed and stopped are their own states, with words, never colour alone.
// - Emphasis is a tinted surface inside a full hairline. No one-sided bars. Motion only says something is working or
//   what changed, under 1 s per transition, and stands still under reduced motion (the words and seconds still move).
// - Accessible: role=progressbar with a value (or none when unknown) and a value text; one polite live region that speaks
//   step changes and the ending, never every second.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Check, CircleSlash, X } from "lucide-react";
import { progress as c } from "@/ui/copy/progress";
import { endRun, runSlow, runValue, seconds, startRun, stepRun, type RunState, type RunView } from "./run";

export type { RunState, RunView };

const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(" ");

const SURFACE: Record<RunState, string> = {
  running: "border-line bg-stone",
  done: "border-ok/40 bg-ok-soft",
  failed: "border-danger/40 bg-danger-soft",
  cancelled: "border-line bg-stone",
};
const FILL: Record<RunState, string> = { running: "bg-laurel", done: "bg-ok", failed: "bg-danger", cancelled: "bg-line-strong" };

/** Ticks while running so the seconds and the creep move; still once the run ends. */
function useTick(on: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [on]);
  return now;
}

export function RunProgress({ run, onCancel, onRetry, onDismiss, compact = false, testId, className }: {
  run: RunView;
  /** Shown only while running, and only where stopping is safe (nothing half saved). */
  onCancel?: () => void;
  onRetry?: () => void;
  onDismiss?: () => void;
  /** One line under a button: label, bar, seconds. No step list. */
  compact?: boolean;
  testId?: string;
  className?: string;
}) {
  const running = run.state === "running";
  const tick = useTick(running);
  const now = running ? Math.max(tick, run.startedAt) : run.endedAt ?? tick;
  const value = runValue(run, now);
  const secs = seconds(now - run.startedAt);
  const total = run.steps.length;
  const stepNo = Math.min(run.step + 1, Math.max(total, 1));
  const stepLabel = total ? run.steps[Math.min(run.step, total - 1)] : null;
  const slow = runSlow(run, now);
  const Icon = run.state === "done" ? Check : run.state === "failed" ? AlertTriangle : run.state === "cancelled" ? CircleSlash : null;

  // The live region speaks only when the step or the state changes (and the detail line), never the ticking seconds.
  const spoken = running
    ? [total ? `${c.stepOf(stepNo, total)}: ${stepLabel}` : run.label, run.note].filter(Boolean).join(". ")
    : run.state === "done" ? (run.note ?? c.doneIn(secs)) : run.state === "failed" ? (run.note ?? c.failed) : (run.note ?? c.cancelled);

  return (
    <div
      data-run={run.state}
      data-testid={testId}
      className={cx("rounded-lg border transition-colors duration-300", SURFACE[run.state], compact ? "px-3 py-2" : "p-3 sm:p-3.5", className)}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className={cx("flex min-w-0 flex-1 items-center gap-2 font-semibold text-ink", compact ? "text-sm" : "text-[0.9375rem]")}>
          {Icon ? (
            <span aria-hidden className={cx("grid size-5 shrink-0 place-items-center rounded-full motion-safe:animate-[run-pop_.32s_cubic-bezier(.2,.8,.2,1)_both]",
              run.state === "done" ? "bg-ok text-surface" : run.state === "failed" ? "bg-danger text-surface" : "bg-line-strong text-surface")}>
              <Icon size={12} strokeWidth={3} />
            </span>
          ) : <span aria-hidden className="run-dot size-2.5 shrink-0 rounded-full bg-laurel" />}
          <span className="min-w-0 truncate">{run.label}</span>
        </p>
        <span className="text-xs tabular-nums text-muted" data-run-elapsed>
          {running ? c.elapsed(secs) : run.state === "done" ? c.doneIn(secs) : null}
        </span>
        {running && onCancel ? (
          <button type="button" onClick={onCancel} disabled={run.cancelling}
            className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-line-strong bg-raised px-2.5 text-sm font-semibold text-ink transition-colors duration-150 hover:border-muted hover:bg-stone-2 active:bg-stone-2 disabled:cursor-default disabled:opacity-45">
            <X size={14} aria-hidden />{run.cancelling ? c.cancelling : c.cancel}
          </button>
        ) : null}
        {!running && onRetry && run.state !== "done" ? (
          <button type="button" onClick={onRetry} className="inline-flex min-h-8 cursor-pointer items-center rounded-lg border border-line-strong bg-raised px-2.5 text-sm font-semibold text-ink transition-colors duration-150 hover:border-muted hover:bg-stone-2 active:bg-stone-2">{c.retry}</button>
        ) : null}
        {!running && onDismiss ? (
          <button type="button" onClick={onDismiss} aria-label={c.dismiss} title={c.dismiss} className="grid size-8 cursor-pointer place-items-center rounded-lg border border-transparent text-muted transition-colors duration-150 hover:border-line hover:bg-stone-2 hover:text-ink">
            <X size={14} aria-hidden />
          </button>
        ) : null}
      </div>

      {/* The track. A value when one is honest; otherwise a glide that only says "working". */}
      <div
        role="progressbar"
        aria-label={run.label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value ?? undefined}
        aria-valuetext={running ? c.valueText(run.label, stepLabel, stepNo, total, secs) : spoken}
        aria-busy={running}
        className={cx("relative mt-2 overflow-hidden rounded-full bg-raised ring-1 ring-inset ring-line", compact ? "h-1.5" : "h-2")}
      >
        {value === null && running ? (
          <span aria-hidden className="run-glide absolute inset-y-0 left-0 w-1/3 rounded-full bg-laurel" />
        ) : (
          <span
            aria-hidden
            data-run-fill
            className={cx("run-fill relative block h-full rounded-full", FILL[run.state])}
            style={{ width: `${value ?? 100}%` }}
          >
            {running ? <span className="run-edge absolute inset-y-0 right-0 w-6 rounded-full" /> : null}
          </span>
        )}
      </div>

      {!compact && total > 1 ? (
        <ol aria-label={c.stepsLabel(run.label)} className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
          {run.steps.map((s, i) => {
            const st = run.state === "done" || i < run.step ? "done" : i === run.step && running ? "now" : i === run.step && run.state === "failed" ? "failed" : "next";
            return (
              <li key={`${i}-${s}`} data-step={st} className={cx("items-center gap-1.5", st === "now" || st === "failed" ? "flex font-semibold" : "hidden sm:flex", st === "done" ? "text-ink-body" : st === "next" ? "text-muted" : st === "failed" ? "text-danger" : "text-ink")}>
                <span aria-hidden className={cx("grid size-4 shrink-0 place-items-center rounded-full",
                  st === "done" ? "bg-ok text-surface" : st === "now" ? "bg-laurel-soft ring-2 ring-inset ring-laurel" : st === "failed" ? "bg-danger text-surface" : "ring-1 ring-inset ring-line-strong")}>
                  {st === "done" ? <Check size={10} strokeWidth={3} /> : st === "now" ? <span className="run-dot size-1.5 rounded-full bg-laurel" /> : st === "failed" ? <X size={10} strokeWidth={3} /> : null}
                </span>
                <span>{s}</span>
                <span className="sr-only">, {st === "done" ? c.stepDone : st === "now" ? c.stepNow : st === "failed" ? c.stepFailed : c.stepNext}</span>
              </li>
            );
          })}
        </ol>
      ) : null}

      <p role="status" aria-live="polite" className={cx("mt-1.5 flex flex-wrap justify-between gap-x-3 text-xs", run.state === "failed" ? "font-semibold text-danger" : run.state === "done" ? "text-ok" : "text-muted")}>
        <span className="min-w-0">
          {running ? (
            <>
              {total > 0 ? <span className="tabular-nums">{c.stepOf(stepNo, total)}{compact || total === 1 ? `: ${stepLabel}` : ""}</span> : null}
              {run.note ? <span>{total > 0 ? " · " : ""}{run.note}</span> : null}
            </>
          ) : spoken}
        </span>
        {running ? <span aria-hidden>{slow ? c.slow : run.expectMs && run.expectMs >= 3000 ? c.usually(Math.round(run.expectMs / 1000)) : null}</span> : null}
      </p>
    </div>
  );
}

/** Drives a RunProgress: start, step, finish. A finished run clears itself after `keepMs` (failures stay until dismissed or rerun). */
export function useRun(keepMs = 2600) {
  const [run, setRun] = useState<RunView | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearTimer = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; };
  useEffect(() => clearTimer, []);
  const start = useCallback((label: string, steps: readonly string[] = [], expectMs: number | null = null) => {
    clearTimer();
    const v = startRun(label, steps, expectMs);
    setRun(v);
    return v;
  }, []);
  const step = useCallback((i: number, opts?: { expectMs?: number | null; note?: string | null; within?: number | null }) => {
    setRun((v) => (v ? stepRun(v, i, opts) : v));
  }, []);
  const end = useCallback((state: Exclude<RunState, "running">, note: string | null = null) => {
    setRun((v) => (v ? endRun(v, state, note) : v));
    clearTimer();
    if (state === "done" || state === "cancelled") timer.current = setTimeout(() => setRun((v) => (v && v.state !== "running" ? null : v)), keepMs);
  }, [keepMs]);
  const cancelling = useCallback(() => setRun((v) => (v && v.state === "running" ? { ...v, cancelling: true } : v)), []);
  const clear = useCallback(() => { clearTimer(); setRun(null); }, []);
  // Stable functions, so callers can list them in effect dependencies without looping.
  const api = useMemo(() => ({
    start,
    step,
    done: (note?: string | null) => end("done", note ?? null),
    fail: (note?: string | null) => end("failed", note ?? null),
    cancel: (note?: string | null) => end("cancelled", note ?? null),
    cancelling,
    clear,
  }), [start, step, end, cancelling, clear]);
  return { run, api, ...api };
}

/** For a run the caller only knows as "busy or not" (a send, a test, a load): shows the card while `on`, then a short done
 *  (or the `failed` words, which stay until the next run). Length unknown, so it glides unless `expectMs` gives a usual time. */
export function RunWhile({ on, label, expectMs = null, failed = null, compact = true, className, testId }: {
  on: boolean; label: string; expectMs?: number | null; failed?: string | null; compact?: boolean; className?: string; testId?: string;
}) {
  const { run, api } = useRun(1600);
  const was = useRef(false);
  useEffect(() => {
    queueMicrotask(() => {
      if (on && !was.current) api.start(label, [], expectMs);
      else if (!on && was.current) { if (failed) api.fail(failed); else api.done(); }
      was.current = on;
    });
  }, [on, label, expectMs, failed, api]);
  return run ? <RunProgress compact={compact} className={className} testId={testId} run={run} onDismiss={run.state === "failed" ? api.clear : undefined} /> : null;
}
