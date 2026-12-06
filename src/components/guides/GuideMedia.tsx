"use client";

// Guides media: a screenshot that opens full size in a dialog, a click-through demo with numbered hotspots on a real
// screenshot, and the AI help heat map as a table. Screens are our own captures of the fictional demo desk
// (public/guides, scripts/guide-shots.mjs); hotspot boxes are measured on the real controls when the shots are taken.
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { ChevronLeft, ChevronRight, Maximize2, RotateCcw, X } from "lucide-react";
import { BANDS, gate, type Band } from "@/lib/agentic/risk";
import { LEVELS } from "@/lib/agentic/level";
import { SHOTS, type Spot } from "@/lib/guides/data";
import { agentic } from "@/ui/copy/agentic";
import { guides as C } from "@/ui/copy/guides";
import { Button } from "@/ui/kit";

const src = (file: string) => `/guides/${file}`;

export function Shot({ shot, caption, alt }: { shot: string; caption: string; alt: string }) {
  const info = SHOTS[shot];
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  if (!info) return null;
  // Panels narrower than the column keep their own width, so text in them reads at its real size.
  const narrow = info.width < 640;
  return (
    <>
    <figure className={`guide-shot m-0 grid gap-2 ${narrow ? "max-w-[min(100%,var(--w))]" : ""}`} style={narrow ? ({ "--w": `${info.width}px` } as React.CSSProperties) : undefined}>
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        aria-label={C.shot.open(caption)}
        className="guide-shot-frame group relative block w-full cursor-zoom-in overflow-hidden rounded-xl border border-line bg-stone"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- static captures with known sizes; no optimizer needed */}
        <img src={src(info.file)} alt={alt} loading="lazy" width={info.width} height={info.height} className="block h-auto w-full" />
        <span aria-hidden className="absolute right-3 top-3 grid size-9 place-items-center rounded-full border border-line bg-raised text-ink opacity-0 shadow-1 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">
          <Maximize2 size={16} />
        </span>
      </button>
      <figcaption className="text-sm text-muted">{caption}. <span className="whitespace-nowrap">{C.shot.sample}</span></figcaption>
    </figure>
      <dialog ref={dialog} aria-labelledby={titleId} className="guide-lightbox m-auto max-h-[96dvh] max-w-[min(96vw,1400px)] rounded-xl border border-line bg-raised p-0 text-ink shadow-2 backdrop:bg-[rgb(14_16_19/0.72)]"
        onClick={(e) => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
          <p id={titleId} className="min-w-0 font-semibold">{C.shot.dialog(caption)}</p>
          <Button size="sm" icon={X} onClick={() => dialog.current?.close()} autoFocus>{C.shot.close}</Button>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element -- same capture, full size */}
        <img src={src(info.file)} alt={alt} width={info.width} height={info.height} className="block h-auto max-h-[calc(96dvh-3.5rem)] w-auto max-w-full object-contain" />
      </dialog>
    </>
  );
}

