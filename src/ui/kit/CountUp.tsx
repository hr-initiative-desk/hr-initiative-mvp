"use client";
// A number that counts to its new value, so a change is seen, not just swapped (DESIGN.md: count-up, under 1 s).
// Screen readers get the final value at once; the moving digits are hidden from them. Still under reduced motion.
import { useEffect, useRef, useState } from "react";

const MS = 600;
const ease = (t: number) => 1 - (1 - t) ** 3;

/** `from` lets a number count up from a start on first paint (the ring counts from 0 as it draws). */
export function CountUp({ value, from: start0 }: { value: number; from?: number }) {
  const [shown, setShown] = useState(start0 ?? value);
  const from = useRef(start0 ?? value);
  useEffect(() => {
    const start = from.current;
    from.current = value;
    if (start === value || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const id = requestAnimationFrame(() => setShown(value));
      return () => cancelAnimationFrame(id);
    }
    const t0 = performance.now();
    let id = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / MS);
      setShown(Math.round(start + (value - start) * ease(t)));
      if (t < 1) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [value]);
  return (
    <>
      <span aria-hidden>{shown}</span>
      <span className="sr-only">{value}</span>
    </>
  );
}
