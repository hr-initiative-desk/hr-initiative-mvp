"use client";

// Intake: the due radar from the Version 3 mockup. Open cards and waiting proposals in tinted rings by when they are due.
// Point at or focus a dot for its details and its blast radius; click (or tap twice) to open the card. The list under
// the drawing is the accessible version and lights its dot on hover. Sealed work never gets a dot (src/lib/viz/nodes).
import { DeskEmpty } from "@/components/desk/DeskEmpty";
import { Radar } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import { useNow } from "@/components/desk/useNow";
import { VizDot, VizFrame, VizLinks, type DotBind, type VizCtx } from "@/components/desk/viz/Viz";
import { RINGS, radarPoints } from "@/lib/radar/radar";
import { buildNodes, type VizNode } from "@/lib/viz/nodes";
import { inProject, proposalProject } from "@/lib/projects/summary";
import { copy } from "@/ui/copy";

const R = 180, VB = 206;
/** Band tints, innermost first: this week, next week, later, no date. Each always has its name next to it. */
export const BAND = ["var(--danger-soft)", "var(--warn-soft)", "var(--ok-soft)", "var(--surface)"] as const;

export default function DueRadar() {
  const desk = useDesk();
  const now = useNow();
  const items = inProject(desk.items, desk.project);
  const props = desk.project === null ? desk.proposals : desk.proposals.filter((p) => proposalProject(p, desk.meetings) === desk.project);
  const raw = buildNodes(items, props);
  const pts = now ? radarPoints(raw.map((n) => ({ id: n.id, title: n.title, dueDate: n.dueDate, sealed: false, kind: n.kind, complete: n.complete, fn: n.fn })), now, R) : [];
  const byId = new Map(raw.map((n) => [n.id, n]));
  // Number the dots in radar order (nearest first), so the list and the drawing agree.
  const nodes: VizNode[] = pts.map((p) => byId.get(p.id)!).filter(Boolean);
  const at = new Map(pts.map((p) => [p.id, { x: p.x, y: p.y }]));
  const bucket = new Map(pts.map((p) => [p.id, p.bucket]));
  const counts = [0, 1, 2, 3].map((b) => pts.filter((p) => p.bucket === b).length);

  const drawing = (ctx: VizCtx, bind: DotBind) => {
    const size = Math.max(240, Math.min(ctx.width, ctx.expanded ? 760 * ctx.zoom : ctx.width));
    return (
      <svg viewBox={`${-VB} ${-VB} ${2 * VB} ${2 * VB}`} width={size} height={size} className="block">
        <g aria-hidden>
          {[3, 2, 1, 0].map((k) => (
            <circle key={k} r={R * RINGS[k]} fill={BAND[k]} stroke="var(--line-strong)" strokeOpacity={k === 3 ? 1 : 0.7} strokeDasharray={k === 3 ? "3 5" : undefined} />
          ))}
          {Array.from({ length: 12 }, (_, a) => {
            const t = (a * Math.PI) / 6;
            return <line key={a} x1={R * RINGS[0] * Math.cos(t)} y1={R * RINGS[0] * Math.sin(t)} x2={R * Math.cos(t)} y2={R * Math.sin(t)} stroke="var(--line-strong)" strokeOpacity={0.35} />;
          })}
          <circle r={3} fill="var(--ink)" />
          {RINGS.map((f, k) => {
            const label = `${copy.radar.rings[k]} ${counts[k]}`.toUpperCase();
            const w = label.length * 6.4 + 14;
            const y = -R * f + 11;
            return (
              <g key={k} transform={`translate(0 ${y})`}>
                <rect x={-w / 2} y={-9} width={w} height={17} rx={2} fill="var(--raised)" stroke="var(--line-strong)" />
                <text y={3.5} textAnchor="middle" className="fill-ink-body text-[10px] font-semibold tracking-wider">{label}</text>
              </g>
            );
          })}
        </g>
        <VizLinks ctx={ctx} at={at} />
        {nodes.map((n, k) => <VizDot key={n.id} n={n} k={k} x={at.get(n.id)!.x} y={at.get(n.id)!.y} r={11} ctx={ctx} bind={bind} />)}
      </svg>
    );
  };

  const keyExtra = (
    <>
      <p className="mt-3 text-sm font-semibold text-muted">{copy.radar.bandsKey}</p>
      <ul className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1.5 text-sm text-ink-body">
        {copy.radar.rings.map((name, k) => (
          <li key={name} className="flex items-center gap-1.5">
            <span aria-hidden className={`size-3.5 shrink-0 rounded-[2px] border border-line-strong ${k === 3 ? "border-dashed" : ""}`} style={{ background: BAND[k] }} />{name}
          </li>
        ))}
      </ul>
    </>
  );

  return (
    <VizFrame
      id="radar" title={copy.radar.title} icon={Radar} note={copy.radar.note} empty={<DeskEmpty>{copy.radar.empty}</DeskEmpty>}
      nodes={nodes} now={now} maxInline={460} drawing={drawing} keyExtra={keyExtra}
      why={(n) => copy.radar.why[bucket.get(n.id) ?? 3]}
      groups={[0, 1, 2, 3].map((b) => ({
        key: String(b),
        ids: nodes.filter((n) => bucket.get(n.id) === b).map((n) => n.id),
        head: (
          <h3 className="flex items-center gap-2 text-sm font-semibold text-muted">
            <span aria-hidden className={`size-3 rounded-[2px] border border-line-strong ${b === 3 ? "border-dashed" : ""}`} style={{ background: BAND[b] }} />
            {copy.radar.rings[b]}
            <span className="ml-auto tabular-nums normal-case tracking-normal">{copy.pressure.count(counts[b])}</span>
          </h3>
        ),
      }))}
      counts={copy.radar.rings.map((name, b) => ({
        key: String(b), label: name, value: counts[b],
        swatch: <span aria-hidden className={`size-4 shrink-0 rounded-[2px] border border-line-strong ${b === 3 ? "border-dashed" : ""}`} style={{ background: BAND[b] }} />,
      }))}
    />
  );
}
