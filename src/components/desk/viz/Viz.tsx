"use client";

// Shared frame for the due radar and the pressure map. One place owns what a dot does:
// point or focus for a tooltip and the blast radius, click (or a second tap) to open the card, Enter from the keyboard.
// The frame also owns the key, the blast radius panel next to the drawing, the list (the accessible version, which
// highlights its dot on hover) and the enlarged view in a native <dialog> with filters, search, zoom and focus.
// Sealed work never becomes a node (src/lib/viz/nodes), so nothing here can show it. Reach is a count, never a rating.
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRight, Crosshair, Maximize2, Search, X, ZoomIn, ZoomOut, type LucideIcon } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import { Button, Chip, FunctionChip, Panel, areaName, selectClass, fieldClass } from "@/ui/kit";
import { NO_FILTER, areasOf, blastOf, blockCounts, isFiltered, isLate, matches, ownersOf, type Blast, type StatusFilter, type VizFilter, type VizNode } from "@/lib/viz/nodes";
import { daysUntil, shortDate } from "@/ui/format";
import { copy } from "@/ui/copy";
import { landOn } from "@/lib/land/land";

const V = copy.viz;
export const MARK: Record<string, string> = { TA: "--w-ta-mark", ON: "--w-on-mark", TR: "--w-tr-mark", PY: "--w-py-mark", PD: "--w-pd-mark", ER: "--w-er-mark", EX: "--w-ex-mark", OPS: "--w-ops-mark", OFF: "--w-off-mark" };
export const markOf = (fn: string) => `var(${MARK[fn] ?? "--muted"})`;
/** Soft tint and its dark ink for an area: the number on a card dot sits on these, so it always passes contrast. */
export const tintOf = (fn: string) => (MARK[fn] ? `var(${MARK[fn].replace("-mark", "")})` : "var(--stone)");
export const inkOf = (fn: string) => (MARK[fn] ? `var(${MARK[fn].replace("-mark", "-ink")})` : "var(--ink)");
const ZOOMS = [1, 1.25, 1.5, 2] as const;

export type DotState = "self" | "blocks" | "waits" | "dim" | "hidden" | "normal";
export type VizCtx = {
  nodes: VizNode[];
  now: Date;
  expanded: boolean;
  /** Width the drawing may use, in px, zoom included. */
  width: number;
  zoom: number;
  blast: Blast;
  /** The id the drawing highlights right now. */
  hot: string | null;
  holds: Map<string, number>;
  state(id: string): DotState;
};

/** Everything a tooltip says, in one sentence, for the dot's accessible name. */
function describe(n: VizNode, k: number, now: Date, why: string, holds: number, byId: Map<string, VizNode>): string {
  const days = n.dueDate ? daysUntil(n.dueDate, now) : null;
  const w = n.waitsOn ? byId.get(n.waitsOn) : undefined;
  return [
    `${k + 1}. ${n.title}`,
    `${V.tip.area}: ${areaName(n.fn)}`,
    `${V.tip.status}: ${V.status[n.status]}`,
    `${V.tip.owner}: ${n.owner ?? V.tip.noOwner}`,
    `${V.tip.due}: ${V.due(days, shortDate(n.dueDate))}`,
    w ? `${V.tip.waitsOn}: ${w.title}` : null,
    holds ? `${V.tip.holds}: ${V.cards(holds)}` : null,
    `${V.tip.why}: ${why}`,
  ].filter(Boolean).join(". ");
}

