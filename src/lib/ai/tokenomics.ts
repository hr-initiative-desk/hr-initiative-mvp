// Usage and cost for Settings: what the AI on this desk spent, where it went, and what it bought.
// Pure: it reads the browser's AI log (src/lib/ai/activity.ts) and the price list, so it is tested without a network.
// Desk-level numbers only. Nothing here is keyed by a person, and the log holds no note text.
import { outcomes, type Entry, type Kind } from "./activity";
import { costOf, type Price } from "./pricing";
import { MODEL_DEFAULTS } from "./models";
import type { Usage } from "./usage";

export const USAGE_WINDOWS = [7, 30, 90] as const;
export type UsageWindow = (typeof USAGE_WINDOWS)[number];
export const KINDS: Kind[] = ["read", "sync", "agent", "followup", "document"];

export type Tally = { calls: number; input: number; output: number; cached: number; cost: number };
export type Day = Tally & { day: string };
export type Slice = Tally & { key: string; share: number };

export type Tokenomics = {
  window: UsageWindow;
  total: Tally & { metered: number; unpriced: number; free: number; fellBack: number; failed: number };
  days: Day[];
  byKind: Slice[];
  byModel: Slice[];
  perCall: { input: number; output: number; cost: number; ms: number };
  runRate: number;
  cacheShare: number;
  cards: { onBoard: number; costPerCard: number | null; perDollar: number | null };
};

