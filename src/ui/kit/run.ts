// Pure rules for the shared progress card (RunProgress.tsx). Honest by design: a bar fills only as far as finished steps say,
// creeps inside the running step so it never looks frozen, and never reaches 100 until the work says it is done.

export type RunState = "running" | "done" | "failed" | "cancelled";

export type RunView = {
  /** What is running, in plain words ("Reading the notes"). */
  label: string;
  /** Step labels when the steps are known (determinate). Empty: one step whose length is unknown (indeterminate). */
  steps: readonly string[];
  /** Index of the running step (0 based). Equal to steps.length once every step has finished. */
  step: number;
  /** Known share inside the running step (0..1), when the work reports one (3 of 7 meetings read). */
  within: number | null;
  state: RunState;
  startedAt: number;
  stepStartedAt: number;
  endedAt: number | null;
  /** About how long the running step usually takes, for the creep and the "usually" hint. */
  expectMs: number | null;
  /** The message for done, failed or cancelled; or a detail line while running ("Meeting 2 of 3, Q4 offsite"). */
  note: string | null;
  cancelling: boolean;
};

/** Eases toward 1 without reaching it: about 63% of the way after `expectMs`, 86% after twice that. */
export const creep = (ms: number, expectMs: number) => (expectMs > 0 && ms > 0 ? 1 - Math.exp(-ms / expectMs) : 0);

/** The bar's value, 0 to 100, or null when nothing honest can be said (no steps and no known share). */
export function runValue(v: Pick<RunView, "steps" | "step" | "within" | "state" | "stepStartedAt" | "expectMs">, now: number): number | null {
  if (v.state === "done") return 100;
  const total = v.steps.length;
  const inside = v.within !== null ? Math.min(1, Math.max(0, v.within)) : v.expectMs ? 0.9 * creep(now - v.stepStartedAt, v.expectMs) : null;
  if (total === 0) return inside === null ? null : clamp(Math.round(inside * 100));
  const done = Math.min(Math.max(0, v.step), total);
  const share = (done + (done < total ? inside ?? 0.15 : 0)) / total;
  return clamp(Math.round(share * 100));
}
// Running bars stay between 3 (so the start is visible) and 99 (so only "done" reads as full).
const clamp = (n: number) => Math.min(99, Math.max(3, Number.isFinite(n) ? n : 3));

/** True when the running step has gone well past what it usually takes. */
export const runSlow = (v: Pick<RunView, "state" | "expectMs" | "stepStartedAt">, now: number) =>
  v.state === "running" && !!v.expectMs && now - v.stepStartedAt > v.expectMs * 2.5;

export const seconds = (ms: number) => Math.max(0, Math.floor(ms / 1000));

/** A new run view. */
export function startRun(label: string, steps: readonly string[] = [], expectMs: number | null = null, now = Date.now()): RunView {
  return { label, steps, step: 0, within: null, state: "running", startedAt: now, stepStartedAt: now, endedAt: null, expectMs, note: null, cancelling: false };
}
/** Moves to step `i` (never backwards), with an optional new expected time and detail. */
export function stepRun(v: RunView, i: number, opts: { expectMs?: number | null; note?: string | null; within?: number | null } = {}, now = Date.now()): RunView {
  if (v.state !== "running") return v;
  const step = Math.max(v.step, Math.min(i, v.steps.length));
  return { ...v, step, stepStartedAt: step !== v.step ? now : v.stepStartedAt, within: opts.within !== undefined ? opts.within : step !== v.step ? null : v.within,
    expectMs: opts.expectMs !== undefined ? opts.expectMs : v.expectMs, note: opts.note !== undefined ? opts.note : v.note };
}
export function endRun(v: RunView, state: Exclude<RunState, "running">, note: string | null = null, now = Date.now()): RunView {
  if (v.state !== "running") return v;
  return { ...v, state, endedAt: now, note, cancelling: false, step: state === "done" ? v.steps.length : v.step };
}
