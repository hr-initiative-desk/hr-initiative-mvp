"use client";

// Desk insights (PRD 13.1, board item 32): owner-only, desk totals, 7/30/90 day windows, editable time-saved weights.
// Every number comes from computeInsights, which drops sealed cards first and never keys anything by a person.
import { useEffect, useMemo, useState } from "react";
import { BarChart3, Clock, Gauge, Table2 } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import { areaName, Button, Chip, Empty, Panel, RunWhile } from "@/ui/kit";
import { computeInsights, cleanWeights, DEFAULT_WEIGHTS, WINDOWS, type MeetingStat, type Tile, type Weights, type Window } from "@/lib/insights/metrics";
import { insights as c } from "@/ui/copy/insights";

const WEIGHTS_KEY = "hrid-insight-weights";
const WINDOW_KEY = "hrid-insight-window";
type MeasuredKey = "meetingToBoard" | "timeToDone" | "onTime" | "overdue" | "withOwner";
const MEASURED: MeasuredKey[] = ["meetingToBoard", "timeToDone", "onTime", "overdue", "withOwner"];
const NOT_MEASURED = ["cleanApprovals", "agentSteps", "followUps"] as const;
const BASIS: Record<MeasuredKey, "meetings" | "cards"> = { meetingToBoard: "meetings", timeToDone: "cards", onTime: "cards", overdue: "cards", withOwner: "cards" };

function readWeights(): Weights {
  try { return cleanWeights(JSON.parse(localStorage.getItem(WEIGHTS_KEY) ?? "null")); } catch { return DEFAULT_WEIGHTS; }
}
function readWindow(): Window {
  try { const n = Number(localStorage.getItem(WINDOW_KEY)); return (WINDOWS as readonly number[]).includes(n) ? (n as Window) : 30; } catch { return 30; }
}

function Status({ tile, k }: { tile: Tile; k: MeasuredKey }) {
  if (tile.kind === "not_measured") return <Chip>{c.notMeasured}</Chip>;
  if (tile.n === 0) return <Chip>{c.noData}</Chip>;
  if (k === "timeToDone") return <Chip>{c.baseline}</Chip>;
  return tile.met ? <Chip tone="ok">{c.met}</Chip> : <Chip tone="warn">{c.missed}</Chip>;
}

