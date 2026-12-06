"use client";

// One feature, played through in a native <dialog> (focus trap, Escape and an inert page for free, like What's new).
// It plays forward on a timer and stops on the last step; a press on a step, Previous or Next pauses it. Under reduced
// motion it never starts on its own. The scene is a picture (aria-hidden); the numbered captions carry the meaning.
import { useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play, RotateCcw, X } from "lucide-react";
import { features as F, type Feature } from "@/ui/copy/features";
import { useStill } from "@/components/welcome/useStill";
import { STEP_MS, go, open, resume, tick, type Player as P } from "@/lib/features/player";
import { Scene } from "./Scenes";

const T = F.player;

export function Player({ feature, onClose }: { feature: Feature | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  // A press closes the player only when it starts and ends on the backdrop, outside the box: not a drag that ends
  // outside, and not a press on the dialog's own scrollbar (whose target is also the dialog).
  const down = useRef(false);
  const outside = (e: { clientX: number; clientY: number }) => {
    const r = ref.current?.getBoundingClientRect();
    return !!r && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom);
  };
  // Open and close the dialog with the feature. The body is keyed by feature, so a new one starts from step 0.
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (feature && !d.open) d.showModal();
    else if (!feature && d.open) d.close();
  }, [feature]);
  return (
    <dialog ref={ref} aria-labelledby="ft-player-title" onClose={onClose} onPointerDown={(e) => { down.current = outside(e); }}
      onClick={(e) => { if (down.current && outside(e)) ref.current?.close(); down.current = false; }}
      data-testid="feature-player" data-feature={feature?.id}
      className="wl ft ft-dialog m-auto max-h-[calc(100dvh-16px)] w-[min(1040px,calc(100vw-16px))] overflow-y-auto rounded-xl border border-line-strong bg-raised p-0 text-ink shadow-2 backdrop:bg-[#16181C]/55">
      {feature ? <Body key={feature.id} feature={feature} close={() => ref.current?.close()} /> : null}
    </dialog>
  );
}

function Body({ feature, close }: { feature: Feature; close: () => void }) {
  const still = useStill();
  const [p, setP] = useState<P>(() => open(typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches));
  // The live region speaks only after a person moves the player, never on each autoplay tick.
  const [spoken, setSpoken] = useState(false);
  const n = feature.steps.length;
  const move = (f: (x: P) => P) => { setSpoken(true); setP(f); };
  // Reduced motion switched on mid play: stop, since the Pause button goes away.
  if (still && p.playing) setP({ ...p, playing: false });

  useEffect(() => {
    if (!p.playing) return;
    const t = setTimeout(() => setP((x) => tick(x, n)), STEP_MS);
    return () => clearTimeout(t);
  }, [p, n]);

  const end = p.step >= n - 1 && !p.playing;
  return (
        <div className="grid gap-0 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]" data-testid="feature-body" data-step={p.step} data-playing={p.playing ? "" : undefined}>
          <div className="ft-stage wl-dark" aria-hidden>
            <Scene id={feature.id} step={p.step} />
            <span className="ft-stage-sample">{F.sample}</span>
            <span className="ft-progress"><i key={`${p.step}-${p.playing}`} data-run={p.playing ? "" : undefined} style={{ animationDuration: `${STEP_MS}ms` }} /></span>
          </div>
          <div className="flex flex-col p-5 sm:p-6">
            <div className="mb-1 flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold tracking-[.08em] text-laurel-ink uppercase">{feature.kicker}</p>
                <h2 id="ft-player-title" className="mt-1 font-display text-2xl leading-tight font-bold">{feature.title}<span className="text-laurel">.</span></h2>
              </div>
              <button type="button" className="ft-icon" aria-label={T.close} title={T.close} onClick={close}><X size={18} aria-hidden /></button>
            </div>
            <ol className="mt-4 grid gap-1.5" aria-label={T.stepsLabel}>
              {feature.steps.map((c, i) => (
                <li key={c}>
                  <button type="button" className="ft-step" aria-current={i === p.step ? "step" : undefined} aria-label={T.goTo(i + 1, c)} onClick={() => move((x) => go(x, i, n))}>
                    <i aria-hidden>{i + 1}</i><span>{c}</span>
                  </button>
                </li>
              ))}
            </ol>
            <p className="sr-only" aria-live="polite">{spoken ? `${T.stepOf(p.step + 1, n)}: ${feature.steps[p.step]}` : ""}</p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button type="button" className="ft-icon" aria-label={T.prev} title={T.prev} disabled={p.step === 0} onClick={() => move((x) => go(x, x.step - 1, n))}><ChevronLeft size={18} aria-hidden /></button>
              {still ? null : (
                <button type="button" className="ft-ctl" data-testid="feature-play" onClick={() => move((x) => (x.playing ? { ...x, playing: false } : resume(x, n, still)))}>
                  {p.playing ? <><Pause size={16} aria-hidden />{T.pause}</> : end ? <><RotateCcw size={16} aria-hidden />{T.again}</> : <><Play size={16} aria-hidden />{T.resume}</>}
                </button>
              )}
              <button type="button" className="ft-icon" aria-label={T.next} title={T.next} disabled={p.step >= n - 1} onClick={() => move((x) => go(x, x.step + 1, n))}><ChevronRight size={18} aria-hidden /></button>
              <span className="ml-1 text-sm text-muted">{T.stepOf(p.step + 1, n)}</span>
            </div>
            <p className="mt-4 text-sm text-muted">{feature.note}</p>
            <a href={feature.tryHref} className="wl-btn wl-btn-solid mt-5 self-start" data-testid="feature-try">{feature.tryLabel}<ArrowRight size={18} aria-hidden /></a>
          </div>
        </div>
  );
}
