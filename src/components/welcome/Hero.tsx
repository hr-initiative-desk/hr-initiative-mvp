"use client";

// The top of /welcome: the title rises in a word at a time, a soft light follows the pointer, and one sample
// proposal leans toward it. The visitor can approve that card, which is the whole product in one press.
import { useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { ArrowRight } from "lucide-react";
import { Sprig } from "@/components/desk/Sprig";
import { welcome as w } from "@/ui/copy/welcome";
import { useStill } from "./useStill";

const WORDS = w.title.split(" ");

export function Hero() {
  const ref = useRef<HTMLElement>(null);
  const still = useStill();
  const [ok, setOk] = useState(false);
  const follow = (e: PointerEvent<HTMLElement>) => {
    const el = ref.current;
    if (!el || still || e.pointerType === "touch") return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    el.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
    el.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
    el.style.setProperty("--tx", (x - 0.5).toFixed(3));
    el.style.setProperty("--ty", (y - 0.5).toFixed(3));
  };
  return (
    <section ref={ref} onPointerMove={follow} className={`wl-hero grid items-center gap-10 py-[clamp(24px,6vw,72px)] lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] ${ok ? "wl-ok" : ""}`}>
      <div>
        <h1 className="font-display text-[clamp(34px,4.6vw,60px)] font-bold leading-[1.06] tracking-[-0.01em] text-ink" aria-label={`${w.title}.`}>
          {WORDS.map((word, i) => (
            <span key={i} aria-hidden>
              <span className={`wl-w ${word === w.hero.markWord ? "wl-mark" : ""}`} style={{ "--i": i } as CSSProperties}>{word}{i === WORDS.length - 1 ? <span className="text-laurel">.</span> : null}</span>{" "}
            </span>
          ))}
        </h1>
        <p className="mt-5 max-w-[56ch] text-lg text-ink-body">{w.lede}</p>
        <div className="mt-7 flex flex-wrap items-center gap-3">
          {/* A full page load on purpose: the desk reads ?demo=1 when it first mounts. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/?demo=1" className="wl-btn wl-btn-solid">{w.tryDemo}<ArrowRight size={18} aria-hidden /></a>
          <span className="text-sm text-muted">{w.tryDemoHint}</span>
        </div>
      </div>
      <div className="wl-tilt" data-testid="welcome-hero-card">
        <span className="wl-perch"><Sprig size={64} still={still} laugh={ok} /></span>
        <div className="wl-pc">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[0.8125rem] font-semibold text-muted">{w.hero.meeting}</span>
            <span className="wl-pill" aria-hidden><span>{w.proposed}</span><span>{w.approved}</span></span>
            <span className="sr-only" aria-live="polite">{ok ? w.hero.saidApproved : w.hero.saidProposed}</span>
          </div>
          <p className="mt-2.5 text-xl font-bold text-ink">{w.cardA.title}</p>
          <p className="wl-q"><small>{w.hero.from}</small>&quot;{w.hero.quoteA}&quot;</p>
          <div className="flex flex-wrap gap-2"><span className="wl-chip"><i aria-hidden />{w.cardA.owner}</span><span className="wl-chip"><i aria-hidden />{w.cardA.due}</span></div>
          <div className="mt-4 flex items-center gap-2">
            <button type="button" className="wl-yes" onClick={() => setOk(true)} aria-disabled={ok || undefined}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 13l4 4L19 7" /></svg>
              {ok ? w.hero.onBoard : w.approve}
            </button>
            {ok ? <button type="button" className="wl-undo" onClick={() => setOk(false)}>{w.hero.again}</button> : null}
          </div>
        </div>
      </div>
    </section>
  );
}
