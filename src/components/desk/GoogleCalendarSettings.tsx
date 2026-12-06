"use client";

// Settings, Connections: Google Calendar with health signals (sign-in, reach, events placed, last sync, last error) and its options.
// The checks read Google live through GET /api/calendar/google?health=1 and write nothing; the last-sync line is what this browser saw.
import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import { cardsFor, push } from "@/components/desk/GoogleCalendar";
import { Button, Chip, Panel, Row, Rows, selectClass } from "@/ui/kit";
import { loadLast, loadPrefs, savePrefs, type GcalLast, type GcalPrefs } from "@/lib/calendar/googlePrefs";
import type { GoogleHealth } from "@/lib/calendar/google";
import { google as g, googleHealth as c } from "@/ui/copy/reminders";

const fetchHealth = (): Promise<GoogleHealth | null> =>
  fetch("/api/calendar/google?health=1", { cache: "no-store" }).then((r) => (r.ok ? (r.json() as Promise<GoogleHealth>) : null)).catch(() => null);
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** Keyed by person, so a change of who is signed in starts from that person's own options and last sync. */
export default function GoogleCalendarSettings() {
  const desk = useDesk();
  return <Health key={desk.actor.id} />;
}

function Health() {
  const desk = useDesk();
  const who = desk.actor.id;
  const [h, setH] = useState<GoogleHealth | null>(null);
  const [last, setLast] = useState<GcalLast | null>(() => loadLast(who));
  const [prefs, setPrefs] = useState<GcalPrefs>(() => loadPrefs(who));
  const [busy, setBusy] = useState(false);
  const check = useCallback(() => fetchHealth().then(setH), []);
  useEffect(() => { let live = true; void fetchHealth().then((v) => { if (live) setH(v); }); return () => { live = false; }; }, []);
  useEffect(() => { const f = () => setLast(loadLast(who)); window.addEventListener("hrid-gcal-last", f); return () => window.removeEventListener("hrid-gcal-last", f); }, [who]);

  const cards = useMemo(() => cardsFor(desk.items, prefs, desk.actor.name), [desk.items, prefs, desk.actor.name]);
  const change = (p: Partial<GcalPrefs>, force = false) => {
    const next = { ...prefs, ...p };
    setPrefs(next); savePrefs(who, next); window.dispatchEvent(new Event("hrid-gcal-prefs"));
    if (force && h?.connected) void run(next, true);
  };
  const run = async (p: GcalPrefs, force: boolean) => { setBusy(true); await push(cardsFor(desk.items, p, desk.actor.name), who, p, force); setLast(loadLast(who)); await check(); setBusy(false); };

  const problems: string[] = [];
  if (h?.connected && h.access && h.access !== "ok") problems.push(h.access);
  if (h?.connected && h.calendar === false) problems.push("calendar");
  if (last && (!last.ok || last.failed > 0)) problems.push("last");
  const state = !h ? c.checking : !h.enabled ? c.off : !h.connected ? c.notConnected : problems.length ? c.attention : c.healthy;
  const tone = !h?.enabled || !h.connected ? "neutral" : problems.length ? "warn" : "ok";

  return (
    <Panel title={c.title} icon={CalendarDays} id="google-calendar" domId="google-calendar" meta={<Chip tone={tone}>{state}</Chip>}>
      <p className="text-sm text-muted">{c.lead}</p>
      {!h ? null : !h.enabled ? <p className="mt-2 text-sm text-muted">{c.off}</p> : !h.connected ? (
        <div className="mt-3">
          <a href="/api/calendar/google/connect?back=%2Fsettings%23connections" className="inline-flex min-h-9 items-center rounded-lg border border-line-strong bg-raised px-3 text-sm font-semibold text-ink no-underline hover:bg-stone">{g.connect}</a>
          <p className="mt-1.5 text-xs text-muted">{g.connectNote}</p>
        </div>
      ) : (
        <>
          <h4 className="mt-4 text-sm font-semibold text-ink">{c.signals}</h4>
          <Rows label={c.signals}>
            <Row title={c.connection} meta={c.connectedSince(h.connectedAt ? when(h.connectedAt) : "")} />
            <Row title={c.access} meta={h.access === "ok" ? c.accessOk : h.access === "reconnect" ? c.accessReconnect : c.accessDown}
              actions={h.access === "reconnect" ? <a href="/api/calendar/google/connect?back=%2Fsettings%23connections" className="text-sm font-semibold text-laurel-ink">{g.connect}</a> : undefined} />
            <Row title={c.refresh} meta={h.refreshable ? c.refreshYes : c.refreshNo} />
            <Row title={c.calendar} meta={h.calendar === null ? "-" : h.calendar ? c.calendarYes : c.calendarNo} />
            <Row title={c.events} meta={h.events === null ? "-" : c.eventsN(h.events)} />
            <Row title={c.lastSync} meta={last ? `${when(last.at)}. ${last.ok ? c.result(last.added, last.removed, last.failed, last.unchanged) : last.why === "reconnect" ? c.accessReconnect : g.failed}` : c.never} />
            <Row title={c.lastError} meta={last?.reason ? `Google said: ${last.reason}` : c.none}>{last?.reason ? <p className="text-xs text-muted">{c.errorHint}</p> : null}</Row>
          </Rows>
          <p className="mt-2 text-xs text-muted">{c.testingNote}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" disabled={busy} onClick={() => void run(prefs, false)}>{busy ? g.syncing : g.syncNow}</Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void check()}>{c.recheck}</Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(prefs, true)}>{c.resync}</Button>
            <Button size="sm" variant="ghost" onClick={async () => { await fetch("/api/calendar/google", { method: "DELETE" }).catch(() => null); await check(); }}>{g.disconnect}</Button>
          </div>
          <p className="mt-1 text-xs text-muted">{c.resyncHint} {cards.length} card{cards.length === 1 ? "" : "s"} would go.</p>

          <h4 className="mt-4 text-sm font-semibold text-ink">{c.settings}</h4>
          <div className="mt-2 flex flex-col gap-3">
            <label className="flex items-start gap-2 text-sm text-ink">
              <input type="checkbox" className="mt-1" checked={prefs.auto} onChange={(e) => change({ auto: e.target.checked })} />
              <span>{c.auto}<span className="block text-xs text-muted">{c.autoHint}</span></span>
            </label>
            <label className="flex flex-col gap-1 text-sm text-ink">{c.who}
              <select className={selectClass} value={prefs.who} onChange={(e) => change({ who: e.target.value as GcalPrefs["who"] }, true)}>
                <option value="all">{c.whoAll}</option><option value="mine">{c.whoMine}</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm text-ink">{c.remind}
              <select className={selectClass} value={prefs.remind} onChange={(e) => change({ remind: e.target.value as GcalPrefs["remind"] }, true)}>
                <option value="day-before">{c.remindDay}</option><option value="two-days">{c.remindTwo}</option><option value="none">{c.remindNone}</option>
              </select>
            </label>
          </div>
        </>
      )}
    </Panel>
  );
}
