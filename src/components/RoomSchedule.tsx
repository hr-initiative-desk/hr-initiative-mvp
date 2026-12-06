"use client";

// Schedule a live room ahead (Mo, Dec 6): pick a time and people. Everyone can download a calendar file that opens this room;
// signed-in teammates also get a join invite from a day before (room:invite with startsAt); and when Google Calendar is connected
// (the calendar thread's server code) the room goes straight onto the person's own calendar. On the demo the invites are samples.
import { useEffect, useRef, useState } from "react";
import { CalendarClock, CalendarPlus, Download, Send, X } from "lucide-react";
import { makeFunctionReference } from "convex/server";
import { Button, Chip, fieldClass, selectClass } from "@/ui/kit";
import { buildIcs, icsFileName } from "@/lib/calendar/ics";
import { downloadIcs } from "@/lib/calendar/download";
import { DURATIONS, defaultStart, readSlot, roomEvent } from "@/lib/room/schedule";
import { convexClient } from "@/components/ConvexClerk";
import { roomInvite as ri, schedule as t } from "@/ui/copy/roomInvite";
import type { Invitee } from "@/components/RoomInvite";

type Said = { ok: boolean; text: string; link?: string };

export default function RoomSchedule({ people, sample }: { people: Invitee[]; sample: boolean }) {
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState("");
  const [minutes, setMinutes] = useState<number>(30);
  const [title, setTitle] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<Said | null>(null);
  const [google, setGoogle] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const close = () => { setOpen(false); box.current?.querySelector<HTMLButtonElement>("button")?.focus(); };

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    const down = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("keydown", key); window.addEventListener("pointerdown", down);
    box.current?.querySelector<HTMLInputElement>("input")?.focus();
    return () => { window.removeEventListener("keydown", key); window.removeEventListener("pointerdown", down); };
  }, [open]);

  // Google Calendar is offered only when it is switched on and this person has connected it.
  useEffect(() => {
    if (!open || sample) return;
    let on = true;
    fetch("/api/calendar/google", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((s: { enabled?: boolean; connected?: boolean } | null) => { if (on) setGoogle(Boolean(s?.enabled && s?.connected)); }).catch(() => {});
    return () => { on = false; };
  }, [open, sample]);

  const chosen = () => people.filter((p) => picked.has(p.id));
  const names = () => chosen().map((p) => p.name);
  const slot = () => readSlot({ start, minutes, title });
  const toggle = (id: string) => (setSaid(null), setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; }));

  function download() {
    const r = slot();
    if (!r.ok) { setSaid({ ok: false, text: r.why }); return; }
    downloadIcs(icsFileName(r.slot.title), buildIcs(r.slot.title, [roomEvent(r.slot, window.location.origin, names())]));
    setSaid({ ok: true, text: t.downloaded });
  }

  async function invite() {
    const r = slot();
    if (!r.ok) { setSaid({ ok: false, text: r.why }); return; }
    const who = names().join(", ");
    if (sample) { setSaid({ ok: true, text: t.sampleInvited(who) }); return; }
    if (!convexClient) { setSaid({ ok: false, text: ri.failed }); return; }
    setBusy(true);
    try {
      const res = (await convexClient.mutation(makeFunctionReference<"mutation">("room:invite"), { to: chosen().map((p) => p.id), startsAt: r.slot.start.getTime(), email: true, tz: Intl.DateTimeFormat().resolvedOptions().timeZone })) as { emailed?: number };
      setSaid({ ok: true, text: `${t.invited(who, r.slot.start.toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }))} ${ri.emailed(res.emailed ?? 0, picked.size)}` });
    } catch (e) {
      setSaid({ ok: false, text: JSON.stringify((e as { data?: unknown })?.data ?? "").includes("RateLimited") ? ri.tooMany : ri.failed });
    } finally { setBusy(false); }
  }

  async function toGoogle() {
    const r = slot();
    if (!r.ok) { setSaid({ ok: false, text: r.why }); return; }
    setBusy(true);
    const res = await fetch("/api/room/schedule", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ start: r.slot.start.toISOString(), minutes, title: r.slot.title, people: names() }) }).catch(() => null);
    const j = res ? ((await res.json().catch(() => null)) as { ok?: boolean; htmlLink?: string } | null) : null;
    setBusy(false);
    setSaid(j?.ok ? { ok: true, text: t.googleAdded, link: j.htmlLink } : { ok: false, text: t.googleFailed });
  }

  return (
    <div ref={box}>
      <Button icon={CalendarClock} onClick={() => { if (!open && (!start || new Date(start).getTime() < Date.now() + 5 * 60_000)) setStart(defaultStart()); setOpen(!open); setSaid(null); }} aria-expanded={open} aria-controls="room-schedule" data-testid="room-schedule">{t.button}</Button>
      {open ? (
        <div id="room-schedule" role="group" aria-labelledby="room-schedule-title" className="absolute left-0 top-12 z-30 grid w-[min(360px,calc(100vw-48px))] gap-3 rounded-xl border border-line-strong bg-raised p-3 shadow-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p id="room-schedule-title" className="flex items-center gap-2 text-sm font-semibold text-ink">{t.title}{sample ? <Chip tone="warn">{ri.sampleTag}</Chip> : null}</p>
              <p className="mt-0.5 text-xs text-muted">{t.hint}</p>
            </div>
            <Button variant="icon" size="sm" icon={X} aria-label={t.close} onClick={close} />
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <label className="grid gap-1 text-xs font-semibold text-muted">{t.when}
              <input type="datetime-local" value={start} onChange={(e) => { setStart(e.target.value); setSaid(null); }} className={fieldClass} data-testid="room-schedule-start" />
            </label>
            <label className="grid gap-1 text-xs font-semibold text-muted">{t.length}
              <select value={minutes} onChange={(e) => { setMinutes(Number(e.target.value)); setSaid(null); }} className={selectClass}>
                {DURATIONS.map((d) => <option key={d} value={d}>{t.minutes(d)}</option>)}
              </select>
            </label>
          </div>
          <label className="grid gap-1 text-xs font-semibold text-muted">{t.name}
            <input value={title} maxLength={120} placeholder={t.defaultTitle} onChange={(e) => { setTitle(e.target.value); setSaid(null); }} className={fieldClass} />
          </label>
          {people.length ? (
            <fieldset className="grid gap-1">
              <legend className="text-xs font-semibold text-muted">{t.who}</legend>
              <ul className="grid max-h-40 gap-0.5 overflow-y-auto">
                {people.map((p) => (
                  <li key={p.id}>
                    <label className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-lg px-2 text-sm text-ink hover:bg-stone">
                      <input type="checkbox" className="size-4 accent-[var(--color-laurel)]" checked={picked.has(p.id)} onChange={() => toggle(p.id)} />{p.name}
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
          ) : null}
          <div className="grid gap-2">
            <Button variant="primary" icon={Download} onClick={download} data-testid="room-schedule-ics">{t.download}</Button>
            {picked.size ? <Button icon={Send} disabled={busy} onClick={invite} data-testid="room-schedule-invite">{t.invite(picked.size)}</Button> : null}
            {google ? <Button icon={CalendarPlus} disabled={busy} onClick={toGoogle} data-testid="room-schedule-google">{t.google}</Button> : null}
          </div>
          {said ? (
            <p role="status" data-testid="room-schedule-said" className={`text-sm ${said.ok ? "text-ok" : "text-porphyry"}`}>
              {said.text}{said.link && /^https:\/\//.test(said.link) ? <> <a href={said.link} target="_blank" rel="noopener" className="font-semibold underline underline-offset-2">{t.googleOpen}</a></> : null}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
