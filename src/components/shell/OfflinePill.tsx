"use client";

// Offline pill, ported from Builder Journal's OfflineIndicator: silent while online, an amber pill while the browser
// has no connection, and a short "Back online" when it returns, so a dropped connection mid demo never reads as a
// broken desk. It follows the browser's online and offline events only; it never polls.
import { useEffect, useState } from "react";
import { Wifi, WifiOff } from "lucide-react";
import { offline as c } from "@/ui/copy/offline";

export default function OfflinePill({ compact = false }: { compact?: boolean }) {
  const [state, setState] = useState<"online" | "offline" | "back">("online");
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    let wasOff = false;
    const down = () => { clearTimeout(t); wasOff = true; setState("offline"); };
    // "Back online" only after a real drop, then it clears itself.
    const up = () => { if (!wasOff) return; wasOff = false; setState("back"); clearTimeout(t); t = setTimeout(() => setState("online"), 3000); };
    if (!navigator.onLine) down();
    window.addEventListener("offline", down);
    window.addEventListener("online", up);
    return () => { clearTimeout(t); window.removeEventListener("offline", down); window.removeEventListener("online", up); };
  }, []);

  return (
    <span role="status" aria-live="polite" className="empty:hidden">
      {state === "online" ? null : (
        <span data-testid={compact ? "offline-pill-compact" : "offline-pill"}
          className={`inline-flex min-h-8 items-center gap-1.5 rounded-full border px-2.5 text-sm font-semibold ${state === "offline" ? "border-[#D9A441] bg-[#FBEFD5] text-[#5E450A]" : "border-laurel/40 bg-laurel-soft text-ink"}`}>
          {state === "offline" ? <WifiOff size={14} aria-hidden className="motion-safe:animate-pulse" /> : <Wifi size={14} aria-hidden />}
          {state === "offline" ? c.label : c.back}
          {state === "offline" ? <span className="sr-only">. {c.hint}</span> : null}
        </span>
      )}
    </span>
  );
}