/** A screenshot with numbered hotspots: press a number, or Back and Next, to walk the screen. Arrow keys work too. */
export function Demo({ shot, title, spots }: { shot: string; title: string; spots: readonly Spot[] }) {
  const info = SHOTS[shot];
  const [i, setI] = useState(0);
  const headingId = useId();
  const bodyId = useId();
  const box = useRef<HTMLDivElement>(null);
  // Focus follows the spot only when the reader moved by a hotspot or an arrow key; Back and Next keep their focus.
  const [moved, setMoved] = useState(0);
  useEffect(() => { if (moved) box.current?.querySelector<HTMLButtonElement>(`[data-spot="${i}"]`)?.focus({ preventScroll: true }); }, [i, moved]);
  if (!info) return null;
  const n = spots.length;
  const go = (k: number, focus = false) => { if (focus) setMoved((m) => m + 1); setI(((k % n) + n) % n); };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); go(i + 1, true); }
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); go(i - 1, true); }
  };
  const spot = spots[i];
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  return (
    <section aria-labelledby={headingId} className="guide-demo grid gap-3 rounded-xl border border-line bg-stone p-3 sm:p-4">
      <h4 id={headingId} className="flex items-center gap-2 text-sm font-bold text-ink">
        <span className="rounded-[2px] bg-ai px-2 leading-[22px] text-ai-ink">{C.demo.of(i + 1, n)}</span>{C.demo.label(title)}
      </h4>
      <div ref={box} className="relative overflow-hidden rounded-lg border border-line bg-raised" onKeyDown={onKey}>
        {/* eslint-disable-next-line @next/next/no-img-element -- static capture */}
        <img src={src(info.file)} alt="" width={info.width} height={info.height} className="block h-auto w-full" />
        {spots.map((s, k) => {
          const b = info.targets[s.target];
          if (!b) return null;
          const on = k === i;
          return (
            <span key={s.target}>
              {on ? <span aria-hidden className="guide-spot-ring pointer-events-none absolute rounded-lg" style={{ left: pct(b.x - 4, info.width), top: pct(b.y - 4, info.height), width: pct(b.w + 8, info.width), height: pct(b.h + 8, info.height) }} /> : null}
              <button
                type="button"
                data-spot={k}
                aria-label={C.demo.spot(k + 1, s.title)}
                aria-current={on ? "step" : undefined}
                aria-describedby={on ? bodyId : undefined}
                onClick={() => go(k, true)}
                className={`guide-spot absolute grid size-7 -translate-x-1/2 -translate-y-1/2 cursor-pointer place-items-center rounded-full border-2 text-xs font-bold shadow-1 transition-colors duration-150 max-sm:size-6 ${on ? "border-ink bg-ink text-surface" : "border-raised bg-laurel text-white hover:bg-laurel-ink max-sm:hidden"}`}
                style={{ left: pct(Math.min(b.x + b.w, info.width - 14), info.width), top: pct(Math.max(b.y, 14), info.height) }}
              >
                {k + 1}
              </button>
            </span>
          );
        })}
      </div>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div id={bodyId} aria-live="polite" key={i} className="guide-spot-text min-w-0">
          <p className="font-semibold text-ink">{spot.title}</p>
          <p className="text-sm text-ink-body">{spot.body}</p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" icon={ChevronLeft} onClick={() => go(i - 1)} disabled={i === 0}>{C.demo.back}</Button>
          {i === n - 1
            ? <Button size="sm" icon={RotateCcw} onClick={() => go(0)}>{C.demo.restart}</Button>
            : <Button size="sm" variant="primary" onClick={() => go(i + 1)}>{C.demo.next}<ChevronRight size={16} aria-hidden /></Button>}
        </div>
      </div>
    </section>
  );
}

const GATE_STYLE = { auto: "border-ok bg-ok-soft text-ok", batch: "border-line-strong bg-stone text-ink-body", one: "border-porphyry-line bg-porphyry-soft text-porphyry" } as const;
const BAND_DOT: Record<Band, string> = { minimal: "bg-[#8fbf9f]", low: "bg-[#5fa57a]", medium: "bg-[#d9b45e]", high: "bg-[#c8714f]", critical: "bg-[#9e2a1e]" };

/** The approval heat map as a table, read straight from the code (gate() in src/lib/agentic/risk.ts), so it cannot drift. */
export function HeatMap() {
  const h = C.heat;
  const word = { auto: h.autoShort, batch: h.batchShort, one: h.oneShort } as const;
  return (
    <figure className="m-0 grid gap-2">
      <div className="overflow-x-auto rounded-xl border border-line bg-raised">
        <table className="guide-heat w-full min-w-[520px] border-collapse text-sm">
          <caption className="sr-only">{h.title}</caption>
          <thead>
            <tr className="bg-stone text-left">
              <th scope="col" className="px-3 py-2 font-semibold text-muted">{h.band}</th>
              {LEVELS.map((l) => (
                <th key={l} scope="col" className={`px-3 py-2 font-semibold ${l === "lineup" ? "text-danger" : "text-ink"}`}>{agentic.levels[l].name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {BANDS.map((b, r) => (
              <tr key={b} className="guide-heat-row border-t border-line" style={{ animationDelay: `${r * 70}ms` }}>
                <th scope="row" className="px-3 py-2.5 text-left align-top font-normal">
                  <span className="flex items-center gap-2 font-semibold text-ink"><span aria-hidden className={`size-2.5 rounded-full ${BAND_DOT[b]}`} />{h.bands[b].name}</span>
                  <span className="block text-xs text-muted">{h.bands[b].eg}</span>
                </th>
                {LEVELS.map((l) => {
                  const g = gate(l, b);
                  return (
                    <td key={l} className="px-3 py-2.5 align-top">
                      <span className={`inline-flex whitespace-nowrap rounded-[2px] border px-2 text-xs font-semibold leading-[22px] ${GATE_STYLE[g]}`} title={{ auto: h.auto, batch: h.batch, one: h.one }[g]}>{word[g]}</span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span>{h.caption}</span>
        <span><b className="text-ok">{h.autoShort}</b>: {h.auto}. <b className="text-ink-body">{h.batchShort}</b>: {h.batch}. <b className="text-porphyry">{h.oneShort}</b>: {h.one}.</span>
      </figcaption>
    </figure>
  );
}
