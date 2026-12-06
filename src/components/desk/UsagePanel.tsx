"use client";

// Settings > Usage and cost: the desk's tokenomics. Tokens come from the AI log in this browser (each route reports what it
// spent, src/lib/ai/meter.ts); dollars are list-price estimates (src/lib/ai/pricing.ts). Every number comes from
// computeTokenomics, which reads counts only and keys nothing by a person. With no metered call yet, it shows a labelled sample.
import type React from "react";
import { useEffect, useMemo, useState } from "react";
import { BarChart3, Check, Coins, Download, Gauge, Layers, Table2, X } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import { useAiLog } from "@/components/desk/aiLog";
import type { Kind } from "@/lib/ai/activity";
import { PRICES, PRICES_CHECKED, modelLabel, priceOf } from "@/lib/ai/pricing";
import { USAGE_WINDOWS, computeTokenomics, money, sampleLog, sampleOnBoard, tokens, usageCsv, windowStart, type Day, type UsageWindow } from "@/lib/ai/tokenomics";
import { Button, Chip, Panel } from "@/ui/kit";
import { settingsHub as h } from "@/ui/copy/settingsHub";

const c = h.usage;
const WIN_KEY = "hrid-usage-window";
// Categorical colors for models; each always sits next to its name.
const MODEL_COLORS = ["var(--ai-mark)", "var(--laurel)", "var(--w-ex-mark)", "var(--w-er-mark)", "var(--ink-body)", "var(--w-ta-mark)"];
const shortDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

