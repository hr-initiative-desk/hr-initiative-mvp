"use client";

// The /welcome landing page: what the desk does, a short looping demo of notes becoming approved cards,
// three steps, and the promises the desk keeps. It sits outside the app frame (AppShell renders it bare).
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { ArrowRight, Check, ClipboardCheck, FileText, KanbanSquare, Lock, Pause, Play, ShieldCheck, Undo2, UserX } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { copy } from "@/ui/copy";
import { welcome as w } from "@/ui/copy/welcome";

const LAST = 4;
const RM = "(prefers-reduced-motion: reduce)";
const STEP_MS = 1700;
const pop = "motion-safe:animate-[land_.32s_cubic-bezier(.2,.8,.2,1)]";

/** Stage of the loop: 0 notes only, 1 proposals appear, 2 approved, 3 lands on the board, 4 hold. */
function useLoop() {
  // Reduced motion (and the server render) show the finished picture and never loop.
  const still = useSyncExternalStore(
    (cb) => { const m = window.matchMedia(RM); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); },
    () => window.matchMedia(RM).matches,
    () => true,
  );
  const [stage, setStage] = useState(0);
  const [wanted, setWanted] = useState(true);
  const playing = wanted && !still;
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setStage((s) => (s >= LAST ? 0 : s + 1)), STEP_MS);
    return () => clearInterval(t);
  }, [playing]);
  return { stage: still ? LAST : stage, playing, still, toggle: () => setWanted((p) => !p) };
}

function Demo() {
  const { stage, playing, still, toggle } = useLoop();
  return (
    <figure aria-label={w.demoLabel} className="relative rounded-xl border border-line bg-raised p-4 shadow-2 sm:p-5">
      {still ? null : <button
        onClick={toggle}
        aria-label={playing ? w.pause : w.play}
        title={playing ? w.pause : w.play}
        className="absolute right-3 top-3 inline-flex size-9 cursor-pointer items-center justify-center rounded-lg border border-line text-muted transition-colors duration-150 hover:bg-stone hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-laurel"
      >
        {playing ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
      </button>}

      <div aria-hidden className="grid gap-4">
        <section>
          <h3 className="mb-2 flex min-h-9 items-center gap-2 pr-12 text-sm font-bold text-ink"><FileText size={16} className="text-muted" />{w.notesTitle}</h3>
          <ul className="grid gap-1 rounded-lg border border-line bg-stone p-3 text-[0.9375rem] text-ink-body">
            {w.notes.map((n, i) => (
              <li key={n} className={`rounded-md px-2 py-1 transition-colors duration-300 ${stage >= 1 && i === 1 ? "bg-laurel-soft text-ink" : ""} ${stage >= 1 && i === 2 ? "bg-porphyry-soft text-ink" : ""}`}>{n}</li>
            ))}
          </ul>
        </section>

        <section>
          <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-ink"><ClipboardCheck size={16} className="text-muted" />{w.proposalTitle}</h3>
          <div className="grid min-h-[132px] gap-2">
            {stage >= 1 ? (
              <>
                <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-line bg-raised px-3 py-2.5 ${pop}`}>
                  <span className="min-w-0 basis-full font-semibold text-ink sm:basis-0 sm:flex-1">{w.cardA.title}</span>
                  <span className="text-sm text-muted">{w.cardA.owner}, {w.cardA.due}</span>
                  {stage >= 2 ? (
                    <span key="ok" className={`inline-flex items-center gap-1 rounded-[2px] bg-ok-soft px-2 text-[0.8125rem] font-semibold leading-[22px] text-ok ${pop}`}><Check size={13} />{w.approved}</span>
                  ) : (
                    <span className="inline-flex items-center rounded-lg border border-line-strong px-2.5 text-[0.8125rem] font-semibold leading-[26px] text-ink">{w.approve}</span>
                  )}
                </div>
                <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-porphyry-line bg-porphyry-soft px-3 py-2.5 ${pop}`}>
                  <span className="min-w-0 basis-full font-semibold text-ink sm:basis-0 sm:flex-1">{w.cardB.title}</span>
                  <span className="text-sm text-muted">{w.cardB.owner}, {w.cardB.due}</span>
                  <span className="inline-flex items-center gap-1 rounded-[2px] bg-raised px-2 text-[0.8125rem] font-semibold leading-[22px] text-porphyry"><Lock size={13} />{w.sealed}</span>
                </div>
              </>
            ) : null}
          </div>
        </section>

        <section>
          <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-ink"><KanbanSquare size={16} className="text-muted" />{w.boardTitle}</h3>
          <div className="min-h-[52px] rounded-lg border border-dashed border-line-strong p-2">
            {stage >= 3 ? (
              <div className={`flex items-center gap-3 rounded-lg border border-line bg-raised px-3 py-2 shadow-1 ${pop}`}>
                <span className="min-w-0 flex-1 font-semibold text-ink">{w.cardA.title}</span>
                <span className="text-sm text-muted">{w.cardA.owner}</span>
                <span className="rounded-[2px] bg-warn-soft px-2 text-[0.8125rem] font-semibold leading-[22px] text-warn">{w.cardA.due}</span>
              </div>
            ) : null}
          </div>
        </section>
      </div>
    </figure>
  );
}

