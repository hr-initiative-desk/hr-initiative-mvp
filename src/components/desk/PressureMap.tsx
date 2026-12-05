"use client";

// Work: the pressure map from the Version 3 mockup. Urgency across, reach (people a card names) up, four quadrants.
// The drawing is sized to its box so text stays readable at every width. Dots are numbered to match the list under
// it, which is the accessible version (cards open the drawer). Sealed and done work never gets a dot (src/lib/pressure).
import { DeskEmpty } from "@/components/desk/DeskEmpty";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Gauge } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import { useNow } from "@/components/desk/useNow";
import { Panel } from "@/ui/kit";
import { QUADRANTS, SOON_DAYS, WIDE_REACH, pressurePoints, type PressureInput, type PressurePoint, type Quadrant } from "@/lib/pressure/map";
import { people } from "@/lib/ask/answer";
import { proposalProject } from "@/lib/projects/summary";
import { shortDate } from "@/ui/format";
import type { Item } from "@/lib/data/types";
import { copy } from "@/ui/copy";

const MARK: Record<string, string> = { TA: "--w-ta-mark", ON: "--w-on-mark", TR: "--w-tr-mark", PY: "--w-py-mark", PD: "--w-pd-mark", ER: "--w-er-mark", EX: "--w-ex-mark", OPS: "--w-ops-mark", OFF: "--w-off-mark" };

/** The quadrant badge from the mockup: four small squares, the one for this quadrant filled. */
export function QuadIcon({ q }: { q: Quadrant }) {
  const at: Record<Quadrant, [number, number]> = { protect: [1, 1], act: [12, 1], warm: [1, 12], clear: [12, 12] };
  return (
    <svg viewBox="0 0 22 22" width="22" height="22" aria-hidden className="shrink-0">
      {Object.values(at).map(([x, y]) => {
        const on = at[q][0] === x && at[q][1] === y;
        return <rect key={`${x}-${y}`} x={x} y={y} width="9" height="9" rx="2" fill={on ? "var(--laurel)" : "none"} stroke={on ? "var(--laurel)" : "var(--line-strong)"} />;
      })}
    </svg>
  );
}