const zero = (): Tally => ({ calls: 0, input: 0, output: 0, cached: 0, cost: 0 });
const add = (t: Tally, u: Usage, cost: number) => { t.input += u.input; t.output += u.output; t.cached += u.cached; t.cost += cost; };
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const median = (xs: number[]) => { if (!xs.length) return 0; const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** Midnight UTC at the start of the window's first day. The chart and the CSV export both start here. */
export function windowStart(now: Date, window: number): Date {
  const start = new Date(now); start.setUTCHours(0, 0, 0, 0); start.setUTCDate(start.getUTCDate() - (window - 1));
  return start;
}

/** Filters the log to the window, then totals it by day, by feature and by model. onBoard holds proposal ids now on the board. */
export function computeTokenomics(log: Entry[], o: { now: Date; window: UsageWindow; onBoard?: ReadonlySet<string>; waiting?: ReadonlySet<string>; kind?: Kind | null; prices?: (u: Usage) => number | null }): Tokenomics {
  const price = o.prices ?? costOf;
  const start = windowStart(o.now, o.window);
  const inWindow = log.filter((e) => { const t = Date.parse(e.at); return Number.isFinite(t) && t >= start.getTime() && t <= o.now.getTime() + 60_000; });
  const rows = o.kind ? inWindow.filter((e) => e.kind === o.kind) : inWindow;

  const days = new Map<string, Day>();
  for (let i = 0; i < o.window; i++) { const d = new Date(start); d.setUTCDate(start.getUTCDate() + i); const k = ymd(d); days.set(k, { day: k, ...zero() }); }
  const kinds = new Map<string, Tally>(KINDS.map((k) => [k, zero()]));
  const models = new Map<string, Tally>();
  const total = { ...zero(), metered: 0, unpriced: 0, free: 0, fellBack: 0, failed: 0 };
  const ms: number[] = [];

  for (const e of rows) {
    const day = days.get(e.at.slice(0, 10));
    const kind = kinds.get(e.kind)!;
    total.calls++; kind.calls++; if (day) day.calls++;
    if (e.ms > 0) ms.push(e.ms);
    if (!e.ok) total.failed++;
    if (e.fellBack) total.fellBack++;
    if (e.by === "local" && !e.usage?.length) total.free++;
    if (e.usage?.length) total.metered++;
    for (const u of e.usage ?? []) {
      const c = price(u);
      if (c === null) total.unpriced += u.input + u.output + u.cached;
      const cost = c ?? 0;
      add(total, u, cost); add(kind, u, cost); if (day) add(day, u, cost);
      const m = models.get(u.model) ?? zero(); m.calls += u.calls; add(m, u, cost); models.set(u.model, m);
    }
  }

  const slices = (m: Map<string, Tally>, keepEmpty: boolean): Slice[] => [...m.entries()]
    .filter(([, t]) => keepEmpty || t.calls > 0)
    .map(([key, t]) => ({ key, ...t, share: total.cost > 0 ? t.cost / total.cost : 0 }))
    .sort((a, b) => b.cost - a.cost || b.input + b.output - (a.input + a.output));

  // Cards that reached the board from AI readings in this window: what the spend actually bought.
  let onBoard = 0;
  if (o.onBoard) for (const e of rows) onBoard += outcomes(e, o.waiting ?? new Set(), o.onBoard).onBoard;

  // Run rate: spend per day over the days the log covers (at least one), times 30.
  const first = rows.reduce((m, e) => Math.min(m, Date.parse(e.at)), o.now.getTime());
  const spanDays = Math.min(o.window, Math.max(1, Math.ceil((o.now.getTime() - first) / 86_400_000)));
  const allTokens = total.input + total.cached;

  return {
    window: o.window,
    total,
    days: [...days.values()],
    byKind: slices(kinds, false),
    byModel: slices(models, false),
    perCall: total.metered ? { input: Math.round(total.input / total.metered), output: Math.round(total.output / total.metered), cost: total.cost / total.metered, ms: Math.round(median(ms)) } : { input: 0, output: 0, cost: 0, ms: Math.round(median(ms)) },
    runRate: rows.length ? (total.cost / spanDays) * 30 : 0,
    cacheShare: allTokens ? total.cached / allTokens : 0,
    cards: { onBoard, costPerCard: onBoard ? total.cost / onBoard : null, perDollar: total.cost > 0 ? onBoard / total.cost : null },
  };
}

/** Dollars for the panel: cents under a dollar keep two significant places so tiny spends never read as $0.00. */
export function money(n: number): string {
  if (n === 0) return "$0";
  if (n < 0.000001) return "<$0.000001";
  if (n < 0.01) return `$${n.toPrecision(2).replace(/0+$/, "")}`;
  if (n < 100) return `$${n.toFixed(2)}`;
  return `$${Math.round(n).toLocaleString("en-US")}`;
}

/** Token counts for the panel: 1,234 / 12.3K / 1.2M. */
export function tokens(n: number): string {
  if (n < 1000) return String(Math.round(n));
  if (n < 999_500) return `${(n / 1000).toFixed(n < 9_950 ? 1 : 0)}K`;
  return `${(n / 1_000_000).toFixed(1)}M`;
}

/** One CSV row per log entry in the window (counts only), for anyone who wants the raw numbers. */
export function usageCsv(log: Entry[], prices: (u: Usage) => number | null = costOf): string {
  const head = "time,feature,reader,ok,fell_back,ms,model,input_tokens,output_tokens,cached_tokens,est_cost_usd";
  const lines = log.flatMap((e) => (e.usage?.length ? e.usage : [null]).map((u) =>
    [e.at, e.kind, e.by ?? "", e.ok, e.fellBack, e.ms, u?.model ?? "", u?.input ?? 0, u?.output ?? 0, u?.cached ?? 0, u ? (prices(u) ?? "").toString() : "0"].join(",")));
  return [head, ...lines].join("\n");
}

/** A month of believable sample calls, on today's default model for each feature (./models), for the guest demo when this browser has no metered calls yet. Labelled as sample on screen. */
export function sampleLog(now: Date): Entry[] {
  const out: Entry[] = [];
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const plan: { kind: Kind; model: string; per: number; inp: [number, number]; outp: [number, number]; ms: number }[] = [
    { kind: "read", model: MODEL_DEFAULTS.extract.model, per: 1.6, inp: [5200, 9800], outp: [1400, 3600], ms: 14000 },
    { kind: "sync", model: MODEL_DEFAULTS.extract.model, per: 0.9, inp: [6400, 12800], outp: [1600, 4200], ms: 17000 },
    { kind: "agent", model: MODEL_DEFAULTS.agent.model, per: 0.7, inp: [9000, 22000], outp: [900, 2400], ms: 9000 },
    { kind: "followup", model: MODEL_DEFAULTS.followup.model, per: 0.5, inp: [2600, 4800], outp: [700, 1800], ms: 6000 },
    { kind: "document", model: MODEL_DEFAULTS.document.model, per: 0.3, inp: [1800, 3200], outp: [300, 800], ms: 4000 },
  ];
  for (let d = 29; d >= 0; d--) {
    const weekday = new Date(now.getTime() - d * 86_400_000).getUTCDay();
    const busy = weekday === 0 || weekday === 6 ? 0.25 : 1;
    for (const p of plan) {
      const n = Math.round(p.per * busy * (0.5 + rnd()));
      for (let i = 0; i < n; i++) {
        const at = new Date(now.getTime() - d * 86_400_000 - Math.floor(rnd() * 8 * 3_600_000));
        const local = rnd() < 0.06;
        const between = (r: [number, number]) => Math.round(r[0] + rnd() * (r[1] - r[0]));
        const cached = p.kind === "agent" ? between([4000, 12000]) : 0;
        out.push({
          id: `sample-${d}-${p.kind}-${i}`, at: at.toISOString(), kind: p.kind, ok: true, ms: Math.round(p.ms * (0.6 + rnd() * 0.8)),
          by: local ? "local" : "claude", fellBack: local,
          usage: local ? undefined : [{ model: p.model, input: between(p.inp), output: between(p.outp), cached, calls: p.kind === "agent" ? 3 : 1 }],
          proposalIds: p.kind === "read" || p.kind === "sync" ? Array.from({ length: 2 + Math.floor(rnd() * 4) }, (_, k) => `sample-p-${d}-${p.kind}-${i}-${k}`) : undefined,
        });
      }
    }
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

/** The sample's proposals that "reached the board": about three in four, fixed, so the sample's cost per card is stable. */
export function sampleOnBoard(log: Entry[]): Set<string> {
  return new Set(log.flatMap((e) => e.proposalIds ?? []).filter((_, i) => i % 4 !== 3));
}

export type { Price };
