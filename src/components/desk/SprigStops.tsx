"use client";

// The top of Today: Sprig sits on the top left corner of a card (Mo's folder sketch) next to the greeting,
// and lays out up to three stops for today. Each stop is a count from the desk and a "Show me" that scrolls to the real
// panel and rings it for a moment. It presses nothing: approving, sending and editing stay in those panels, so this adds
// no new way for work to move. Wording follows the AI help level. Sealed work is a count only and is never a stop.
import { useState, type ReactNode } from "react";
import { Check, Lock } from "lucide-react";
import { Sprig } from "@/components/desk/Sprig";
import { useAgentic } from "@/components/desk/useAgentic";
import { Button, Chip } from "@/ui/kit";
import { sprigTop as p } from "@/ui/copy/sprigTop";

export type Stop = { key: string; title: string; why: string; target: string; done: boolean };

/** Scrolls to a panel's heading and rings its panel for a moment. Reduced motion jumps instead of gliding. */
export function pointAt(headingId: string) {
  const h = document.getElementById(headingId);
  const panel = h?.closest("section") ?? h;
  if (!h || !panel) return;
  const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  h.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
  panel.setAttribute("data-sprig-spot", "");
  window.setTimeout(() => panel.removeAttribute("data-sprig-spot"), 2600);
}

/** `sprig` replaces the plain mascot, so a Sprig with its own behavior (Sprig daily) can sit in the same corner. */
export function SprigStops({ title, subtitle, actions, stops, sealed, sprig }: { title: string; subtitle: ReactNode; actions?: ReactNode; stops: Stop[]; sealed: number; sprig?: ReactNode }) {
  const { level } = useAgentic();
  const [seen, setSeen] = useState<Record<string, boolean>>({});
  const done = stops.filter((s) => s.done || seen[s.key]).length;
  const open = stops.length - done;
  const next = stops.find((s) => !(s.done || seen[s.key]));
  const [talk, setTalk] = useState(false);

  return (
    <section aria-label={p.stops.label} className="relative mb-6 mt-12 rounded-xl border border-[#d8c48f] bg-[#fbf6e9] px-5 pb-5 pt-6 shadow-1 sm:px-7 dark:border-laurel-ink dark:bg-laurel-soft" data-testid="sprig-stops">
      <span className="absolute -left-2 -top-14" data-sprig-greeting>
        {sprig ?? <Sprig size={120} mood={talk ? "talking" : "idle"} />}
      </span>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 pt-14 sm:pl-32 sm:pt-0">
        <div className="min-w-0">
          <h1 className="font-display text-[clamp(28px,3vw,40px)] font-bold leading-[1.05] tracking-[-0.01em] text-ink">
            {title}<span className="text-laurel">.</span>
          </h1>
          <p className="mt-2 text-lg text-ink-body" aria-live="polite">{stops.length && open === 0 ? p.stops.clear : p.stops.lead[level](stops.length)}</p>
          {subtitle ? <p className="mt-1 max-w-[68ch] text-sm text-muted">{subtitle}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>

      {stops.length ? (
        <>
          <div className="mb-3 mt-5 flex flex-wrap items-center gap-3">
            <span className="flex gap-1" aria-hidden>
              {stops.map((s, i) => <span key={s.key} className={`h-2 w-7 rounded-[2px] border border-laurel-ink ${i < done ? "bg-laurel-ink" : "bg-raised"}`} />)}
            </span>
            <span className="text-sm text-ink-body">{p.stops.count(done, stops.length)}</span>
          </div>
          <ol className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr))]">
            {stops.map((s, i) => {
              const isDone = s.done || !!seen[s.key];
              const cur = next?.key === s.key;
              return (
                <li key={s.key} data-testid={`stop-${s.key}`} data-state={isDone ? "done" : "open"}
                  className={`flex flex-col gap-2 rounded-xl border bg-raised p-4 ${cur ? "border-ink shadow-1" : "border-line"}`}>
                  <div className="flex items-center gap-2.5">
                    <span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-full border text-sm font-bold ${isDone ? "border-ok bg-ok-soft text-ok" : cur ? "border-ink bg-ink text-surface" : "border-line-strong bg-raised text-ink-body"}`}>
                      {isDone ? <Check size={15} /> : i + 1}
                    </span>
                    <span className="font-bold text-ink">{s.title}</span>
                  </div>
                  <p className="flex-1 text-sm text-muted">{s.why}</p>
                  {isDone ? (
                    <Chip tone="ok" icon={Check}>{p.stops.done}</Chip>
                  ) : (
                    <Button variant={cur ? "primary" : "quiet"} onClick={() => {
                      pointAt(s.target);
                      setSeen((m) => ({ ...m, [s.key]: true }));
                      setTalk(true); window.setTimeout(() => setTalk(false), 1200);
                    }}>{p.stops.show}</Button>
                  )}
                </li>
              );
            })}
          </ol>
        </>
      ) : null}

      {sealed > 0 ? (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-porphyry-line bg-porphyry-soft px-3.5 py-2.5 text-sm text-porphyry">
          <Lock size={15} aria-hidden className="shrink-0" />
          <span className="min-w-0 flex-1">{p.stops.sealed(sealed)}</span>
          <Chip tone="seal">{p.stops.sealedChip}</Chip>
        </div>
      ) : null}
    </section>
  );
}