const order = (a: PressurePoint, b: PressurePoint) =>
  QUADRANTS.indexOf(a.quadrant) - QUADRANTS.indexOf(b.quadrant) || (a.days ?? 9999) - (b.days ?? 9999) || b.reach - a.reach || a.title.localeCompare(b.title);

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // A zero width (hidden for a moment) keeps the last drawing instead of replaying it.
    const ro = new ResizeObserver(([e]) => { const w = Math.round(e.contentRect.width); if (w > 0) setW(w); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

export default function PressureMap({ items }: { items: Item[] }) {
  const desk = useDesk();
  const now = useNow();
  const [box, W] = useWidth();
  const cards: PressureInput[] = items.map((i) => ({ id: i.id, title: i.title, dueDate: i.dueDate, sealed: i.sealed, done: i.status === "done", kind: "card", reach: people(i), fn: i.hrFunction }));
  const props: PressureInput[] = (desk.project === null ? desk.proposals : desk.proposals.filter((p) => proposalProject(p, desk.meetings) === desk.project)).map((p) => {
    const r = p.data.rasci;
    const reach = new Set([r.responsible, r.approve, ...r.consult, ...r.support, ...r.inform].filter(Boolean)).size || (p.data.owner.name ? 1 : 0);
    return { id: p.id, title: p.data.title, dueDate: p.data.due.date, sealed: p.data.sensitivity.level !== "standard", done: false, kind: "proposal", reach, fn: p.data.hr_function };
  });
  const pts = now ? pressurePoints([...cards, ...props], now).sort(order) : [];

  const narrow = W < 560;
  const H = narrow ? 400 : 440;
  const DOT = narrow ? 9 : 11;
  const st = DOT * 2 + 2;
  const m = { l: narrow ? 40 : 56, r: 16, t: 34, b: 56 };
  const iw = Math.max(0, W - m.l - m.r), ih = H - m.t - m.b;
  const X = (v: number) => m.l + ((v + 4) / 25) * iw;
  const Y = (v: number) => m.t + ih - ((v - 0.5) / 4) * ih;
  // Place dots, nudging any that would sit on top of another within its own band.
  const placed: { id: string; x: number; y: number }[] = [];
  pts.forEach((p, k) => {
    const x0 = p.x === null ? X(-2) : X(p.x), y0 = Y(p.y);
    // Sideways first, then a small step up or down that never crosses into the next band or quadrant.
    const tries: [number, number][] = [[0, 0], [st, 0], [-st, 0], [st / 2, -16], [-st / 2, 16], [st / 2, 16], [-st / 2, -16], [1.5 * st, 0], [-1.5 * st, 0], [st, -16], [-st, 16], [st, 16], [-st, -16], [2 * st, 0], [-2 * st, 0]];
    const free = tries.find(([dx, dy]) => placed.every((o) => Math.hypot(o.x - (x0 + dx), o.y - (y0 + dy)) >= st));
    const [dx, dy] = free ?? [((k % 3) - 1) * 8, 0];
    // Clamp to the dot's own band: a dated dot never slides into the no-date band, or the other way round.
    const [lo, hi] = p.x === null ? [X(-4) + DOT, X(0) - DOT] : [X(0) + DOT, Math.min(X(21), W - m.r - DOT)];
    placed.push({ id: p.id, x: Math.min(hi, Math.max(lo, x0 + dx)), y: y0 + dy });
  });
  const at = new Map(placed.map((p) => [p.id, p]));
  const quadLabels: [Quadrant, number, number, "start" | "end"][] = [
    ["protect", X(0.4), m.t + 14, "start"], ["act", X(21), m.t + 14, "end"],
    ["warm", X(0.4), m.t + ih - (narrow ? 6 : 20), "start"], ["clear", X(21), m.t + ih - (narrow ? 6 : 20), "end"],
  ];

  return (
    <Panel title={copy.pressure.title} icon={Gauge} id="pressure-map">
      <p className="-mt-1 mb-2 text-sm text-muted">{copy.pressure.note}</p>
      <div ref={box} className="w-full">
        {!now || !W ? <div style={{ height: H }} /> : pts.length === 0 ? <DeskEmpty>{copy.pressure.empty}</DeskEmpty> : (
          <svg width={W} height={H} aria-hidden className="block">
            <rect x={X(-4)} y={m.t} width={X(0) - X(-4)} height={ih} rx={8} fill="var(--stone)" />
            <text x={X(-2)} y={m.t + ih - 10} textAnchor="middle" className="fill-muted text-[11px]">{copy.pressure.noDate}</text>
            <line x1={X(21 - SOON_DAYS)} y1={m.t} x2={X(21 - SOON_DAYS)} y2={m.t + ih} stroke="var(--line-strong)" strokeDasharray="4 4" />
            <line x1={X(0)} y1={Y(WIDE_REACH - 0.5)} x2={X(21)} y2={Y(WIDE_REACH - 0.5)} stroke="var(--line-strong)" strokeDasharray="4 4" />
            <line x1={X(0)} y1={m.t + ih} x2={X(21)} y2={m.t + ih} stroke="var(--line-strong)" />
            <line x1={X(0)} y1={m.t} x2={X(0)} y2={m.t + ih} stroke="var(--line-strong)" />
            {quadLabels.map(([q, x, y, a]) => (
              <g key={q}>
                <text x={x} y={y} textAnchor={a} className="fill-ink-body text-[13px] font-bold">{copy.pressure.quadrants[q].name}</text>
                {!narrow ? <text x={x} y={y + 15} textAnchor={a} className="fill-muted text-[11px]">{copy.pressure.quadrants[q].rule}</text> : null}
              </g>
            ))}
            {[0, 7, 14, 21].map((v, k) => (
              <g key={v}>
                <line x1={X(v)} y1={m.t + ih} x2={X(v)} y2={m.t + ih + 5} stroke="var(--line-strong)" />
                <text x={X(v)} y={m.t + ih + 19} textAnchor={v === 21 ? "end" : v === 0 ? "start" : "middle"} className="fill-muted text-[11px]">{copy.pressure.ticks[k]}</text>
              </g>
            ))}
            {[1, 2, 3, 4].map((t) => <text key={t} x={m.l - 10} y={Y(t) + 4} textAnchor="end" className="fill-muted text-[11px]">{t === 4 ? copy.pressure.mostPeople : t}</text>)}
            <text x={(X(0) + X(21)) / 2} y={H - 10} textAnchor="middle" className="fill-ink-body text-[12px] font-semibold">{copy.pressure.across}</text>
            <text transform={`translate(12 ${m.t + ih / 2}) rotate(-90)`} textAnchor="middle" className="fill-ink-body text-[12px] font-semibold">{copy.pressure.up}</text>
            {pts.map((p, k) => {
              const c = at.get(p.id)!;
              const mk = `var(${MARK[p.fn] ?? "--muted"})`;
              const filled = p.kind === "card";
              return (
                <g key={p.id} transform={`translate(${c.x} ${c.y})`}>
                  <g className="motion-safe:animate-[radar-in_.35s_ease-out_both]" style={{ animationDelay: `${Math.min(k * 40, 700)}ms` }}>
                    <circle r={DOT} fill={filled ? mk : "var(--raised)"} stroke={mk} strokeWidth={2.5} strokeDasharray={filled ? undefined : "3 2.5"} />
                    <text y={4} textAnchor="middle" className={`${narrow ? "text-[10px]" : "text-[11px]"} font-semibold ${filled ? "fill-[var(--raised)]" : "fill-ink"}`}>{k + 1}</text>
                  </g>
                </g>
              );
            })}
          </svg>
        )}
      </div>
      {pts.length ? (
        <div className="mt-4 grid grid-cols-1 gap-5 border-t border-line pt-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div>
            <h3 className="font-semibold text-ink">{copy.pressure.howTitle}</h3>
            <ul className="mt-2 flex flex-col gap-1.5 text-sm text-ink-body">
              <li>{copy.pressure.howAcross}</li>
              <li>{copy.pressure.howUp}</li>
              <li>{copy.pressure.howSplit}</li>
              <li>{copy.pressure.howMarks}</li>
            </ul>
          </div>
          <div className="flex flex-col gap-3">
            {QUADRANTS.map((q) => {
              const list = pts.map((p, k) => ({ p, k })).filter(({ p }) => p.quadrant === q);
              const Q = copy.pressure.quadrants[q];
              return (
                <div key={q}>
                  <h3 className="flex items-center gap-2.5">
                    <QuadIcon q={q} />
                    <span className="font-semibold text-ink">{Q.name}</span>
                    <span className="ml-auto text-xs text-muted tabular-nums">{copy.pressure.count(list.length)}</span>
                  </h3>
                  <p className="mt-0.5 text-xs text-muted">{Q.rule}. {Q.note}</p>
                  {list.length ? (
                    <ol className="mt-1 flex flex-col">
                      {list.map(({ p, k }) => {
                        const body = (
                          <>
                            <span className="grid size-6 shrink-0 place-items-center rounded-full border border-line-strong text-[11px] font-semibold text-ink tabular-nums">{k + 1}</span>
                            <span className="min-w-0 flex-1 truncate">{p.title}</span>
                            <span className="shrink-0 text-xs text-muted">{p.kind === "card" ? (shortDate(p.dueDate) ?? copy.pressure.noDue) : copy.pressure.waiting}</span>
                          </>
                        );
                        return (
                          <li key={p.id}>
                            {p.kind === "card" ? (
                              <button type="button" onClick={() => desk.openItem(p.id)} title={copy.drawer.open(p.title)} className="flex min-h-9 w-full items-center gap-2.5 rounded-lg px-1.5 text-left text-sm text-ink-body cursor-pointer transition-colors hover:bg-stone active:bg-stone-2">{body}</button>
                            ) : <Link href="/intake#needs-yes" title={copy.pressure.toIntake} className="flex min-h-9 items-center gap-2.5 rounded-lg px-1.5 text-sm text-ink-body transition-colors hover:bg-stone active:bg-stone-2">{body}</Link>}
                          </li>
                        );
                      })}
                    </ol>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </Panel>
  );
}