/* ---------- The dot: one look for both drawings ---------- */
export function VizDot({ n, k, x, y, r, ctx, bind }: { n: VizNode; k: number; x: number; y: number; r: number; ctx: VizCtx; bind: DotBind }) {
  const s = ctx.state(n.id);
  const m = markOf(n.fn);
  const filled = n.kind === "card";
  const late = isLate(n, ctx.now);
  const holds = ctx.holds.get(n.id) ?? 0;
  const live = s !== "hidden";
  return (
    <>
    <g transform={`translate(${x} ${y})`} {...(live ? bind(n, k) : { "aria-hidden": true })}
      className={`viz-dot ${live ? "cursor-pointer" : "pointer-events-none"}`}
      style={{ opacity: s === "hidden" ? 0.07 : s === "dim" ? 0.28 : 1, transition: "opacity .2s ease" }}>
      <g className="motion-safe:animate-[radar-in_.35s_ease-out_both]" style={{ animationDelay: `${Math.min(k * 40, 700)}ms` }}>
        {/* Halo: blast radius first, then late, then a gap. Each also has a word in the key and the tooltip. */}
        {s === "self" ? <circle r={r + 7} fill="none" stroke="var(--ink)" strokeWidth={2} /> : null}
        {s === "blocks" ? <circle r={r + 6} fill="var(--danger-soft)" stroke="var(--danger)" strokeWidth={1.5} /> : null}
        {s === "waits" ? <circle r={r + 6} fill="var(--laurel-soft)" stroke="var(--laurel)" strokeWidth={1.5} strokeDasharray="3 2" /> : null}
        {s !== "blocks" && s !== "waits" && s !== "self" && late ? <circle r={r + 4.5} fill="none" stroke="var(--danger)" strokeWidth={2} /> : null}
        {s !== "blocks" && s !== "waits" && s !== "self" && !late && !n.complete ? <circle r={r + 4.5} fill="none" stroke="var(--warn)" strokeWidth={1.5} strokeDasharray="2.5 2.5" /> : null}
        <circle r={r} fill={filled ? tintOf(n.fn) : "var(--raised)"} stroke={m} strokeWidth={filled ? 3 : 2.5} strokeDasharray={filled ? undefined : "3 2.5"} />
        <text y={4} textAnchor="middle" aria-hidden className="pointer-events-none select-none text-[11px] font-bold" style={{ fill: filled ? inkOf(n.fn) : "var(--ink)" }}>{k + 1}</text>
        {/* Focus: a 2 px ring, shown only for keyboard focus (globals: .viz-dot:focus-visible .viz-focus). */}
        <circle className="viz-focus" r={r + 9} fill="none" stroke="var(--laurel)" strokeWidth={2} />
      </g>
    </g>
    {/* The holds-up badge sits outside the button so its digit never joins the dot's visible name; the label says it in words. */}
    {holds ? (
      <g transform={`translate(${x} ${y})`} aria-hidden className="pointer-events-none" style={{ opacity: s === "hidden" ? 0.07 : s === "dim" ? 0.28 : 1, transition: "opacity .2s ease" }}>
        <g className="motion-safe:animate-[radar-in_.35s_ease-out_both]" style={{ animationDelay: `${Math.min(k * 40, 700) + 150}ms` }}>
          <g transform={`translate(${r * 0.78} ${-r * 0.78})`}>
            <rect x={-1} y={-8} width={holds > 9 ? 18 : 14} height={14} rx={2} fill="var(--danger)" stroke="var(--raised)" strokeWidth={1.5} />
            <text x={holds > 9 ? 8 : 6} y={3} textAnchor="middle" className="pointer-events-none fill-[var(--raised)] text-[9.5px] font-bold">{holds}</text>
          </g>
        </g>
      </g>
    ) : null}
    </>
  );
}

/* ---------- Waits-on lines: faint for every link, strong inside the blast radius ---------- */
export function VizLinks({ ctx, at }: { ctx: VizCtx; at: Map<string, { x: number; y: number }> }) {
  const strong = new Set(ctx.blast.links.map(([a, b]) => `${a}>${b}`));
  const up = new Set(ctx.blast.waitsOn);
  const pairs = ctx.nodes.filter((n) => n.waitsOn && at.has(n.id) && at.has(n.waitsOn)).map((n) => [n.id, n.waitsOn!] as const);
  return (
    <g aria-hidden className="pointer-events-none">
      <defs>
        <marker id={`arrow-${ctx.expanded ? "x" : "i"}`} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0L8 4L0 8z" fill="context-stroke" />
        </marker>
      </defs>
      {pairs.map(([from, to]) => {
        const a = at.get(from)!, b = at.get(to)!;
        const on = strong.has(`${from}>${to}`);
        const isUp = on && (up.has(to) && (from === ctx.hot || up.has(from)));
        const hidden = ctx.state(from) === "hidden" || ctx.state(to) === "hidden";
        // Bend the line a little so two links between neighbours never overlap.
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
        const cx = mx - (dy / len) * Math.min(40, len / 4), cy = my + (dx / len) * Math.min(40, len / 4);
        // Stop short of the target dot so the arrow tip shows.
        const ex = b.x - ((b.x - cx) / Math.hypot(b.x - cx, b.y - cy)) * 18, ey = b.y - ((b.y - cy) / Math.hypot(b.x - cx, b.y - cy)) * 18;
        return (
          <path key={`${from}>${to}`} d={`M${a.x} ${a.y}Q${cx} ${cy} ${ex} ${ey}`} fill="none"
            stroke={on ? (isUp ? "var(--laurel)" : "var(--danger)") : "var(--muted)"} strokeWidth={on ? 2 : 1.25}
            strokeOpacity={hidden ? 0 : on ? 0.95 : ctx.hot ? 0.12 : 0.4} strokeDasharray={on && !isUp ? undefined : "4 3"}
            markerEnd={`url(#arrow-${ctx.expanded ? "x" : "i"})`}
            className={on ? "motion-safe:animate-[viz-draw_.45s_ease-out_both]" : undefined}
            style={{ transition: "stroke-opacity .2s ease" }} />
        );
      })}
    </g>
  );
}

export type DotBind = (n: VizNode, k: number) => Record<string, unknown>;

