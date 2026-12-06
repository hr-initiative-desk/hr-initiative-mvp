"use client";

// Google Calendar sync (behind GOOGLE_CALENDAR_ENABLED; server in src/lib/calendar/google.ts). The panel in the bell inbox
// connects, syncs now and disconnects; GoogleAutoSync pushes due dates again whenever they change while connected.
// Only open, dated, standard cards go to Google (cardsForGoogle): a sealed card is never sent.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { useDesk } from "@/components/desk/DeskProvider";
import { Button } from "@/ui/kit";
import { cardsForGoogle } from "@/lib/calendar/googleIds";
import { ALARM_MINUTES, loadPrefs, saveLast, type GcalLast, type GcalPrefs } from "@/lib/calendar/googlePrefs";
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

/** The cards this person chose to send: everyone's open ones, or only their own. */
export function cardsFor(items: Parameters<typeof cardsForGoogle>[0], prefs: GcalPrefs, name: string) {
  // No name, no "mine": sending an empty list prunes nothing, where matching blank owners would drop everyone else's events.
  if (prefs.who === "mine" && !name.trim()) return [];
  return cardsForGoogle(prefs.who === "mine" ? items.filter((i) => (i.ownerName ?? "").trim().toLowerCase() === name.trim().toLowerCase()) : items);
}

/** Pushes the cards and records the outcome (counts and Google's reason, never card text) for the Settings health card. */
/** The sessionStorage mark for "this exact list and reminder were already sent". */
const sigOf = (cards: ReturnType<typeof cardsForGoogle>, prefs: GcalPrefs) => JSON.stringify([cards, prefs.remind]);
/** One sync at a time per tab: two at once double the write burst Google rate-limits. */
let inFlight: Promise<string> | null = null;
export const syncing = () => inFlight !== null;
export function push(cards: ReturnType<typeof cardsForGoogle>, who: string, prefs: GcalPrefs, force = false): Promise<string> {
  if (inFlight) return inFlight;
  inFlight = pushOnce(cards, who, prefs, force).finally(() => { inFlight = null; });
  return inFlight;
}
async function pushOnce(cards: ReturnType<typeof cardsForGoogle>, who: string, prefs: GcalPrefs, force: boolean): Promise<string> {
  const r = await fetch("/api/calendar/google/sync", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ cards, options: { alarm: ALARM_MINUTES[prefs.remind], force } }) }).catch(() => null);
  const j = r ? ((await r.json().catch(() => null)) as { ok: boolean; added?: number; removed?: number; failed?: number; unchanged?: number; reason?: string; why?: string } | null) : null;
  const at = new Date().toISOString();
  const save = (l: Omit<GcalLast, "at">) => { saveLast(who, { at, ...l }); window.dispatchEvent(new Event("hrid-gcal-last")); };
  if (!j) { save({ ok: false, added: 0, removed: 0, failed: 0, unchanged: 0, why: "network" }); return c.failed; }
  if (!j.ok) { save({ ok: false, added: 0, removed: 0, failed: 0, unchanged: 0, why: j.why }); if (j.why === "reconnect") load(true); return j.why === "reconnect" ? c.reconnect : c.failed; }
  save({ ok: true, added: j.added ?? 0, removed: j.removed ?? 0, failed: j.failed ?? 0, unchanged: j.unchanged ?? 0, reason: j.reason });
  try { sessionStorage.setItem(SENT, sigOf(cards, prefs)); } catch { /* resends next time */ }
  return c.synced(j.added ?? 0, j.removed ?? 0, j.failed ?? 0);
}

export function GoogleCalendarPanel() {
  const desk = useDesk();
  const path = usePathname();
  const { s, last: done } = useStatus(desk.actor.id);
  const [busy, setBusy] = useState(false);
  const prefs = loadPrefs(desk.actor.id);
  const cards = cardsFor(desk.items, prefs, desk.actor.name);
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
        <Button size="sm" disabled={busy} onClick={async () => { setBusy(true); setLast(await push(cards, desk.actor.id, prefs)); setBusy(false); }}>{busy ? c.syncing : c.syncNow}</Button>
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
  const [tick, setTick] = useState(0);
  useEffect(() => { const f = () => setTick((n) => n + 1); window.addEventListener("hrid-gcal-prefs", f); return () => window.removeEventListener("hrid-gcal-prefs", f); }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const prefs = useMemo(() => loadPrefs(desk.actor.id), [desk.actor.id, tick]);
  const cards = useMemo(() => cardsFor(desk.items, prefs, desk.actor.name), [desk.items, prefs, desk.actor.name]);
  const sig = useMemo(() => sigOf(cards, prefs), [cards, prefs]);
  const trying = useRef<string | null>(null);
  const run = useCallback(async () => { trying.current = sig; setLast(await push(cards, desk.actor.id, prefs)); }, [sig, cards, desk.actor.id, prefs]);
  useEffect(() => {
    let done: string | null = null;
    try { done = sessionStorage.getItem(SENT); } catch { /* none */ }
    // Already sent (this tab session), already tried this exact list, or nothing to send yet.
    if (!s?.enabled || !s.connected || !prefs.auto || !desk.loaded || done === sig || trying.current === sig || cards.length === 0) return;
    const t = setTimeout(() => { if (!syncing()) void run(); }, 3000);
    return () => clearTimeout(t);
  }, [s, desk.loaded, sig, run, cards.length, prefs.auto]);
  return null;
}
