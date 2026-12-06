"use client";

// Roadmap (/roadmap), after Talent Brand Studio's: one meeting's path through the desk drawn as a route, with where the build
// stands at each step. Picking a step narrows the lanes below in place; the pick lives in ?step= so a link can share it.
// Every word comes from copy/roadmap.ts and renders as text.
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Check, CircleDashed, Clock3, Hammer, Play, Sparkles } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Button, Chip, PageHeader, type ChipTone } from "@/ui/kit";
import { roadmap as R, type RoadItem, type Station, type Status } from "@/ui/copy/roadmap";
import { openWhatsNew } from "@/components/shell/WhatsNew";

export const STATIONS = Object.keys(R.stations) as Station[];
const LANES: Status[] = ["live", "building", "next", "later"];
const isStation = (v: string | null): v is Station => v !== null && (STATIONS as string[]).includes(v);
const STATUS_LOOK: Record<Status, { icon: LucideIcon; tone: ChipTone }> = {
  live: { icon: Check, tone: "ok" },
  building: { icon: Hammer, tone: "laurel" },
  next: { icon: Clock3, tone: "neutral" },
  later: { icon: CircleDashed, tone: "neutral" },
};

/** The items in one lane, for one step or every step. Exported for the unit test. */
export function laneItems(status: Status, step: Station | null): RoadItem[] {
  return (R.items as readonly RoadItem[]).filter((i) => i.status === status && (!step || i.station === step));
}

/** Reads the picked step from ?step=. Needs a Suspense boundary (the page renders RoadmapView with no step as its fallback). */
export default function RoadmapPage() {
  const router = useRouter();
  const params = useSearchParams();
  const raw = params.get("step");
  return <RoadmapView step={isStation(raw) ? raw : null} pick={(s) => router.replace(s ? `/roadmap?step=${s}` : "/roadmap", { scroll: false })} />;
}

/** The page itself. With no step and no pick it is the server rendered first paint, so crawlers and no script visits see it whole. */
export function RoadmapView({ step, pick }: { step: Station | null; pick?: (s: Station | null) => void }) {
  const choose = (s: Station | null) => pick?.(s);

  return (
    <>
      <PageHeader title={R.title} subtitle={R.subtitle} actions={<div className="flex flex-wrap gap-2">
        <Link href="/features" className="inline-flex min-h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-line-strong bg-raised px-3.5 text-[0.9375rem] font-semibold text-ink no-underline transition-colors duration-150 hover:border-muted hover:bg-stone active:bg-stone-2"><Play size={18} aria-hidden />{R.features}</Link>
        <Button icon={Sparkles} onClick={openWhatsNew}>{R.whatsNew}</Button>
      </div>} />

      <nav aria-label={R.routeLabel} className="mb-6 rounded-xl border border-line bg-raised px-4 py-5 shadow-1 sm:px-6">
        <ol className="road grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3 lg:grid-cols-6 lg:gap-0">
          {STATIONS.map((s, k) => {
            const phase = R.phase[s];
            const on = step === s;
            return (
              <li key={s} className="road-stop relative min-w-0" data-phase={phase} data-first={k === 0 ? "" : undefined} data-last={k === STATIONS.length - 1 ? "" : undefined}>
                <button type="button" aria-pressed={on} onClick={() => choose(on ? null : s)} data-testid={`road-${s}`}
                  className={`relative z-[1] flex w-full min-h-11 cursor-pointer flex-col items-start gap-1.5 rounded-lg border px-2.5 py-2 text-left transition-colors duration-150 lg:items-center lg:text-center ${on ? "border-laurel bg-laurel-soft" : "border-transparent hover:border-line hover:bg-stone"}`}>
                  <span aria-hidden className={`road-dot relative z-[1] grid size-7 place-items-center rounded-full border-2 ${phase === "live" ? "border-ok bg-ok text-surface" : "border-laurel bg-raised text-laurel-ink"}`}>
                    {phase === "live" ? <Check size={14} strokeWidth={3} /> : <Hammer size={13} />}
                  </span>
                  <b className="text-[0.9375rem] text-ink">{R.stations[s].name}</b>
                  <span className="text-[0.8125rem] leading-snug text-muted">{R.stations[s].body}</span>
                  <span className="sr-only">{R.status[phase].name}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="mb-3 flex min-h-10 flex-wrap items-center gap-x-3 gap-y-2">
        <p role="status" className="text-sm text-muted">{step ? R.showing(R.stations[step].name) : R.all}</p>
        {step ? <Button size="sm" onClick={() => choose(null)}>{R.all}</Button> : null}
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3" data-testid="road-lanes">
        {LANES.map((lane) => {
          const items = laneItems(lane, step);
          const look = STATUS_LOOK[lane];
          // Live holds most of the work, so it spans the row and lays its items out in columns; the other lanes sit side by side below.
          return (
            <section key={lane} aria-labelledby={`lane-${lane}`} className={`min-w-0 ${lane === "live" && items.length > 3 ? "md:col-span-2 lg:col-span-3" : ""} rounded-xl border border-line bg-raised px-5 py-[18px] shadow-1`}>
              <h2 id={`lane-${lane}`} className="flex items-center gap-2 text-[1.0625rem] font-bold text-ink">
                <Chip tone={look.tone} icon={look.icon}>{R.status[lane].name}</Chip>
                <small className="ml-auto text-sm font-medium text-muted">{R.count(items.length)}</small>
              </h2>
              <p className="mb-2 mt-1.5 text-sm text-muted">{R.status[lane].body}</p>
              {items.length ? (
                <ul key={step ?? "all"} className={`stagger grid grid-cols-1 gap-x-6 ${lane === "live" && items.length > 3 ? "md:grid-cols-2 xl:grid-cols-3" : ""}`}>
                  {items.map((i) => (
                    <li key={i.title} className="border-t border-line py-2.5">
                      <b className="block text-[0.9375rem] text-ink">{i.title}</b>
                      <span className="mt-0.5 block text-sm text-ink-body">{i.body}</span>
                      {!step ? <span className="mt-1 block text-xs font-semibold text-muted">{R.stations[i.station].name}</span> : null}
                    </li>
                  ))}
                </ul>
              ) : <p className="rounded-lg border border-dashed border-line-strong bg-stone p-3 text-sm text-muted">{R.empty}</p>}
            </section>
          );
        })}
      </div>
    </>
  );
}
