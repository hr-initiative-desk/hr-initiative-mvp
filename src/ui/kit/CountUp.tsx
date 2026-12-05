"use client";
// A number that counts to its new value, so a change is seen, not just swapped (DESIGN.md: count-up, under 1 s).
// Screen readers get the final value at once; the moving digits are hidden from them. Still under reduced motion.
import { useEffect, useRef, useState } from "react";

const MS = 600;
const ease = (t: number) => 1 - (1 - t) ** 3;

export function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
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
