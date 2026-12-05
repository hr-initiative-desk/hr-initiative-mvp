"use client";

// Intake: the due radar from the Version 3 mockup. Open cards and waiting proposals in rings by when they are due.
// Filled dots are complete, dashed ones still miss an owner or a date. Dots are numbered to match the list under the
// drawing, which is the accessible version (cards open the drawer). Sealed work never gets a dot (src/lib/radar).
import { DeskEmpty } from "@/components/desk/DeskEmpty";
import { Radar } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import { useNow } from "@/components/desk/useNow";
import { Panel } from "@/ui/kit";
import { RINGS, radarPoints, type RadarInput, type RadarPoint } from "@/lib/radar/radar";
import { shortDate } from "@/ui/format";
import { inProject, proposalProject } from "@/lib/projects/summary";
import { copy } from "@/ui/copy";

const MARK: Record<string, string> = { TA: "--w-ta-mark", ON: "--w-on-mark", TR: "--w-tr-mark", PY: "--w-py-mark", PD: "--w-pd-mark", ER: "--w-er-mark", EX: "--w-ex-mark", OPS: "--w-ops-mark", OFF: "--w-off-mark" };
const R = 180, V = 200;

export default function DueRadar() {
  const desk = useDesk();
  const now = useNow();
  const cards: RadarInput[] = inProject(desk.items, desk.project).filter((i) => i.status !== "done")
    .map((i) => ({ id: i.id, title: i.title, dueDate: i.dueDate, sealed: i.sealed, kind: "card", complete: !!i.ownerName && !!i.dueDate, fn: i.hrFunction }));
  const props: RadarInput[] = (desk.project === null ? desk.proposals : desk.proposals.filter((p) => proposalProject(p, desk.meetings) === desk.project))
    .map((p) => ({ id: p.id, title: p.data.title, dueDate: p.data.due.date, sealed: p.data.sensitivity.level !== "standard", kind: "proposal", complete: !!p.data.owner.name && !!p.data.due.date, fn: p.data.hr_function }));
  const pts = now ? radarPoints([...cards, ...props], now, R) : [];
  const counts = [0, 1, 2, 3].map((b) => pts.filter((p) => p.bucket === b).length);
  const open = (p: RadarPoint) => (p.kind === "card" ? () => desk.openItem(p.id) : undefined);

  return (
    <Panel title={copy.radar.title} icon={Radar} id="radar">
      <p className="-mt-1 mb-2 text-sm text-muted">{copy.radar.note}</p>
      {!now ? null : pts.length === 0 ? <DeskEmpty>{copy.radar.empty}</DeskEmpty> : (
        <>
          {/* The drawing is a picture of the list below, so screen readers get the list and skip the drawing. */}
          <svg viewBox={`${-V} ${-V} ${2 * V} ${2 * V}`} className="mx-auto block h-auto w-full max-w-[420px]" aria-hidden>
            {[...RINGS].reverse().map((f, j) => {
              const k = 3 - j;
              return <circle key={f} r={R * f} fill={k === 0 ? "var(--stone)" : k === 3 ? "none" : "var(--raised)"} stroke={k === 3 ? "var(--line-strong)" : "var(--line)"} strokeDasharray={k === 3 ? "3 5" : undefined} />;
            })}
            {Array.from({ length: 12 }, (_, a) => {
              const t = (a * Math.PI) / 6;
              return <line key={a} x1={R * RINGS[0] * Math.cos(t)} y1={R * RINGS[0] * Math.sin(t)} x2={R * Math.cos(t)} y2={R * Math.sin(t)} stroke="var(--line)" strokeOpacity={0.6} />;
            })}
            {RINGS.map((f, k) => <text key={k} x={0} y={-R * f + 13} textAnchor="middle" className="fill-muted text-[10px] uppercase tracking-wider" stroke="var(--raised)" strokeWidth={3} paintOrder="stroke">{copy.radar.rings[k]}</text>)}
            {pts.map((p, k) => {
              const m = `var(${MARK[p.fn] ?? "--muted"})`;
              return (
                <g key={p.id} transform={`translate(${p.x} ${p.y})`}>
                  <g className="motion-safe:animate-[radar-in_.35s_ease-out_both]" style={{ animationDelay: `${Math.min(k * 50, 800)}ms` }}>
                    {p.kind === "card" ? <circle r={15} fill="none" stroke={m} strokeOpacity={0.4} /> : null}
                    <circle r={11} fill={p.complete ? m : "var(--raised)"} stroke={m} strokeWidth={2.5} strokeDasharray={p.complete ? undefined : "3 2.5"} />
                    <text y={4} textAnchor="middle" className={`text-[11px] font-semibold ${p.complete ? "fill-[var(--raised)]" : "fill-ink"}`}>{k + 1}</text>
                  </g>
                </g>
              );
            })}
          </svg>
          <p className="mt-2 text-sm text-muted">{copy.radar.summary(counts[0], counts[1], counts[2], counts[3])}</p>
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-hidden>
            <li className="flex items-center gap-1.5"><svg width="14" height="14"><circle cx="7" cy="7" r="5" fill="var(--laurel)" /></svg>{copy.radar.legendCard}</li>
            <li className="flex items-center gap-1.5"><svg width="14" height="14"><circle cx="7" cy="7" r="5" fill="var(--raised)" stroke="var(--laurel)" strokeWidth="2" strokeDasharray="3 2.5" /></svg>{copy.radar.legendGap}</li>
          </ul>
          <div className="mt-3 flex flex-col gap-3">
            {[0, 1, 2, 3].filter((b) => counts[b]).map((b) => (
              <div key={b}>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">{copy.radar.rings[b]}</h3>
                <ol className="mt-1 flex flex-col">
                  {pts.map((p, k) => ({ p, k })).filter(({ p }) => p.bucket === b).map(({ p, k }) => {
                    const go = open(p);
                    const when = shortDate(p.dueDate);
                    const body = (
                      <>
                        <span className="grid size-6 shrink-0 place-items-center rounded-full border border-line-strong text-[11px] font-semibold text-ink tabular-nums">{k + 1}</span>
                        <span className="min-w-0 flex-1 truncate">{p.title}</span>
                        <span className="shrink-0 text-xs text-muted">{p.kind === "card" ? (when ?? copy.radar.noDate) : copy.radar.waiting}</span>
                      </>
                    );
                    return (
                      <li key={p.id}>
                        {go ? (
                          <button type="button" onClick={go} title={copy.drawer.open(p.title)} className="flex min-h-9 w-full items-center gap-2.5 rounded-lg px-1.5 text-left text-sm text-ink-body cursor-pointer transition-colors hover:bg-stone active:bg-stone-2 focus-visible:outline-2 focus-visible:outline-[var(--laurel)]">{body}</button>
                        ) : <div className="flex min-h-9 items-center gap-2.5 px-1.5 text-sm text-ink-body">{body}</div>}
                      </li>
                    );
                  })}
                </ol>
              </div>
            ))}
          </div>
        </>
      )}
    </Panel>
  );
}
