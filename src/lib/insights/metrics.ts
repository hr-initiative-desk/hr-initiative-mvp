// Desk insights (PRD 13.1, board item 32): is the desk getting work done faster, and where are the agents helping.
// Aggregate by design. Pure functions over readable data; nothing here takes a person's name as a key, and no output
// is per person, ranked, or a score. Sealed work is left out of every number before anything is counted, so the panel
// undercounts rather than reveals that sealed work exists. Any breakdown hides a group of fewer than 3 cards.
import type { Item, ItemEvent } from "@/lib/data/types";

export type Window = 7 | 30 | 90;
export const WINDOWS: readonly Window[] = [7, 30, 90];
export const MIN_GROUP = 3;
const DAY = 86_400_000;

/** One meeting saved on the desk, and when its first standard card was approved (null if none yet). No title or notes. */
export type MeetingStat = { at: string; firstApprovedAt: string | null };

export type Weights = { approved: number; meeting: number; brief: number; followUp: number; review: number };
/** Default assumptions about manual work (minutes), from PRD 13.1. Not measurements; an owner can change them. */
export const DEFAULT_WEIGHTS: Weights = { approved: 3, meeting: 15, brief: 20, followUp: 5, review: 5 };

export type Measured = { kind: "measured"; value: number; n: number; met: boolean | null };
export type NotMeasured = { kind: "not_measured" };
export type Tile = Measured | NotMeasured;

export type Insights = {
  window: Window;
  meetingToBoard: Tile; // median minutes
  timeToDone: Tile; // median days
  onTime: Tile; // percent
  overdue: Tile; // percent
  withOwner: Tile; // percent
  cleanApprovals: NotMeasured;
  agentSteps: NotMeasured;
  followUps: NotMeasured;
  saved: { minutes: number; perMeeting: number | null; counts: { approved: number; meetings: number; briefs: number | null; followUps: number | null } };
  /** Cards approved and done per week, oldest first, 8 weeks ending today. */
  trend: { weekStart: string; approved: number; done: number }[];
  /** Cards done in the window by area; groups under 3 cards are folded into `hidden`. */
  byArea: { area: string; done: number }[];
  hiddenGroups: number;
};

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

const t = (iso: string) => Date.parse(iso);
/** Local calendar date, the way due dates are written, so an evening in New York is not already tomorrow. */
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const pct = (a: number, b: number) => Math.round((a / b) * 100);
const measured = (value: number | null, n: number, met: (v: number) => boolean): Tile => (value === null || n === 0 ? { kind: "measured", value: 0, n: 0, met: null } : { kind: "measured", value, n, met: met(value) });

/** When a card was approved (its "created" event) and when it last reached Done (null if it is not done now). */
export function cardTimes(item: Item, events: ItemEvent[]): { approvedAt: string | null; doneAt: string | null } {
  const approvedAt = events.find((e) => e.action === "created")?.at ?? null;
  if (item.status !== "done") return { approvedAt, doneAt: null };
  const done = [...events].reverse().find((e) => (e.action === "moved" || e.action === "undo") && e.after?.status === "done");
  return { approvedAt, doneAt: done?.at ?? approvedAt };
}

export function computeInsights(input: { items: Item[]; history: Record<string, ItemEvent[]>; meetings: MeetingStat[]; now: Date; window: Window; weights?: Weights }): Insights {
  const { now, window } = input;
  const w = input.weights ?? DEFAULT_WEIGHTS;
  const end = now.getTime();
  const start = end - window * DAY;
  const inWin = (iso: string | null) => !!iso && t(iso) >= start && t(iso) <= end;
  const today = ymd(now);
  // Sealed work is removed first, so no number below can count it.
  const cards = input.items.filter((i) => !i.sealed).map((i) => ({ i, ...cardTimes(i, input.history[i.id] ?? []) }));

  const mtb = input.meetings.filter((m) => inWin(m.at) && m.firstApprovedAt).map((m) => (t(m.firstApprovedAt!) - t(m.at)) / 60_000).filter((x) => x >= 0);
  const doneIn = cards.filter((c) => inWin(c.doneAt));
  const ttd = doneIn.filter((c) => c.approvedAt).map((c) => (t(c.doneAt!) - t(c.approvedAt!)) / DAY);
  const dated = doneIn.filter((c) => c.i.dueDate);
  const onTime = dated.filter((c) => ymd(new Date(c.doneAt!)) <= c.i.dueDate!).length;
  const open = cards.filter((c) => c.i.status !== "done" && c.i.dueDate);
  const late = open.filter((c) => c.i.dueDate! < today).length;
  const approvedIn = cards.filter((c) => inWin(c.approvedAt));
  const owned = approvedIn.filter((c) => c.i.ownerName && c.i.ownerName.trim()).length;
  const meetingsIn = input.meetings.filter((m) => inWin(m.at)).length;

  const minutes = approvedIn.length * w.approved + meetingsIn * w.meeting - meetingsIn * w.review;
  const trend = Array.from({ length: 8 }, (_, k) => {
    const s = end - (8 - k) * 7 * DAY, e = s + 7 * DAY;
    const between = (iso: string | null) => !!iso && t(iso) > s && t(iso) <= e;
    return { weekStart: ymd(new Date(s)), approved: cards.filter((c) => between(c.approvedAt)).length, done: cards.filter((c) => between(c.doneAt)).length };
  });
  const areas = new Map<string, number>();
  for (const c of doneIn) areas.set(c.i.hrFunction, (areas.get(c.i.hrFunction) ?? 0) + 1);
  const shown = [...areas.entries()].filter(([, n]) => n >= MIN_GROUP).map(([area, done]) => ({ area, done })).sort((a, b) => b.done - a.done || a.area.localeCompare(b.area));

  return {
    window,
    meetingToBoard: measured(median(mtb), mtb.length, (v) => v < 3),
    timeToDone: measured(median(ttd), ttd.length, () => true),
    onTime: measured(dated.length ? pct(onTime, dated.length) : null, dated.length, (v) => v >= 75),
    overdue: measured(open.length ? pct(late, open.length) : null, open.length, (v) => v < 15),
    withOwner: measured(approvedIn.length ? pct(owned, approvedIn.length) : null, approvedIn.length, (v) => v >= 70),
    cleanApprovals: { kind: "not_measured" },
    agentSteps: { kind: "not_measured" },
    followUps: { kind: "not_measured" },
    saved: { minutes: Math.max(0, minutes), perMeeting: meetingsIn ? Math.round(Math.max(0, minutes) / meetingsIn) : null, counts: { approved: approvedIn.length, meetings: meetingsIn, briefs: null, followUps: null } },
    trend,
    byArea: shown,
    hiddenGroups: areas.size - shown.length,
  };
}

/** Weights read back from storage, falling back to the defaults for anything missing or out of range (0 to 240 minutes). */
export function cleanWeights(raw: unknown): Weights {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const ok = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 240 ? v : d);
  return { approved: ok(r.approved, 3), meeting: ok(r.meeting, 15), brief: ok(r.brief, 20), followUp: ok(r.followUp, 5), review: ok(r.review, 5) };
}