function Badge({ icon: Icon }: { icon: LucideIcon }) {
  return <span className="inline-flex size-14 shrink-0 items-center justify-center rounded-xl border border-line bg-laurel-soft text-laurel-ink"><Icon size={24} aria-hidden /></span>;
}

const PROMISE_ICONS: LucideIcon[] = [Lock, UserX, ShieldCheck];

export default function WelcomePage() {
  const cta = "inline-flex min-h-11 items-center gap-2 rounded-lg px-4 font-semibold no-underline transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-laurel";
  return (
    <div className="mx-auto w-full max-w-[1240px] px-[max(4vw,16px)]">
      <header className="flex items-center justify-between gap-3 py-5">
        <p className="font-display text-lg font-bold text-laurel">{copy.appName}</p>
        <Link href="/" className={`${cta} border border-line text-ink hover:bg-stone`}>{w.openDesk}</Link>
      </header>

      <main id="main">
        <section className="grid items-center gap-10 py-[clamp(24px,6vw,72px)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
          <div>
            <h1 className="font-display text-[clamp(34px,4.6vw,58px)] font-bold leading-[1.04] tracking-[-0.01em] text-ink">
              {w.title}<span className="text-laurel">.</span>
            </h1>
            <p className="mt-5 max-w-[56ch] text-lg text-ink-body">{w.lede}</p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              {/* A full page load on purpose: the desk reads ?demo=1 when it first mounts. */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a href="/?demo=1" className={`${cta} bg-ink text-surface hover:bg-ink-body`}>{w.tryDemo}<ArrowRight size={18} aria-hidden /></a>
              <span className="text-sm text-muted">{w.tryDemoHint}</span>
            </div>
          </div>
          <Demo />
        </section>

        <section aria-labelledby="steps-title" className="py-10">
          <h2 id="steps-title" className="font-display text-[clamp(24px,2.6vw,32px)] font-bold text-ink">{w.stepsTitle}<span className="text-laurel">.</span></h2>
          <ol className="mt-6 grid gap-4 md:grid-cols-3">
            {w.steps.map((s, i) => (
              <li key={s.title} className="rounded-xl border border-line bg-raised p-5 shadow-1">
                <span className="font-display text-4xl font-bold text-laurel">{i + 1}</span>
                <h3 className="mt-2 text-lg font-bold text-ink">{s.title}</h3>
                <p className="mt-1.5 text-ink-body">{s.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="promises-title" className="py-10">
          <h2 id="promises-title" className="font-display text-[clamp(24px,2.6vw,32px)] font-bold text-ink">{w.promisesTitle}<span className="text-laurel">.</span></h2>
          <ul className="mt-6 grid gap-4 md:grid-cols-3">
            {w.promises.map((p, i) => (
              <li key={p.title} className="flex gap-4 rounded-xl border border-line bg-raised p-5 shadow-1">
                <Badge icon={PROMISE_ICONS[i] ?? Undo2} />
                <div>
                  <h3 className="text-lg font-bold text-ink">{p.title}</h3>
                  <p className="mt-1.5 text-ink-body">{p.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="my-10 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-laurel-soft px-6 py-6">
          <p className="font-display text-[clamp(20px,2.2vw,28px)] font-bold text-ink">{w.closing}<span className="text-laurel">.</span></p>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/?demo=1" className={`${cta} bg-ink text-surface hover:bg-ink-body`}>{w.tryDemo}<ArrowRight size={18} aria-hidden /></a>
        </section>
      </main>
    </div>
  );
}
