"use client";

// Google Calendar sync (behind GOOGLE_CALENDAR_ENABLED; server in src/lib/calendar/google.ts). The panel in the bell inbox
// connects, syncs now and disconnects; GoogleAutoSync pushes due dates again whenever they change while connected.
// Only open, dated, standard cards go to Google (cardsForGoogle): a sealed card is never sent.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { useDesk } from "@/components/desk/DeskProvider";
import { Button } from "@/ui/kit";
import { cardsForGoogle } from "@/lib/calendar/googleIds";
import { google as c } from "@/ui/copy/reminders";

type Status = { enabled: boolean; connected: boolean; connectedAt: string | null };
let status: Status | null = null;
let last: string | null = null;
const subs = new Set<() => void>();
const set = (s: Status | null) => { status = s; subs.forEach((f) => f()); };
const setLast = (s: string | null) => { last = s; subs.forEach((f) => f()); };
let asked = false;
const SENT = "hrid-gcal-sent";
function load(force = false) {
  if (asked && !force) return;
  asked = true;
  fetch("/api/calendar/google", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((s: Status | null) => set(s)).catch(() => set(null));
}
let whoAsked: string | null = null;
function useStatus(who?: string) {
  const s = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => status, () => null);
  const l = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => last, () => null);
  useEffect(() => { if (who !== undefined && who !== whoAsked) { whoAsked = who; load(true); } else load(); }, [who]);
  return { s, last: l };
}

async function push(cards: ReturnType<typeof cardsForGoogle>): Promise<string> {
  const r = await fetch("/api/calendar/google/sync", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ cards }) }).catch(() => null);
  const j = r ? ((await r.json().catch(() => null)) as { ok: boolean; added?: number; removed?: number; failed?: number; why?: string } | null) : null;
  if (!j) return c.failed;
  if (!j.ok) { if (j.why === "reconnect") load(true); return j.why === "reconnect" ? c.reconnect : c.failed; }
  try { sessionStorage.setItem(SENT, JSON.stringify(cards)); } catch { /* resends next time */ }
  return c.synced(j.added ?? 0, j.removed ?? 0, j.failed ?? 0);
}

export function GoogleCalendarPanel() {
  const desk = useDesk();
  const path = usePathname();
  const { s, last: done } = useStatus(desk.actor.id);
  const [busy, setBusy] = useState(false);
  const cards = useMemo(() => cardsForGoogle(desk.items), [desk.items]);
  if (!s) return null;
  if (!s.enabled) return <p className="mt-2 text-xs text-muted">{c.off}</p>;
  if (!s.connected) {
    return (
      <div className="mt-3">
        <a href={`/api/calendar/google/connect?back=${encodeURIComponent(path || "/")}`} className="inline-flex min-h-9 items-center rounded-lg border border-line-strong bg-raised px-3 text-sm font-semibold text-ink no-underline hover:bg-stone">{c.connect}</a>
        <p className="mt-1.5 text-xs text-muted">{c.connectNote}</p>
      </div>
    );
  }
  return (
    <div className="mt-3">
      <p className="text-sm font-semibold text-ink">{c.connected}</p>
      <div className="mt-1.5 flex flex-wrap gap-2">
        <Button size="sm" disabled={busy} onClick={async () => { setBusy(true); setLast(await push(cards)); setBusy(false); }}>{busy ? c.syncing : c.syncNow}</Button>
        <Button size="sm" variant="ghost" onClick={async () => { await fetch("/api/calendar/google", { method: "DELETE" }).catch(() => null); load(true); }}>{c.disconnect}</Button>
      </div>
      {done ? <p role="status" className="mt-1.5 text-xs text-muted">{done}</p> : null}
      <p className="mt-1.5 text-xs text-muted">{c.note}</p>
    </div>
  );
}

/** While connected, pushes due dates again a few seconds after they change. */
export function GoogleAutoSync() {
  const desk = useDesk();
  const { s } = useStatus(desk.actor.id);
  const cards = useMemo(() => cardsForGoogle(desk.items), [desk.items]);
  const sig = useMemo(() => JSON.stringify(cards), [cards]);
  const trying = useRef<string | null>(null);
  const run = useCallback(async () => { trying.current = sig; setLast(await push(cards)); }, [sig, cards]);
  useEffect(() => {
    let done: string | null = null;
    try { done = sessionStorage.getItem(SENT); } catch { /* none */ }
    // Already sent (this tab session), already tried this exact list, or nothing to send yet.
    if (!s?.enabled || !s.connected || !desk.loaded || done === sig || trying.current === sig || cards.length === 0) return;
    const t = setTimeout(() => { void run(); }, 3000);
    return () => clearTimeout(t);
  }, [s, desk.loaded, sig, run, cards.length]);
  return null;
}