export default function InsightsPanel() {
  const desk = useDesk();
  const repo = desk.repo;
  const ws = desk.workspaceId;
  const guest = desk.mode === "guest";
  const allowed = desk.role === "owner"; // the guest's "you" is an owner; the colleague view is not
  const [win, setWin] = useState<Window>(30);
  const [weights, setWeights] = useState<Weights>(DEFAULT_WEIGHTS);
  const [stats, setStats] = useState<MeetingStat[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<"chart" | "table">("chart");

  useEffect(() => { queueMicrotask(() => { setWeights(readWeights()); setWin(readWindow()); }); }, []);
  // Refetch when the board changes, so approvals made on another page show up here.
  const boardKey = `${desk.items.length}:${Object.values(desk.history).reduce((n, h) => n + h.length, 0)}`;
  useEffect(() => {
    if (!allowed || !repo || !ws) return;
    let live = true;
    repo.meetingStats(desk.actor.id, ws).then((s) => { if (live) { setStats(s); setFailed(false); } }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [allowed, repo, ws, desk.actor.id, boardKey]);

  const data = useMemo(() => stats ? computeInsights({ items: desk.items, history: desk.history, meetings: stats, now: new Date(), window: win, weights }) : null,
    [stats, desk.items, desk.history, win, weights]);

  if (!allowed) return null;

  const pickWindow = (w: Window) => { setWin(w); try { localStorage.setItem(WINDOW_KEY, String(w)); } catch { /* private mode */ } };
  const setWeight = (k: keyof Weights, v: string) => {
    const next = cleanWeights({ ...weights, [k]: v === "" ? 0 : Number(v) });
    setWeights(next);
    try { localStorage.setItem(WEIGHTS_KEY, JSON.stringify(next)); } catch { /* private mode */ }
  };
  const resetWeights = () => { setWeights(DEFAULT_WEIGHTS); try { localStorage.removeItem(WEIGHTS_KEY); } catch { /* private mode */ } };

  const maxBar = data ? Math.max(1, ...data.trend.flatMap((w) => [w.approved, w.done])) : 1;
  const totals = data ? data.trend.reduce((a, w) => ({ a: a.a + w.approved, d: a.d + w.done }), { a: 0, d: 0 }) : { a: 0, d: 0 };

  return (
    <Panel title={c.title} icon={Gauge} id="insights" meta={guest ? <Chip tone="laurel">{c.demo}</Chip> : undefined}>
      <p className="text-sm text-muted">{c.intro}</p>
      {guest ? <p className="mt-1 text-sm text-muted">{c.demoNote}</p> : null}

      <div role="group" aria-label={c.window} className="mt-4 inline-flex gap-1 rounded-lg border border-line bg-stone p-1">
        {WINDOWS.map((w) => (
          <button key={w} type="button" aria-pressed={win === w} onClick={() => pickWindow(w)}
            className={`inline-flex min-h-9 cursor-pointer items-center rounded-md border px-3 text-sm font-semibold transition-colors duration-150 ${win === w ? "border-laurel bg-laurel-soft text-laurel-ink" : "border-transparent text-ink-body hover:bg-raised active:bg-stone-2"}`}>
            {c.days(w)}
          </button>
        ))}
      </div>

      {failed ? <div className="mt-4"><Empty>{c.failed}</Empty></div> : !data ? <div className="mt-4"><RunWhile on compact label={c.loading} expectMs={1500} testId="insights-run" /></div> : (
        <>
          <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2" data-testid="insight-tiles">
            {MEASURED.map((k) => {
              const tile = data[k];
              const t = c.tiles[k];
              const has = tile.kind === "measured" && tile.n > 0;
              return (
                <li key={k} className="flex flex-col gap-1.5 rounded-xl border border-line bg-raised px-3.5 py-3">
                  <p className="text-sm font-semibold text-ink-body">{t.label}</p>
                  <p className="text-2xl font-semibold tabular-nums text-ink">{has ? t.unit(tile.value) : <span className="text-muted"><span aria-hidden>{"\u00b7"}</span><span className="sr-only">{c.noData}</span></span>}</p>
                  <p className="text-sm text-muted">{t.target}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <Status tile={tile} k={k} />
                    {has ? <span className="text-xs text-muted">{c.basis(tile.n, BASIS[k])}</span> : null}
                  </div>
                </li>
              );
            })}
            {NOT_MEASURED.map((k) => (
              <li key={k} className="flex flex-col gap-1.5 rounded-xl border border-dashed border-line-strong bg-stone px-3.5 py-3">
                <p className="text-sm font-semibold text-ink-body">{c.tiles[k].label}</p>
                <p className="text-sm text-muted">{c.tiles[k].target}</p>
                <div className="flex flex-wrap items-center gap-2"><Chip>{c.notMeasured}</Chip><span className="text-xs text-muted">{c.tiles[k].why}</span></div>
              </li>
            ))}
          </ul>

          <section aria-labelledby="insight-saved" className="mt-5 rounded-xl border border-line bg-laurel-soft px-4 py-3.5" data-testid="insight-saved">
            <div className="flex flex-wrap items-center gap-2">
              <Clock size={18} aria-hidden className="text-laurel-ink" />
              <h3 id="insight-saved" className="font-semibold text-ink">{c.savedTitle}</h3>
              <Chip tone="laurel">{c.savedEstimate}</Chip>
            </div>
            <p className="mt-2 text-3xl font-semibold tabular-nums text-ink">{c.saved(data.saved.minutes)}</p>
            <p className="text-sm text-ink-body">{c.perMeeting(data.saved.perMeeting)}</p>
            <p className="mt-2 text-sm text-ink-body">{c.inputs(data.saved.counts.approved, data.saved.counts.meetings)}</p>
            <p className="mt-1 text-sm text-muted">{c.formula}</p>
            <details className="mt-3 rounded-lg border border-line bg-raised px-3 py-2">
              <summary className="cursor-pointer text-sm font-semibold text-ink">{c.assumptions}</summary>
              <p className="mt-2 text-sm text-muted">{c.assumptionsNote}</p>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {((["approved", "meeting", "review"]) as (keyof Weights)[]).map((k) => (
                  <label key={k} className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink-body">
                    <span>{c.weights[k]}</span>
                    <span className="flex items-center gap-1.5">
                      <input type="number" min={0} max={240} step={1} value={weights[k]} onChange={(e) => setWeight(k, e.target.value)}
                        className="min-h-9 w-16 rounded-lg border border-line-strong bg-raised px-2 text-right tabular-nums text-ink hover:border-muted focus-visible:border-laurel" />
                      <span className="text-muted">{c.minutes}</span>
                    </span>
                  </label>
                ))}
              </div>
              <div className="mt-2"><Button size="sm" onClick={resetWeights}>{c.resetWeights}</Button></div>
            </details>
          </section>

          <section aria-labelledby="insight-trend" className="mt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 id="insight-trend" className="font-semibold text-ink">{c.trendTitle}</h3>
                <p className="text-sm text-muted">{c.trendNote}</p>
              </div>
              <div role="group" aria-label={c.trendViews} className="inline-flex gap-1 rounded-lg border border-line bg-stone p-1">
                {([["chart", c.showChart, BarChart3], ["table", c.showTable, Table2]] as const).map(([v, label, Icon]) => (
                  <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
                    className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md border px-3 text-sm font-semibold transition-colors duration-150 ${view === v ? "border-laurel bg-laurel-soft text-laurel-ink" : "border-transparent text-ink-body hover:bg-raised active:bg-stone-2"}`}>
                    <Icon size={16} aria-hidden />{label}
                  </button>
                ))}
              </div>
            </div>
            {view === "chart" ? (
              <div className="mt-3" data-testid="insight-chart">
                <ul className="flex gap-x-4 text-sm text-ink-body" aria-hidden>
                  <li className="flex items-center gap-1.5"><span className="size-3 rounded-[2px] bg-laurel" />{c.approved}</li>
                  <li className="flex items-center gap-1.5"><span className="size-3 rounded-[2px] bg-ink-body" />{c.done}</li>
                </ul>
                <div role="img" aria-label={c.trendLabel(totals.a, totals.d)} className="mt-2 grid h-32 grid-cols-8 items-end gap-2 border-b border-line">
                  {data.trend.map((w) => (
                    <div key={w.weekStart} className="flex h-full items-end justify-center gap-0.5">
                      <span className="w-2.5 rounded-t-[2px] bg-laurel sm:w-3.5" style={{ height: `${(w.approved / maxBar) * 100}%` }} />
                      <span className="w-2.5 rounded-t-[2px] bg-ink-body sm:w-3.5" style={{ height: `${(w.done / maxBar) * 100}%` }} />
                    </div>
                  ))}
                </div>
                <div className="mt-1 grid grid-cols-8 gap-2 text-center text-[11px] text-muted" aria-hidden>
                  {data.trend.map((w) => <span key={w.weekStart}>{w.weekStart.slice(5).replace("-", "/")}</span>)}
                </div>
              </div>
            ) : (
              <div className="mt-3 overflow-x-auto" data-testid="insight-table">
                <table className="w-full text-sm">
                  <caption className="sr-only">{c.trendTitle}</caption>
                  <thead><tr className="text-left text-muted"><th scope="col" className="py-1.5 font-semibold">{c.weekOf}</th><th scope="col" className="py-1.5 text-right font-semibold">{c.approved}</th><th scope="col" className="py-1.5 text-right font-semibold">{c.done}</th></tr></thead>
                  <tbody className="divide-y divide-line">
                    {data.trend.map((w) => (
                      <tr key={w.weekStart}><th scope="row" className="py-1.5 text-left font-normal text-ink-body"><time dateTime={w.weekStart}>{w.weekStart}</time></th><td className="py-1.5 text-right tabular-nums text-ink">{w.approved}</td><td className="py-1.5 text-right tabular-nums text-ink">{w.done}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section aria-labelledby="insight-areas" className="mt-5">
            <h3 id="insight-areas" className="font-semibold text-ink">{c.areasTitle}</h3>
            {data.byArea.length === 0 ? <div className="mt-2"><Empty>{c.areasEmpty}</Empty></div> : (
              <table className="mt-2 w-full text-sm" data-testid="insight-areas">
                <thead><tr className="text-left text-muted"><th scope="col" className="py-1.5 font-semibold">{c.area}</th><th scope="col" className="py-1.5 text-right font-semibold">{c.done}</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {data.byArea.map((a) => <tr key={a.area}><th scope="row" className="py-1.5 text-left font-normal text-ink-body">{areaName(a.area)}</th><td className="py-1.5 text-right tabular-nums text-ink">{a.done}</td></tr>)}
                </tbody>
              </table>
            )}
            {data.hiddenGroups ? <p className="mt-2 text-sm text-muted">{c.hidden(data.hiddenGroups)}</p> : null}
          </section>

          <p className="mt-4 rounded-lg border border-line bg-stone px-3 py-2 text-sm text-muted">{c.rules}</p>
        </>
      )}
    </Panel>
  );
}
