"use client";

// Work: the pressure map from the Version 3 mockup. Urgency across, reach (people a card names) up, four tinted quadrants.
// Point at or focus a dot for its details and its blast radius; click (or tap twice) to open the card. The drawing is
// sized to its box so text stays readable at every width. The list under it is the accessible version and lights its
// dot on hover. Sealed and done work never gets a dot (src/lib/viz/nodes, src/lib/pressure).
import { DeskEmpty } from "@/components/desk/DeskEmpty";
import { Gauge } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import { useNow } from "@/components/desk/useNow";
import { VizDot, VizFrame, VizLinks, type DotBind, type VizCtx } from "@/components/desk/viz/Viz";
import { QUADRANTS, SOON_DAYS, WIDE_REACH, pressurePoints, type PressurePoint, type Quadrant } from "@/lib/pressure/map";
import { buildNodes, type VizNode } from "@/lib/viz/nodes";
import { proposalProject } from "@/lib/projects/summary";
import type { Item } from "@/lib/data/types";
import { copy } from "@/ui/copy";

/** Quadrant tints. Each always has its name and rule written inside it. */
export const QUAD_TINT: Record<Quadrant, string> = { act: "var(--danger-soft)", clear: "var(--warn-soft)", protect: "var(--w-ex)", warm: "var(--ok-soft)" };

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

