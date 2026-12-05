"use client";
// A ring that draws itself (DESIGN.md motion: "a ring drawing itself", under 1 s, still under reduced motion).
// Arcs go end to end, like the segments of a progress bar; the number in the middle is the first arc's share.
// It pictures numbers the row already states in words, so it is hidden from screen readers.
import { useEffect, useState } from "react";
import { CountUp } from "./CountUp";
import { ringArcs, RING_C as C, RING_R as R } from "./ring";

type Arc = { value: number; color: string };

export function ProgressRing({ arcs, total, size = 44 }: { arcs: readonly Arc[]; total: number; size?: number }) {
  const target = ringArcs(arcs.map((a) => a.value), total);
  const key = target.map((a) => a.length).join();
  // First paint shows an empty track; one frame later each arc draws to its share. Later changes glide.
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(id);
  }, [key]);
  return (
    <span aria-hidden className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 44 44" width={size} height={size} className="-rotate-90">
        <circle cx="22" cy="22" r={R} fill="none" stroke="var(--stone-2)" strokeWidth="4" />
        {arcs.map((a, i) => (
          <circle
            key={i}
            data-ring
            cx="22" cy="22" r={R} fill="none" stroke={a.color} strokeWidth="4"
            strokeDasharray={`${drawn ? target[i].length * C : 0} ${C}`}
            strokeDashoffset={-target[i].start * C}
          />
        ))}
      </svg>
      <span className="absolute text-[11px] font-semibold tabular-nums text-ink">
        <CountUp value={Math.round((target[0]?.length ?? 0) * 100)} from={0} />%
      </span>
    </span>
  );
}
