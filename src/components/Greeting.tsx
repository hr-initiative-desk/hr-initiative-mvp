"use client";

// "Good evening, Mohales" with today's date, in the viewer's own time zone.
// Rendered after mount only, so the server's clock (UTC on Vercel) never shows the wrong part of the day.
import { useEffect, useState } from "react";
import { greeting, todayLabel } from "@/lib/greeting/greeting";

export default function Greeting({ name, context }: { name?: string | null; context: string }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    queueMicrotask(tick);
    const t = setInterval(tick, 60_000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="min-h-14">
      {now ? (
        <>
          <h2 className="font-display text-2xl font-semibold tracking-wide text-ink sm:text-3xl">{greeting(now.getHours(), name)}</h2>
          <p className="mt-0.5 text-sm text-muted">{todayLabel(now)} · {context}</p>
        </>
      ) : null}
    </div>
  );
}
