"use client";

// The brief's numbers as buttons. Tapping one opens Work showing exactly the cards it counted (see lib/brief/filter).
// Hover is one step darker, pressed two, focus is the global 2 px ring; a number of zero has nothing to open, so it rests faded.
import { ArrowUpRight } from "lucide-react";
import type { Edition } from "@/lib/brief/edition";
import type { BriefFilter } from "@/lib/brief/filter";
import { CountUp } from "@/ui/kit";
import { copy } from "@/ui/copy";

const p = copy.brief.paper;

export default function BriefStats({ numbers, keys, size, onPick, label, className }: {
  numbers: Edition["numbers"]; keys?: readonly BriefFilter[]; size: "sm" | "lg"; onPick: (k: BriefFilter) => void; label: string; className: string;
}) {
  const shown = keys ? keys.map((k) => numbers.find((n) => n.key === k)!).filter(Boolean) : numbers;
  const lg = size === "lg";
  return (
    <ul aria-label={label} className={`grid gap-px overflow-hidden rounded-xl border border-line bg-line ${className}`}>
      {shown.map((n) => {
        const name = p.stat[n.key];
        const hot = n.key === "overdue" && n.value > 0;
        return (
          <li key={n.key} className="contents">
            <button type="button" disabled={n.value === 0} onClick={() => onPick(n.key)} title={n.value ? p.goTo(n.value, name) : p.goNoneTitle(name)}
              data-stat={n.key}
              className={`group relative flex cursor-pointer flex-col items-center bg-raised text-center transition-colors duration-150 hover:bg-stone active:bg-stone-2 disabled:cursor-default disabled:opacity-60 disabled:hover:bg-raised ${lg ? "px-2 py-4" : "px-1 py-2"}`}>
              <span className={`font-display leading-none font-bold tabular-nums ${lg ? "text-[clamp(2rem,4vw,2.75rem)]" : "text-2xl"} ${hot ? "text-danger" : "text-ink"}`}><CountUp value={n.value} from={lg ? 0 : undefined} /></span>
              <span className={`mt-1 font-semibold text-muted group-hover:text-ink group-disabled:group-hover:text-muted ${lg ? "text-[13px]" : "text-xs"}`}>{name}</span>
              <span className="sr-only">. {n.value ? p.go(n.value) : p.goNone}</span>
              {n.value ? <ArrowUpRight size={lg ? 16 : 14} aria-hidden className="absolute top-1.5 right-1.5 text-muted transition-colors duration-150 group-hover:text-ink" /> : null}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