type Props = {
  id: string;
  title: string;
  icon: LucideIcon;
  note: ReactNode;
  empty: ReactNode;
  nodes: VizNode[];
  now: Date | null;
  why: (n: VizNode) => string;
  /** The drawing. Spread bind(n, k) on each dot (VizDot does it). */
  drawing: (ctx: VizCtx, bind: DotBind) => ReactNode;
  /** Extra key rows only this drawing needs (bands, quadrants). */
  keyExtra?: ReactNode;
  /** The list under the drawing: groups of node ids with a heading. */
  groups: { key: string; head: ReactNode; ids: string[] }[];
  /** Under the list (the pressure map's reading guide). */
  footer?: ReactNode;
  /** The headline counts, shown as a row above the drawing so they are the first thing read, not a footnote. */
  counts?: { key: string; label: string; value: number; swatch: ReactNode }[];
  /** Max drawing width inline (px). */
  maxInline: number;
};

export function VizFrame(p: Props) {
  const [open, setOpen] = useState(false);
  const dlg = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dlg.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  const meta = p.nodes.length && p.now ? (
    <Button variant="quiet" size="sm" icon={Maximize2} aria-label={V.enlargeLabel(p.title.toLowerCase())} title={V.enlargeLabel(p.title.toLowerCase())} onClick={() => setOpen(true)}>
      {V.enlarge}
    </Button>
  ) : null;
  return (
    <Panel title={p.title} icon={p.icon} id={p.id} meta={meta}>
      <p className="-mt-1 mb-3 text-sm text-muted">{p.note}</p>
      {!p.now ? null : p.nodes.length === 0 ? p.empty : <VizBody {...p} now={p.now} expanded={false} />}
      <dialog
        ref={dlg}
        aria-labelledby={`${p.id}-x-title`}
        onClose={() => setOpen(false)}
        onClick={(e) => { if (e.target === dlg.current) setOpen(false); }}
        className="viz-dialog fixed inset-0 m-auto h-[min(100dvh,1100px)] max-h-none w-[min(100vw,1600px)] max-w-none overflow-hidden border border-line bg-surface p-0 text-ink shadow-2 backdrop:bg-[rgb(22_24_28/0.45)] sm:h-[calc(100dvh-32px)] sm:w-[calc(100vw-32px)] sm:rounded-xl"
      >
        {open && p.now ? (
          <div className="flex h-full flex-col">
            <div className="flex items-center gap-3 border-b border-line bg-raised px-5 py-3">
              <p.icon size={18} aria-hidden className="text-muted" />
              <h2 id={`${p.id}-x-title`} className="text-lg font-bold">{p.title}</h2>
              <Button variant="icon" size="sm" icon={X} aria-label={V.close} className="ml-auto" onClick={() => setOpen(false)} />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
              <VizBody {...p} now={p.now} expanded />
            </div>
          </div>
        ) : null}
      </dialog>
    </Panel>
  );
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // A zero width (hidden for a moment) keeps the last drawing instead of replaying it.
    const ro = new ResizeObserver(([e]) => { const v = Math.round(e.contentRect.width); if (v > 0) setW(v); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

type Tip = { id: string; x: number; y: number; above: boolean; pinned: boolean; w: number };

function VizBody(p: Props & { now: Date; expanded: boolean }) {
  const desk = useDesk();
  const router = useRouter();
  const path = usePathname();
  const [wrap, W] = useWidth();
  const stage = useRef<HTMLDivElement>(null);
  const ptr = useRef<string>("mouse");
  const [hot, setHot] = useState<string | null>(null);
  const [tip, setTip] = useState<Tip | null>(null);
  const [last, setLast] = useState<string | null>(null);
  const [filter, setFilter] = useState<VizFilter>(NO_FILTER);
  const [zoom, setZoom] = useState(1);
  const [only, setOnly] = useState(false);
  const [coarse, setCoarse] = useState(false);
  useEffect(() => { queueMicrotask(() => setCoarse(window.matchMedia?.("(pointer: coarse)").matches ?? false)); }, []);

  const byId = useMemo(() => new Map(p.nodes.map((n) => [n.id, n])), [p.nodes]);
  const holds = useMemo(() => blockCounts(p.nodes), [p.nodes]);
  const focusId = hot ?? (tip?.pinned ? tip.id : null);
  const blast = useMemo(() => blastOf(p.nodes, focusId), [p.nodes, focusId]);
  const lastBlast = useMemo(() => blastOf(p.nodes, last), [p.nodes, last]);
  const onlySet = useMemo(() => (only && last && byId.has(last) ? new Set([last, ...lastBlast.blocks, ...lastBlast.waitsOn]) : null), [only, last, lastBlast, byId]);
  const shown = useCallback((n: VizNode) => (!p.expanded || matches(n, filter, p.now)) && (!onlySet || onlySet.has(n.id)), [p.expanded, filter, p.now, onlySet]);

  const ctx: VizCtx = {
    nodes: p.nodes, now: p.now, expanded: p.expanded, zoom,
    width: Math.round(Math.min(W, p.expanded ? Math.max(W, 0) : p.maxInline) * zoom),
    blast, hot: focusId, holds,
    state: (id) => {
      const n = byId.get(id);
      if (!n || !shown(n)) return "hidden";
      if (!focusId) return "normal";
      if (id === focusId) return "self";
      if (blast.blocks.includes(id)) return "blocks";
      if (blast.waitsOn.includes(id)) return "waits";
      return "dim";
    },
  };

  const place = (id: string, el: Element | null, pinned: boolean) => {
    const box = stage.current?.getBoundingClientRect();
    const r = el?.getBoundingClientRect();
    if (!box || !r) { setTip(null); return; }
    const x = r.left + r.width / 2 - box.left, y = r.top + r.height / 2 - box.top;
    setTip({ id, x, y, above: y > 230, pinned, w: box.width });
  };
  const goTo = (n: VizNode) => {
    if (n.kind === "card") { desk.openItem(n.id); return; }
    // A proposal lives on Intake: land on that exact proposal (scroll to it, post-it glow), not just the list.
    if (p.expanded) dlgClose();
    landOn({ id: n.id, kind: "item" });
    if (path !== "/intake") router.push("/intake");
  };
  const dlgClose = () => (stage.current?.closest("dialog") as HTMLDialogElement | null)?.close();
  const enter = (id: string, el: Element | null, pinned = false) => { setHot(id); setLast(id); if (el) place(id, el, pinned); };
  const leave = (id: string) => { setHot((h) => (h === id ? null : h)); setTip((t) => (t && t.id === id && !t.pinned ? null : t)); };

  const bind: DotBind = (n, k) => ({
    role: "button",
    tabIndex: 0,
    "aria-label": describe(n, k, p.now, p.why(n), holds.get(n.id) ?? 0, byId),
    "data-viz-dot": n.id,
    onPointerDown: (e: RPointerEvent) => { ptr.current = e.pointerType; },
    onPointerEnter: (e: RPointerEvent) => { if (e.pointerType === "mouse") enter(n.id, e.currentTarget); },
    onPointerLeave: (e: RPointerEvent) => { if (e.pointerType === "mouse") leave(n.id); },
    onFocus: (e: React.FocusEvent) => enter(n.id, e.currentTarget, tip?.pinned && tip.id === n.id),
    onBlur: () => leave(n.id),
    onClick: (e: React.MouseEvent) => {
      // Touch: the first tap shows the details and the blast radius, the second opens.
      if (ptr.current !== "mouse" && !(tip?.pinned && tip.id === n.id)) { enter(n.id, e.currentTarget, true); return; }
      ptr.current = "mouse";
      goTo(n);
    },
    onKeyDown: (e: KeyboardEvent) => {
      ptr.current = "mouse";
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); goTo(n); }
      if (e.key === "Escape" && tip) { e.preventDefault(); e.stopPropagation(); setTip(null); }
    },
  });

  // A row or dot that vanishes under the cursor (live sync, a filter) never fires leave or blur: drop its highlight.
  useEffect(() => {
    if (!hot) return;
    const n = byId.get(hot);
    if (!n || !shown(n)) queueMicrotask(() => setHot((h) => (h === hot ? null : h)));
  }, [hot, byId, shown]);

  const visible = p.nodes.filter(shown);
  const tipNode = tip ? byId.get(tip.id) : undefined;
  const sel = last ? byId.get(last) : undefined;
  const numberOf = useMemo(() => new Map(p.nodes.map((n, k) => [n.id, k])), [p.nodes]);

  const drawing = (
    <div ref={stage} className="relative" onPointerDown={(e) => { if (!(e.target as Element).closest("[data-viz-dot],[data-viz-tip]")) { setTip(null); setHot(null); } }}>
      <div ref={wrap} className={p.expanded ? "overflow-auto rounded-xl border border-line bg-raised p-2" : "w-full"} onScroll={() => setTip(null)}
        onPointerLeave={() => setTip((t) => (t?.pinned ? t : null))}>
        {W ? (
          <div role="group" aria-label={V.drawingLabel(p.title, visible.length)} className="mx-auto w-fit">
            {p.drawing(ctx, bind)}
          </div>
        ) : <div className="h-80" />}
      </div>
      {tipNode && tip ? <VizTip n={tipNode} k={numberOf.get(tipNode.id) ?? 0} tip={tip} width={tip.w} now={p.now} why={p.why(tipNode)} holds={holds.get(tipNode.id) ?? 0} byId={byId} onOpen={() => goTo(tipNode)} /> : null}
      <p className="mt-2 text-sm text-muted">{coarse ? V.touchHint : V.pointerHint}</p>
    </div>
  );

  const keyBox = <VizKey nodes={p.nodes} extra={p.keyExtra} />;
  const countRow = p.counts?.length ? (
    <ul aria-label={V.countsLabel(p.title)} className={`grid grid-cols-2 gap-2 ${p.counts.length > 3 ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}>
      {p.counts.map((c) => (
        <li key={c.key} className="flex items-center gap-2.5 rounded-lg border border-line bg-raised px-3 py-2">
          {c.swatch}
          <span className="min-w-0">
            <span className="block text-2xl font-bold leading-none tabular-nums text-ink">{c.value}</span>
            <span className="mt-0.5 block text-sm font-semibold leading-tight text-ink-body">{c.label}</span>
          </span>
        </li>
      ))}
    </ul>
  ) : null;
  const blastBox = (
    <BlastPanel sel={sel} k={sel ? numberOf.get(sel.id) ?? 0 : 0} blast={lastBlast} byId={byId} numberOf={numberOf}
      only={only} setOnly={p.expanded ? setOnly : undefined}
      onClear={() => { setLast(null); setOnly(false); setTip(null); }} onOpen={goTo} onHot={(id) => setHot(id)} onCool={(id) => setHot((h) => (h === id ? null : h))} />
  );
  const list = (
    <VizList groups={p.groups} byId={byId} numberOf={numberOf} shown={shown} now={p.now} holds={holds} hot={focusId}
      onHot={(id) => setHot(id)} onCool={(id) => setHot((h) => (h === id ? null : h))} onPick={(id) => setLast(id)} onOpen={goTo} />
  );

  if (!p.expanded) {
    return (
      <div className="@container">
        {countRow ? <div className="mb-4">{countRow}</div> : null}
        {drawing}
        <div className="mt-4 grid grid-cols-1 gap-4 @[600px]:grid-cols-2">
          {keyBox}
          {blastBox}
        </div>
        <div className="mt-4 border-t border-line pt-4">{list}</div>
        {p.footer}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {countRow}
      <Toolbar nodes={p.nodes} filter={filter} setFilter={(f) => { setFilter(f); if (!isFiltered(f)) setOnly(false); }} zoom={zoom} setZoom={setZoom} count={visible.length} />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0">
          {visible.length ? null : <p className="mb-3 rounded-xl border border-line bg-raised p-4 text-sm text-muted">{V.tools.none}</p>}
          {drawing}
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          {blastBox}
          {keyBox}
          <div className="rounded-xl border border-line bg-raised p-4">{list}</div>
        </div>
      </div>
      {p.footer}
    </div>
  );
}

/* ---------- Tooltip: next to the dot, details plus why it sits there ---------- */
function VizTip({ n, k, tip, width, now, why, holds, byId, onOpen }: { n: VizNode; k: number; tip: Tip; width: number; now: Date; why: string; holds: number; byId: Map<string, VizNode>; onOpen: () => void }) {
  const W = 288;
  const left = Math.max(W / 2 + 4, Math.min(width - W / 2 - 4, tip.x));
  const days = n.dueDate ? daysUntil(n.dueDate, now) : null;
  const w = n.waitsOn ? byId.get(n.waitsOn) : undefined;
  const late = days !== null && days < 0;
  const row = (label: string, value: ReactNode) => (
    <div className="grid grid-cols-[92px_minmax(0,1fr)] gap-2"><dt className="text-muted">{label}</dt><dd className="min-w-0 text-ink-body">{value}</dd></div>
  );
  return (
    <div data-viz-tip role="tooltip"
      className={`absolute z-20 w-72 rounded-xl border border-line-strong bg-raised p-3.5 text-sm shadow-2 motion-safe:animate-[fadein_.12s_ease-out_both] ${tip.pinned ? "" : "pointer-events-none"}`}
      style={{ left, transform: "translateX(-50%)", ...(tip.above ? { bottom: `calc(100% - ${tip.y - 22}px)` } : { top: tip.y + 22 }) }}>
      <p className="flex items-start gap-2 font-semibold leading-snug text-ink">
        <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border border-line-strong text-[0.75rem] tabular-nums">{k + 1}</span>
        <span className="min-w-0">{n.title}</span>
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <FunctionChip fn={n.fn} />
        <Chip tone={n.kind === "proposal" ? "laurel" : "neutral"}>{V.status[n.status]}</Chip>
        {late ? <Chip tone="danger">{V.marks.late}</Chip> : !n.complete ? <Chip tone="warn">{V.marks.gap}</Chip> : null}
      </div>
      <dl className="mt-2.5 flex flex-col gap-1">
        {row(V.tip.owner, n.owner ?? <span className="text-muted">{V.tip.noOwner}</span>)}
        {row(V.tip.due, V.due(days, shortDate(n.dueDate)))}
        {w ? row(V.tip.waitsOn, w.title) : null}
        {holds ? row(V.tip.holds, V.cards(holds)) : null}
        {row(V.tip.people, V.tip.peopleList(n.people))}
      </dl>
      <p className="mt-2.5 rounded-lg bg-stone px-2.5 py-1.5 text-sm text-ink-body"><span className="font-semibold">{V.tip.why}: </span>{why}</p>
      {tip.pinned ? (
        <Button variant="primary" size="sm" icon={ArrowRight} className="mt-2.5 w-full" onClick={onOpen}>{n.kind === "card" ? V.tip.open : V.tip.toIntake}</Button>
      ) : null}
    </div>
  );
}

/* ---------- Key: every mark and color has words ---------- */
function Swatch({ children }: { children: ReactNode }) {
  return <svg width="26" height="26" viewBox="-13 -13 26 26" aria-hidden className="shrink-0">{children}</svg>;
}
function VizKey({ nodes, extra }: { nodes: VizNode[]; extra?: ReactNode }) {
  const areas = areasOf(nodes);
  const item = (sw: ReactNode, label: string) => <li className="flex items-center gap-2">{sw}<span>{label}</span></li>;
  return (
    <div className="rounded-xl border border-line bg-stone/50 p-3.5">
      <h3 className="text-sm font-semibold text-ink">{V.legend}</h3>
      <ul className="mt-2 grid grid-cols-1 gap-x-4 gap-y-1.5 text-sm text-ink-body @[420px]:grid-cols-2 sm:grid-cols-2">
        {item(<Swatch><circle r={7} fill="var(--stone-2)" stroke="var(--muted)" strokeWidth={2.5} /></Swatch>, V.marks.card)}
        {item(<Swatch><circle r={7} fill="var(--raised)" stroke="var(--muted)" strokeWidth={2} strokeDasharray="3 2.5" /></Swatch>, V.marks.proposal)}
        {item(<Swatch><circle r={10} fill="none" stroke="var(--warn)" strokeWidth={1.5} strokeDasharray="2.5 2.5" /><circle r={6} fill="var(--muted)" /></Swatch>, V.marks.gap)}
        {item(<Swatch><circle r={10} fill="none" stroke="var(--danger)" strokeWidth={2} /><circle r={6} fill="var(--muted)" /></Swatch>, V.marks.late)}
        {item(<Swatch><circle r={6} fill="var(--muted)" /><rect x={2} y={-11} width={11} height={11} rx={2} fill="var(--danger)" /><text x={7.5} y={-2.5} textAnchor="middle" className="fill-[var(--raised)] text-[8px] font-bold">2</text></Swatch>, V.marks.holds)}
        {item(<Swatch><path d="M-11 4Q0 -8 9 0" fill="none" stroke="var(--muted)" strokeWidth={1.5} strokeDasharray="4 3" /><path d="M6 -3L11 1L6 4z" fill="var(--muted)" /></Swatch>, V.marks.link)}
      </ul>
      {extra}
      <p className="mt-3 text-sm font-semibold text-muted">{V.areas}</p>
      <ul className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1.5 text-sm text-ink-body">
        {areas.map((a) => (
          <li key={a} className="flex items-center gap-1.5"><span className="size-3 shrink-0 rounded-full" style={{ background: markOf(a) }} aria-hidden />{areaName(a)}</li>
        ))}
      </ul>
    </div>
  );
}

/* ---------- Blast radius: next to the drawing, follows the last dot you pointed at ---------- */
function BlastPanel({ sel, k, blast, byId, numberOf, only, setOnly, onClear, onOpen, onHot, onCool }: {
  sel?: VizNode; k: number; blast: Blast; byId: Map<string, VizNode>; numberOf: Map<string, number>;
  only: boolean; setOnly?: (v: boolean) => void; onClear: () => void; onOpen: (n: VizNode) => void; onHot: (id: string) => void; onCool: (id: string) => void;
}) {
  const B = V.blast;
  const mini = (ids: string[], label: string, tone: "danger" | "laurel") => ids.length ? (
    <div className="mt-2.5">
      <p className="text-sm font-semibold text-muted">{label}</p>
      <ul data-row-list className="mt-1">
        {ids.map((id) => {
          const n = byId.get(id);
          if (!n) return null;
          return (
            <li key={id}>
              <button type="button" onClick={() => onOpen(n)} {...rowHover(id, onHot, onCool)}
                className="flex min-h-8 w-full cursor-pointer items-center gap-2 rounded-lg px-1.5 text-left text-sm text-ink-body transition-colors hover:bg-stone active:bg-stone-2">
                <span className={`grid size-5 shrink-0 place-items-center rounded-full text-[0.75rem] font-semibold tabular-nums ${tone === "danger" ? "bg-danger-soft text-danger" : "bg-laurel-soft text-laurel-ink"}`}>{(numberOf.get(id) ?? 0) + 1}</span>
                <span className="min-w-0 flex-1 truncate">{n.title}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  ) : null;
  return (
    <div data-blast-panel className="rounded-xl border border-line bg-raised p-3.5">
      <div className="flex items-center gap-2">
        <Crosshair size={16} aria-hidden className="text-muted" />
        <h3 className="text-sm font-semibold text-ink">{B.title}</h3>
        {sel ? <Button variant="ghost" size="sm" className="ml-auto min-h-8 px-2" onClick={onClear}>{B.clear}</Button> : null}
      </div>
      {!sel ? <p className="mt-2 text-sm text-muted">{B.empty}</p> : (
        <>
          <p className="mt-2 flex items-start gap-2 font-semibold leading-snug text-ink">
            <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border border-line-strong text-[0.75rem] tabular-nums">{k + 1}</span>
            <span className="min-w-0">{sel.title}</span>
          </p>
          <div className="mt-2.5 grid grid-cols-3 gap-2">
            {[[blast.blocks.length, B.holds(blast.blocks.length), "bg-danger-soft text-danger"], [blast.waitsOn.length, B.waits(blast.waitsOn.length), "bg-laurel-soft text-laurel-ink"], [blast.reach.length, B.reach(blast.reach.length), "bg-stone text-ink-body"]].map(([v, label, tone]) => (
              <div key={String(label)} className={`rounded-lg px-2.5 py-2 ${tone}`}>
                <div className="text-xl font-bold tabular-nums leading-none">{v}</div>
                <div className="mt-1 text-sm font-semibold leading-tight">{label}</div>
              </div>
            ))}
          </div>
          {mini(blast.blocks, B.heldUp, "danger")}
          {mini(blast.waitsOn, B.before, "laurel")}
          {blast.reach.length ? (
            <ul className="mt-2.5 flex flex-wrap gap-1.5" aria-label={B.reach(blast.reach.length)}>
              {blast.reach.map((name) => <li key={name}><Chip>{name}</Chip></li>)}
            </ul>
          ) : null}
          <p className="mt-2.5 text-sm text-muted">{B.note}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="primary" size="sm" icon={ArrowRight} onClick={() => onOpen(sel)}>{sel.kind === "card" ? V.tip.open : V.tip.toIntake}</Button>
            {setOnly && (blast.blocks.length || blast.waitsOn.length) ? (
              <Button variant="quiet" size="sm" aria-pressed={only} onClick={() => setOnly(!only)}>{B.only}</Button>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}

/* ---------- Row hover that cannot flicker ----------
   A row's hover only lights its dot. It never changes anything that takes up space, so nothing moves under a resting cursor
   and the pointer cannot bounce between two rows. Only a mouse or pen hovers, and only keyboard focus lights a row on focus, so a tap never leaves one lit, and a row only
   clears the highlight if it is still the one that set it. Rows sit in a [data-row-list], which keeps a 4 px gap between them
   (globals.css), so no pixel belongs to two rows. */
function keyboardFocus(el: HTMLElement) {
  try { return el.matches(":focus-visible"); } catch { return false; } // older engines without :focus-visible
}
function rowHover(id: string, onHot: (id: string) => void, onCool: (id: string) => void, onPick?: (id: string) => void) {
  return {
    onPointerEnter: (e: RPointerEvent) => { if (e.pointerType !== "touch") onHot(id); },
    onPointerLeave: () => onCool(id),
    // Keyboard focus also fills the blast radius panel. A mouse click focuses too, but must not reflow the list mid click.
    // A tap or click also focuses, so only keyboard focus (focus-visible) lights the row; the pointer already did.
    onFocus: (e: React.FocusEvent<HTMLElement>) => { if (!keyboardFocus(e.currentTarget)) return; onHot(id); onPick?.(id); },
    onBlur: () => onCool(id),
  };
}

/* ---------- The list: the accessible version, numbers match the dots; hover lights the dot ---------- */
function VizList({ groups, byId, numberOf, shown, now, holds, hot, onHot, onCool, onPick, onOpen }: {
  groups: Props["groups"]; byId: Map<string, VizNode>; numberOf: Map<string, number>; shown: (n: VizNode) => boolean; now: Date;
  holds: Map<string, number>; hot: string | null; onHot: (id: string) => void; onCool: (id: string) => void; onPick: (id: string) => void; onOpen: (n: VizNode) => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      {groups.map((g) => {
        const ns = g.ids.map((id) => byId.get(id)).filter((n): n is VizNode => !!n && shown(n));
        if (!ns.length) return null;
        return (
          <div key={g.key}>
            {g.head}
            <ol data-row-list className="mt-1">
              {ns.map((n) => {
                const k = numberOf.get(n.id) ?? 0;
                const days = n.dueDate ? daysUntil(n.dueDate, now) : null;
                const late = days !== null && days < 0;
                const h = holds.get(n.id) ?? 0;
                // One source of truth for the lit row: the shared hot id (set by this row, its dot or the panel). No :hover here,
                // so a stale CSS hover can never light a second row next to the one the state lit.
                const cls = "flex min-h-10 w-full items-center gap-2.5 rounded-lg px-1.5 text-left text-sm text-ink-body cursor-pointer transition-colors data-[hot]:bg-stone active:bg-stone-2";
                const body = (
                  <>
                    <span className="grid size-6 shrink-0 place-items-center rounded-full text-[0.75rem] font-semibold tabular-nums"
                      style={n.kind === "card" ? { background: tintOf(n.fn), color: inkOf(n.fn), border: `2px solid ${markOf(n.fn)}` } : { border: `2px dashed ${markOf(n.fn)}`, color: "var(--ink)" }}>{k + 1}</span>
                    <span className="min-w-0 flex-1 truncate">{n.title}</span>
                    {h ? <Chip tone="danger" className="!px-1.5 !text-[0.75rem] !leading-[18px]">{V.blast.holds(h)}</Chip> : null}
                    <span className={`shrink-0 text-xs ${late ? "font-semibold text-danger" : "text-muted"}`}>
                      {n.kind === "proposal" ? V.status.proposal : late ? V.marks.late : shortDate(n.dueDate) ?? copy.radar.noDate}
                    </span>
                  </>
                );
                const ev = { ...rowHover(n.id, onHot, onCool, onPick), "data-hot": hot === n.id ? "" : undefined };
                return (
                  <li key={n.id}>
                    {n.kind === "card"
                      ? <button type="button" title={copy.drawer.open(n.title)} onClick={() => onOpen(n)} className={cls} {...ev}>{body}</button>
                      : <Link href="/intake#needs-yes" title={copy.pressure.toIntake} onClick={(e) => { e.preventDefault(); onOpen(n); }} className={cls} {...ev}>{body}</Link>}
                  </li>
                );
              })}
            </ol>
          </div>
        );
      })}
    </div>
  );
}

/* ---------- Enlarged view tools: search, area, owner, status, zoom ---------- */
function Toolbar({ nodes, filter, setFilter, zoom, setZoom, count }: { nodes: VizNode[]; filter: VizFilter; setFilter: (f: VizFilter) => void; zoom: number; setZoom: (z: number) => void; count: number }) {
  const T = V.tools;
  const owners = ownersOf(nodes);
  const zi = ZOOMS.indexOf(zoom as (typeof ZOOMS)[number]);
  return (
    <div role="group" aria-label={T.label} className="flex flex-col gap-3 rounded-xl border border-line bg-raised p-3.5">
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid min-w-[220px] flex-1 gap-1 text-sm font-medium text-muted">
          {T.search}
          <span className="relative">
            <Search size={16} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
            <input type="search" value={filter.q} onChange={(e) => setFilter({ ...filter, q: e.target.value })} className={`${fieldClass} pl-9`} />
          </span>
        </label>
        <label className="grid min-w-[160px] gap-1 text-sm font-medium text-muted">
          {T.owner}
          <select value={filter.owner ?? "*"} onChange={(e) => setFilter({ ...filter, owner: e.target.value === "*" ? null : e.target.value })} className={selectClass}>
            <option value="*">{T.anyone}</option>
            {owners.map((o) => <option key={o || "none"} value={o}>{o || T.noOwner}</option>)}
          </select>
        </label>
        <label className="grid min-w-[180px] gap-1 text-sm font-medium text-muted">
          {T.status}
          <select value={filter.status} onChange={(e) => setFilter({ ...filter, status: e.target.value as StatusFilter })} className={selectClass}>
            {Object.entries(T.statuses).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <div className="flex items-center gap-1.5" role="group" aria-label={T.zoom(Math.round(zoom * 100))}>
          <Button variant="icon" size="sm" icon={ZoomOut} aria-label={T.zoomOut} disabled={zi <= 0} onClick={() => setZoom(ZOOMS[Math.max(0, zi - 1)])} />
          <span className="w-12 text-center text-sm tabular-nums text-ink-body" aria-live="polite">{T.zoom(Math.round(zoom * 100))}</span>
          <Button variant="icon" size="sm" icon={ZoomIn} aria-label={T.zoomIn} disabled={zi >= ZOOMS.length - 1} onClick={() => setZoom(ZOOMS[Math.min(ZOOMS.length - 1, zi + 1)])} />
          <Button variant="quiet" size="sm" disabled={zoom === 1} onClick={() => setZoom(1)}>{T.fit}</Button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={T.area}>
        <span className="mr-1 text-sm font-medium text-muted">{T.area}</span>
        <Button variant="quiet" size="sm" className="min-h-8" aria-pressed={filter.areas.length === 0} onClick={() => setFilter({ ...filter, areas: [] })}>{T.allAreas}</Button>
        {areasOf(nodes).map((a) => {
          const on = filter.areas.includes(a);
          return (
            <Button key={a} variant="quiet" size="sm" className="min-h-8" aria-pressed={on}
              onClick={() => setFilter({ ...filter, areas: on ? filter.areas.filter((x) => x !== a) : [...filter.areas, a] })}>
              <span className="size-2.5 rounded-full" style={{ background: markOf(a) }} aria-hidden />{areaName(a)}
            </Button>
          );
        })}
        <span className="ml-auto text-sm text-muted tabular-nums" aria-live="polite">{T.showing(count, nodes.length)}</span>
        {isFiltered(filter) ? <Button variant="ghost" size="sm" className="min-h-8" onClick={() => setFilter(NO_FILTER)}>{T.clear}</Button> : null}
      </div>
    </div>
  );
}
