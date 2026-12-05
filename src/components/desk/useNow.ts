"use client";

// The current time, set after mount (never during render, so prerendering stays stable) and refreshed each minute.
import { useEffect, useState } from "react";

export function useNow() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    queueMicrotask(() => setNow(new Date()));
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  return now;
}