function Toggle<T extends string | number>({ label, value, options, onPick }: { label: string; value: T; options: { v: T; label: string; icon?: typeof BarChart3 }[]; onPick: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="inline-flex gap-1 rounded-lg border border-line bg-stone p-1">
      {options.map(({ v, label: l, icon: Icon }) => (
        <button key={String(v)} type="button" aria-pressed={value === v} onClick={() => onPick(v)}
          className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md border px-3 text-sm font-semibold transition-colors duration-150 ${value === v ? "border-laurel bg-laurel-soft text-laurel-ink" : "border-transparent text-ink-body hover:bg-raised active:bg-stone-2"}`}>
          {value === v ? <Check size={14} aria-hidden /> : Icon ? <Icon size={16} aria-hidden /> : null}{l}
        </button>
      ))}
    </div>
  );
}

function Kpi({ label, value, sub, icon: Icon }: { label: string; value: string; sub: string; icon: typeof Coins }) {
  return (
    <li className="flex min-w-0 flex-col gap-1 rounded-xl border border-line bg-raised px-4 py-3.5">
      <p className="flex items-center gap-2 text-sm font-semibold text-ink-body"><Icon size={16} aria-hidden className="text-muted" />{label}</p>
      <p className="text-[1.75rem] font-semibold leading-tight tabular-nums text-ink">{value}</p>
      <p className="text-sm text-muted">{sub}</p>
    </li>
  );
}

function DayChart({ days, metric, active, onActive }: { days: Day[]; metric: "tokens" | "cost"; active: string | null; onActive: (d: string | null) => void }) {
  const max = Math.max(1e-9, ...days.map((d) => (metric === "cost" ? d.cost : d.input + d.output + d.cached)));
  const dense = days.length > 31;
  // One tab stop for the whole chart; arrows, Home and End move between days (roving focus).
  const stop = active ?? days[days.length - 1].day;
  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const i = days.findIndex((d) => d.day === stop);
    const to = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? days.length - 1 : null;
    if (to === null) return;
    e.preventDefault();
    const next = days[Math.max(0, Math.min(days.length - 1, to))].day;
    onActive(next);
    e.currentTarget.querySelector<HTMLButtonElement>(`[data-day="${next}"]`)?.focus();
  };
  return (
    <div className="mt-3">
      <div className={`flex h-44 items-end border-b border-line ${dense ? "gap-px" : "gap-1"}`} onMouseLeave={() => onActive(null)} onKeyDown={onKey}
        onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) onActive(null); }}>
        {days.map((d) => {
          const on = active === d.day;
          const pct = (v: number) => `${(v / max) * 100}%`;
          return (
            <button key={d.day} type="button" data-day={d.day} tabIndex={d.day === stop ? 0 : -1}
              aria-label={c.dayLabel(shortDay(d.day), tokens(d.input + d.cached), tokens(d.output), money(d.cost), d.calls)}
              onMouseEnter={() => onActive(d.day)} onFocus={() => onActive(d.day)}
              className={`chart-bar group relative flex h-full min-w-0 flex-1 cursor-default flex-col justify-end rounded-t-[2px] outline-offset-2 ${on ? "bg-stone" : ""}`}>
              {metric === "cost" ? (
                <span className="w-full rounded-t-[2px] bg-ai-mark transition-[height] duration-300 ease-out motion-reduce:transition-none" style={{ height: pct(d.cost) }} />
              ) : (
                <>
                  <span className="w-full rounded-t-[2px] bg-ink-body transition-[height] duration-300 ease-out motion-reduce:transition-none" style={{ height: pct(d.output) }} />
                  <span className="w-full bg-laurel transition-[height] duration-300 ease-out motion-reduce:transition-none" style={{ height: pct(d.input) }} />
                  <span className="w-full border-x border-laurel bg-laurel-soft transition-[height] duration-300 ease-out motion-reduce:transition-none" style={{ height: pct(d.cached) }} />
                </>
              )}
            </button>
          );
        })}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-muted" aria-hidden>
        <span>{shortDay(days[0].day)}</span><span>{shortDay(days[Math.floor(days.length / 2)].day)}</span><span>{shortDay(days[days.length - 1].day)}</span>
      </div>
    </div>
  );
}

function Donut({ slices }: { slices: { key: string; share: number; color: string }[] }) {
  const R = 42, C = 2 * Math.PI * R;
  const arcs = slices.filter((s) => s.share > 0).map((s) => ({ ...s, len: s.share * C }));
  const starts = arcs.map((_, i) => arcs.slice(0, i).reduce((n, a) => n + a.len, 0));
  return (
    <svg viewBox="0 0 100 100" className="size-24 shrink-0 -rotate-90" aria-hidden>
      <circle cx="50" cy="50" r={R} fill="none" stroke="var(--stone-2)" strokeWidth="14" />
      {arcs.map((s, i) => <circle key={s.key} cx="50" cy="50" r={R} fill="none" stroke={s.color} strokeWidth="14" strokeDasharray={`${Math.max(0, s.len - 1)} ${C}`} strokeDashoffset={-starts[i]} />)}
    </svg>
  );
}

function Meter({ label, value, hint, pct }: { label: string; value: string; hint: string; pct: number }) {
  return (
    <li className="flex flex-col gap-1.5">
      <p className="flex items-baseline justify-between gap-3 text-sm"><span className="font-semibold text-ink-body">{label}</span><span className="font-semibold tabular-nums text-ink">{value}</span></p>
      <span className="h-2 overflow-hidden rounded-[2px] border border-line bg-stone" aria-hidden><span className="block h-full bg-ok transition-[width] duration-500 ease-out motion-reduce:transition-none" style={{ width: `${Math.min(100, Math.max(0, pct * 100))}%` }} /></span>
      <p className="text-xs text-muted">{hint}</p>
    </li>
  );
}

export default function UsagePanel() {
  const desk = useDesk();
  const log = useAiLog(desk.aiScope);
  const [win, setWin] = useState<UsageWindow>(30);
  const [metric, setMetric] = useState<"tokens" | "cost">("tokens");
  const [view, setView] = useState<"chart" | "table">("chart");
  const [kind, setKind] = useState<Kind | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [now, setNow] = useState<Date | null>(null);
  // The clock is read after mount (the page is prerendered) and again whenever the log changes, so a new call shows up.
  useEffect(() => { queueMicrotask(() => setNow(new Date())); }, [log]);
  useEffect(() => {
    queueMicrotask(() => {
      try { const n = Number(localStorage.getItem(WIN_KEY)); if ((USAGE_WINDOWS as readonly number[]).includes(n)) setWin(n as UsageWindow); } catch { /* private mode */ }
    });
  }, []);

  const sample = !log.some((e) => e.usage?.length);
  const source = useMemo(() => (sample && now ? sampleLog(now) : log), [sample, now, log]);
  const onBoard = useMemo(() => (sample ? sampleOnBoard(source) : new Set(desk.items.map((i) => i.proposalId).filter((x): x is string => !!x))), [sample, source, desk.items]);
  const waiting = useMemo(() => new Set(desk.proposals.map((p) => p.id)), [desk.proposals]);
  const all = useMemo(() => (now ? computeTokenomics(source, { now, window: win, onBoard, waiting }) : null), [source, now, win, onBoard, waiting]);
  const t = useMemo(() => (now && kind ? computeTokenomics(source, { now, window: win, onBoard, waiting, kind }) : all), [source, now, win, onBoard, waiting, kind, all]);

  const pickWin = (w: UsageWindow) => { setWin(w); try { localStorage.setItem(WIN_KEY, String(w)); } catch { /* private mode */ } };
  const download = () => {
    if (!now) return;
    const start = windowStart(now, win).getTime();
    const blob = new Blob([usageCsv(source.filter((e) => Date.parse(e.at) >= start))], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `desk-ai-usage-${win}d${sample ? "-sample" : ""}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  if (!t || !all) return <Panel title={c.title} icon={Coins} id="usage"><p className="text-sm text-muted">{c.intro}</p></Panel>;

  const shown = active ? t.days.find((d) => d.day === active) ?? null : null;
  const readout = shown
    ? { label: shortDay(shown.day), input: shown.input + shown.cached, output: shown.output, cost: shown.cost, calls: shown.calls }
    : { label: kind ? c.filtered(c.kinds[kind]) : c.days(win), input: t.total.input + t.total.cached, output: t.total.output, cost: t.total.cost, calls: t.total.calls };
  const models = all.byModel.map((m, i) => ({ ...m, color: MODEL_COLORS[i % MODEL_COLORS.length] }));
  const kindMax = Math.max(1e-9, ...all.byKind.map((k) => k.cost));

  return (
    <Panel title={c.title} icon={Coins} id="usage" meta={sample ? <Chip tone="laurel">{c.sample}</Chip> : undefined}>
      <p className="max-w-[68ch] text-sm text-muted">{c.intro}</p>
      {sample ? <p className="mt-2 max-w-[68ch] rounded-lg border border-laurel bg-laurel-soft px-3 py-2 text-sm text-laurel-ink" data-testid="usage-sample">{c.sampleNote}</p> : null}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <Toggle label={c.window} value={win} onPick={pickWin} options={USAGE_WINDOWS.map((w) => ({ v: w, label: c.days(w) }))} />
        <Button size="sm" icon={Download} onClick={download} title={c.exportHint}>{c.export}</Button>
      </div>

      <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-4" data-testid="usage-kpis">
        <Kpi icon={Coins} label={c.kpis.spend} value={money(all.total.cost)} sub={c.kpis.spendSub(all.total.calls)} />
        <Kpi icon={Gauge} label={c.kpis.runRate} value={money(all.runRate)} sub={c.kpis.runRateSub} />
        <Kpi icon={Layers} label={c.kpis.perCard} value={all.cards.costPerCard === null ? c.kpis.none : money(all.cards.costPerCard)} sub={c.kpis.perCardSub(all.cards.onBoard)} />
        <Kpi icon={BarChart3} label={c.kpis.perCall} value={all.total.metered ? c.perCallValue(tokens(all.perCall.input), tokens(all.perCall.output)) : c.kpis.none} sub={c.kpis.perCallSub(all.perCall.ms)} />
      </ul>

      <section aria-labelledby="usage-chart" className="mt-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 id="usage-chart" className="font-semibold text-ink">{c.chartTitle}</h3>
            <p className="text-sm text-muted">{c.chartNote}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Toggle label={c.metric} value={metric} onPick={setMetric} options={[{ v: "tokens", label: c.metricTokens }, { v: "cost", label: c.metricCost }]} />
            <Toggle label={c.views} value={view} onPick={setView} options={[{ v: "chart", label: c.showChart, icon: BarChart3 }, { v: "table", label: c.showTable, icon: Table2 }]} />
          </div>
        </div>

        {kind ? (
          <p className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <Chip tone="laurel">{c.filtered(c.kinds[kind])}</Chip>
            <Button size="sm" icon={X} onClick={() => setKind(null)}>{c.clear}</Button>
          </p>
        ) : null}

        <div className="mt-3 flex flex-wrap items-baseline gap-x-5 gap-y-1 rounded-lg border border-line bg-stone px-3 py-2 text-sm" data-testid="usage-readout">
          <span className="font-semibold text-ink">{readout.label}</span>
          <span className="flex items-center gap-1.5 text-ink-body"><span className="size-2.5 rounded-[2px] bg-laurel" aria-hidden />{c.in} <b className="tabular-nums text-ink">{tokens(readout.input)}</b></span>
          <span className="flex items-center gap-1.5 text-ink-body"><span className="size-2.5 rounded-[2px] bg-ink-body" aria-hidden />{c.out} <b className="tabular-nums text-ink">{tokens(readout.output)}</b></span>
          <span className="flex items-center gap-1.5 text-ink-body"><span className="size-2.5 rounded-[2px] bg-ai-mark" aria-hidden />{c.cost} <b className="tabular-nums text-ink">{money(readout.cost)}</b></span>
          <span className="text-muted">{c.callCount(readout.calls)}</span>
        </div>

        {view === "chart" ? (
          <div role="group" aria-label={c.chartLabel(money(t.total.cost), tokens(t.total.input + t.total.cached), tokens(t.total.output))} data-testid="usage-chart">
            <DayChart days={t.days} metric={metric} active={active} onActive={setActive} />
            {metric === "tokens" ? (
              <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-body" aria-hidden>
                <li className="flex items-center gap-1.5"><span className="size-3 rounded-[2px] bg-laurel" />{c.in}</li>
                <li className="flex items-center gap-1.5"><span className="size-3 rounded-[2px] border border-laurel bg-laurel-soft" />{c.cached}</li>
                <li className="flex items-center gap-1.5"><span className="size-3 rounded-[2px] bg-ink-body" />{c.out}</li>
              </ul>
            ) : null}
          </div>
        ) : (
          <div className="mt-3 max-h-80 overflow-auto rounded-lg border border-line" data-testid="usage-table">
            <table className="w-full text-sm">
              <caption className="sr-only">{c.chartTitle}</caption>
              <thead className="sticky top-0 bg-raised"><tr className="text-left text-muted">
                <th scope="col" className="px-3 py-1.5 font-semibold">{c.day}</th>
                <th scope="col" className="px-3 py-1.5 text-right font-semibold">{c.calls}</th>
                <th scope="col" className="px-3 py-1.5 text-right font-semibold">{c.in}</th>
                <th scope="col" className="px-3 py-1.5 text-right font-semibold">{c.cached}</th>
                <th scope="col" className="px-3 py-1.5 text-right font-semibold">{c.out}</th>
                <th scope="col" className="px-3 py-1.5 text-right font-semibold">{c.cost}</th>
              </tr></thead>
              <tbody className="divide-y divide-line">
                {[...t.days].reverse().map((d) => (
                  <tr key={d.day}>
                    <th scope="row" className="px-3 py-1.5 text-left font-normal text-ink-body"><time dateTime={d.day}>{shortDay(d.day)}</time></th>
                    <td className="px-3 py-1.5 text-right tabular-nums">{d.calls}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{tokens(d.input)}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{tokens(d.cached)}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{tokens(d.output)}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums text-ink">{money(d.cost)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="mt-6 grid grid-cols-1 gap-5 xl:grid-cols-2">
        <section aria-labelledby="usage-where" className="rounded-xl border border-line bg-raised p-4">
          <h3 id="usage-where" className="font-semibold text-ink">{c.whereTitle}</h3>
          <p className="text-sm text-muted">{c.whereNote}</p>
          {all.byKind.length === 0 ? <p className="mt-3 text-sm text-muted">{c.empty}</p> : (
            <ul className="mt-3 flex flex-col gap-1.5" data-testid="usage-where">
              {all.byKind.map((k) => {
                const on = kind === k.key;
                return (
                  <li key={k.key}>
                    <button type="button" aria-pressed={on} onClick={() => setKind(on ? null : (k.key as Kind))}
                      className={`grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 rounded-lg border px-3 py-2 text-left transition-colors duration-150 ${on ? "border-laurel bg-laurel-soft" : "border-transparent hover:border-line hover:bg-stone active:bg-stone-2"}`}>
                      <span className="flex items-center gap-1.5 text-sm font-semibold text-ink">{on ? <Check size={14} aria-hidden /> : null}{c.kinds[k.key as Kind]}{on ? <span className="sr-only"> ({c.selected})</span> : null}</span>
                      <span className="text-sm tabular-nums text-ink">{money(k.cost)} <span className="text-muted">· {Math.round(k.share * 100)}%</span></span>
                      <span className="col-span-2 h-2 overflow-hidden rounded-[2px] bg-stone-2" aria-hidden>
                        <span className="block h-full bg-ai-mark transition-[width] duration-500 ease-out motion-reduce:transition-none" style={{ width: `${(k.cost / kindMax) * 100}%` }} />
                      </span>
                      <span className="col-span-2 text-xs text-muted">{c.kindLine(k.calls, tokens(k.input + k.cached), tokens(k.output))}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="usage-models" className="rounded-xl border border-line bg-raised p-4">
          <h3 id="usage-models" className="font-semibold text-ink">{c.modelsTitle}</h3>
          <p className="text-sm text-muted">{c.modelsNote}</p>
          {models.length === 0 ? <p className="mt-3 text-sm text-muted">{c.empty}</p> : (
            <div className="mt-3 flex flex-wrap items-center gap-5">
              <Donut slices={models} />
              <ul className="flex min-w-0 flex-1 flex-col gap-2" data-testid="usage-models">
                {models.map((m) => (
                  <li key={m.key} className="flex items-start gap-2.5 text-sm">
                    <span className="mt-1 size-3 shrink-0 rounded-[2px]" style={{ background: m.color }} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-ink">{modelLabel(m.key)}</span>
                      <span className="block text-xs text-muted">{c.modelLine(m.calls, tokens(m.input + m.cached + m.output))}</span>
                    </span>
                    <span className="text-right tabular-nums text-ink">{m.cost || priceOf(m.key) ? money(m.cost) : c.unpriced}<span className="block text-xs text-muted">{Math.round(m.share * 100)}%</span></span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>

      <section aria-labelledby="usage-eff" className="mt-5 rounded-xl border border-line bg-raised p-4">
        <h3 id="usage-eff" className="font-semibold text-ink">{c.efficiencyTitle}</h3>
        <ul className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-3">
          <Meter label={c.cacheShare} value={`${Math.round(all.cacheShare * 100)}%`} hint={c.cacheHint} pct={all.cacheShare} />
          <Meter label={c.free} value={c.outOf(all.total.free, all.total.calls)} hint={c.freeHint} pct={all.total.calls ? all.total.free / all.total.calls : 0} />
          <Meter label={c.perDollar} value={all.cards.perDollar === null ? c.kpis.none : all.cards.perDollar.toFixed(1)} hint={c.perDollarHint} pct={all.cards.perDollar === null ? 0 : Math.min(1, all.cards.perDollar / 20)} />
        </ul>
        {all.total.unpriced ? <p className="mt-3 text-sm text-muted">{c.unpricedNote(tokens(all.total.unpriced))}</p> : null}
      </section>

      <details className="mt-5 rounded-lg border border-line bg-raised px-3 py-2">
        <summary className="cursor-pointer text-sm font-semibold text-ink">{c.pricesTitle}</summary>
        <p className="mt-2 text-sm text-muted">{c.pricesNote(PRICES_CHECKED)}</p>
        <table className="mt-2 w-full text-sm">
          <thead><tr className="text-left text-muted"><th scope="col" className="py-1 font-semibold">{c.model}</th><th scope="col" className="py-1 text-right font-semibold">{c.perMillionIn}</th><th scope="col" className="py-1 text-right font-semibold">{c.perMillionCached}</th><th scope="col" className="py-1 text-right font-semibold">{c.perMillionOut}</th></tr></thead>
          <tbody className="divide-y divide-line">
            {Object.entries(PRICES).map(([id, p]) => (
              <tr key={id}><th scope="row" className="py-1 text-left font-normal text-ink-body">{p.label}</th><td className="py-1 text-right tabular-nums">${p.input}</td><td className="py-1 text-right tabular-nums">${p.cached}</td><td className="py-1 text-right tabular-nums">${p.output}</td></tr>
            ))}
          </tbody>
        </table>
      </details>

      <p className="mt-4 rounded-lg border border-line bg-stone px-3 py-2 text-sm text-muted">{c.rules}</p>
    </Panel>
  );
}