export default function PressureMap({ items }: { items: Item[] }) {
  const desk = useDesk();
  const now = useNow();
  const props = desk.project === null ? desk.proposals : desk.proposals.filter((p) => proposalProject(p, desk.meetings) === desk.project);
  const raw = buildNodes(items, props);
  const pts = now ? pressurePoints(raw.map((n) => ({ id: n.id, title: n.title, dueDate: n.dueDate, sealed: false, done: false, kind: n.kind, reach: n.people.length, fn: n.fn })), now).sort(order) : [];
  const byId = new Map(raw.map((n) => [n.id, n]));
  const nodes: VizNode[] = pts.map((p) => byId.get(p.id)!).filter(Boolean);
  const pt = new Map(pts.map((p) => [p.id, p]));

  const drawing = (ctx: VizCtx, bind: DotBind) => {
    const W = Math.max(300, ctx.width);
    const narrow = W < 560;
    const H = Math.round((narrow ? 420 : ctx.expanded ? 560 : 460) * (ctx.expanded ? ctx.zoom : 1));
    const DOT = narrow ? 10 : 11;
    const st = DOT * 2 + 6;
    const m = { l: narrow ? 40 : 56, r: 18, t: 18, b: 56 };
    const iw = Math.max(0, W - m.l - m.r), ih = H - m.t - m.b;
    // The no-date band keeps a fixed, modest width; the dated range gets the rest, so a wide screen spreads the dates.
    const nd = Math.min(iw * 0.16, 120), gap = 6;
    const X = (v: number) => (v <= 0 && v >= -4 && v !== 0 ? m.l + ((v + 4) / 4) * nd : m.l + nd + gap + (v / 21) * (iw - nd - gap));
    const Y = (v: number) => m.t + ih - ((v - 0.5) / 4) * ih;
    // Place dots, nudging any that would sit on top of another within its own band.
    const placed: { id: string; x: number; y: number }[] = [];
    pts.forEach((p, k) => {
      const x0 = p.x === null ? X(-2) : X(p.x), y0 = Y(p.y);
      const tries: [number, number][] = [[0, 0], [st, 0], [-st, 0], [st / 2, -18], [-st / 2, 18], [st / 2, 18], [-st / 2, -18], [1.5 * st, 0], [-1.5 * st, 0], [st, -18], [-st, 18], [st, 18], [-st, -18], [2 * st, 0], [-2 * st, 0]];
      const free = tries.find(([dx, dy]) => placed.every((o) => Math.hypot(o.x - (x0 + dx), o.y - (y0 + dy)) >= st));
      const [dx, dy] = free ?? [((k % 3) - 1) * 8, 0];
      // Clamp to the dot's own band: a dated dot never slides into the no-date band, or the other way round.
      const [lo, hi] = p.x === null ? [X(-4) + DOT + 4, X(-4) + nd - DOT - 4] : [X(0) + DOT + 4, Math.min(X(21), W - m.r - DOT)];
      placed.push({ id: p.id, x: Math.min(hi, Math.max(lo, x0 + dx)), y: Math.min(m.t + ih - DOT - 4, Math.max(m.t + DOT + 4, y0 + dy)) });
    });
    const at = new Map(placed.map((p) => [p.id, { x: p.x, y: p.y }]));
    const xs = X(21 - SOON_DAYS), ys = Y(WIDE_REACH - 0.5);
    const quads: [Quadrant, number, number, number, number][] = [
      ["protect", X(0), m.t, xs, ys], ["act", xs, m.t, X(21), ys],
      ["warm", X(0), ys, xs, m.t + ih], ["clear", xs, ys, X(21), m.t + ih],
    ];
    return (
      <svg width={W} height={H} className="block">
        <g aria-hidden>
          {quads.map(([q, x1, y1, x2, y2]) => <rect key={q} x={x1} y={y1} width={x2 - x1} height={y2 - y1} fill={QUAD_TINT[q]} stroke="var(--line-strong)" strokeOpacity={0.6} />)}
          <rect x={X(-4)} y={m.t} width={nd} height={ih} rx={8} fill="var(--stone)" stroke="var(--line-strong)" strokeDasharray="3 4" />
          <text x={X(-2)} y={m.t + ih - 10} textAnchor="middle" className="fill-muted text-[12.5px] font-semibold">{copy.pressure.noDate}</text>
          {quads.map(([q, x1, y1, x2, y2]) => {
            const right = q === "act" || q === "clear";
            const tx = right ? x2 - 10 : x1 + 10;
            const top = q === "act" || q === "protect";
            const ty = top ? y1 + 20 : y2 - (narrow ? 10 : 24);
            const n = pts.filter((p) => p.quadrant === q).length;
            return (
              <g key={`l-${q}`}>
                <text x={tx} y={ty} textAnchor={right ? "end" : "start"} className="fill-ink text-[13px] font-bold">{`${copy.pressure.quadrants[q].name} ${n}`}</text>
                {!narrow ? <text x={tx} y={ty + 15} textAnchor={right ? "end" : "start"} className="fill-ink-body text-[12.5px]">{copy.pressure.quadrants[q].rule}</text> : null}
              </g>
            );
          })}
          {[0, 7, 14, 21].map((v, k) => (
            <g key={v}>
              <line x1={X(v)} y1={m.t + ih} x2={X(v)} y2={m.t + ih + 5} stroke="var(--line-strong)" />
              <text x={X(v)} y={m.t + ih + 19} textAnchor={v === 21 ? "end" : v === 0 ? "start" : "middle"} className="fill-muted text-[12.5px]">{copy.pressure.ticks[k]}</text>
            </g>
          ))}
          {[1, 2, 3, 4].map((t) => <text key={t} x={m.l - 10} y={Y(t) + 4} textAnchor="end" className="fill-muted text-[12.5px]">{t === 4 ? copy.pressure.mostPeople : t}</text>)}
          <text x={(X(0) + X(21)) / 2} y={H - 10} textAnchor="middle" className="fill-ink-body text-[13px] font-semibold">{copy.pressure.across}</text>
          <text transform={`translate(12 ${m.t + ih / 2}) rotate(-90)`} textAnchor="middle" className="fill-ink-body text-[13px] font-semibold">{copy.pressure.up}</text>
        </g>
        <VizLinks ctx={ctx} at={at} />
        {nodes.map((n, k) => <VizDot key={n.id} n={n} k={k} x={at.get(n.id)!.x} y={at.get(n.id)!.y} r={DOT} ctx={ctx} bind={bind} />)}
      </svg>
    );
  };

  const keyExtra = (
    <>
      <p className="mt-3 text-sm font-semibold text-muted">{copy.pressure.quadsKey}</p>
      <ul className="mt-1.5 grid grid-cols-1 gap-1.5 text-sm text-ink-body sm:grid-cols-2">
        {QUADRANTS.map((q) => (
          <li key={q} className="flex items-center gap-1.5">
            <span aria-hidden className="size-3.5 shrink-0 rounded-[2px] border border-line-strong" style={{ background: QUAD_TINT[q] }} />
            <span><span className="font-semibold">{copy.pressure.quadrants[q].name}</span>: {copy.pressure.quadrants[q].rule}</span>
          </li>
        ))}
      </ul>
    </>
  );

  return (
    <VizFrame
      id="pressure-map" title={copy.pressure.title} icon={Gauge} note={copy.pressure.note} empty={<DeskEmpty>{copy.pressure.empty}</DeskEmpty>}
      nodes={nodes} now={now} maxInline={4000} drawing={drawing} keyExtra={keyExtra}
      why={(n) => { const q = copy.pressure.quadrants[pt.get(n.id)?.quadrant ?? "warm"]; return copy.pressure.why(q.name, q.rule); }}
      groups={QUADRANTS.map((q) => {
        const Q = copy.pressure.quadrants[q];
        const ids = nodes.filter((n) => pt.get(n.id)?.quadrant === q).map((n) => n.id);
        return {
          key: q, ids,
          head: (
            <>
              <h3 className="flex items-center gap-2.5">
                <QuadIcon q={q} />
                <span className="font-semibold text-ink">{Q.name}</span>
                <span className="ml-auto text-sm text-muted tabular-nums">{copy.pressure.count(ids.length)}</span>
              </h3>
              <p className="mt-0.5 text-sm text-muted">{Q.rule}. {Q.note}</p>
            </>
          ),
        };
      })}
      counts={QUADRANTS.map((q) => ({
        key: q, label: copy.pressure.quadrants[q].name, value: nodes.filter((n) => pt.get(n.id)?.quadrant === q).length,
        swatch: <QuadIcon q={q} />,
      }))}
      footer={nodes.length ? (
        <div className="mt-4 border-t border-line pt-4">
          <h3 className="font-semibold text-ink">{copy.pressure.howTitle}</h3>
          <ul className="mt-2 flex flex-col gap-1.5 text-sm text-ink-body">
            <li>{copy.pressure.howAcross}</li>
            <li>{copy.pressure.howUp}</li>
            <li>{copy.pressure.howSplit}</li>
            <li>{copy.pressure.howMarks}</li>
          </ul>
        </div>
      ) : null}
    />
  );
}
