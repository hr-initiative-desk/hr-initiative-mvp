"use client";

// Built-in reminders (Dec 6): the bell and its inbox, the reminder picker on a card or project, the engine that fires
// them, and the calendar (.ics) downloads. Rules live in src/lib/reminders and src/lib/calendar; this file holds storage
// (this browser, per desk and person), timers and the views. A reminder's text is read at fire time from the viewer's
// readable cards, and a browser notification never names a sealed card.
import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Bell, BellRing, CalendarPlus, Lock, X } from "lucide-react";
import { useDesk, newKey } from "@/components/desk/DeskProvider";
import { useNow } from "@/components/desk/useNow";
import { Button, Chip, fieldClass } from "@/ui/kit";
import { reminders as c, reminderText } from "@/ui/copy/reminders";
import { dueNow, fireTime, forTarget, inAppText, outsideText, parseReminders, sampleReminders, upsert, type Reminder, type Target, type When } from "@/lib/reminders/reminders";
import { buildIcs, icsFileName } from "@/lib/calendar/ics";
import { DAY_BEFORE_9AM, dueEvents } from "@/lib/calendar/due";
import { downloadIcs } from "@/lib/calendar/download";
import { projectOf } from "@/lib/projects/summary";
import { projectHref } from "@/lib/projects/view";
import { isMine } from "@/lib/people/mine";
import type { Item } from "@/lib/data/types";
import { GoogleAutoSync, GoogleCalendarPanel } from "@/components/desk/GoogleCalendar";

const xBtn = "inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md border border-transparent text-muted transition-colors duration-150 hover:border-line hover:bg-stone hover:text-ink active:bg-stone-2";

/* ---------- Storage: one list per desk and person, in this browser ---------- */
const KEY = (scope: string) => `hrid-reminders:${scope}`;
const SAMPLED = (scope: string) => `hrid-reminders-sampled:${scope}`;
const EMPTY: Reminder[] = [];
const cache = new Map<string, Reminder[]>();
const listeners = new Set<() => void>();

function read(scope: string): Reminder[] {
  const hit = cache.get(scope);
  if (hit) return hit;
  let list = EMPTY;
  try { list = parseReminders(localStorage.getItem(KEY(scope))); } catch { /* private mode: in memory only */ }
  cache.set(scope, list);
  return list;
}
function write(scope: string, list: Reminder[]) {
  cache.set(scope, list);
  try { localStorage.setItem(KEY(scope), JSON.stringify(list)); } catch { /* kept in memory for this tab */ }
  listeners.forEach((l) => l());
}
function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => { if (e.key?.startsWith("hrid-reminders:")) { cache.clear(); l(); } };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(l); window.removeEventListener("storage", onStorage); };
}

export function useReminders() {
  const desk = useDesk();
  const scope = desk.aiScope;
  const list = useSyncExternalStore(subscribe, () => read(scope), () => EMPTY);
  const save = useCallback((f: (l: Reminder[]) => Reminder[]) => write(scope, f(read(scope))), [scope]);
  return { list, save, scope };
}

/* ---------- Engine: fires due reminders, seeds the demo's samples ---------- */
/** `sync` off in the Sprig desktop app: it fires reminders for Sprig's count bubble only, with no system notices (an open
 *  browser desk would notify too) and no calendar sync (the desk owns it). */
export function ReminderEngine({ sync = true }: { sync?: boolean } = {}) {
  const desk = useDesk();
  const { list, save, scope } = useReminders();
  const [tick, setTick] = useState(0);
  useEffect(() => { const t = setInterval(() => setTick((n) => n + 1), 5000); return () => clearInterval(t); }, []);

  // Demo: three sample reminders that go off in the first two minutes, once per loaded demo (its first meeting's id).
  const demoMark = desk.meetings.find((m) => m.demo)?.id ?? null;
  useEffect(() => {
    if (!desk.loaded || !demoMark || desk.items.length === 0) return;
    try {
      if (localStorage.getItem(SAMPLED(scope)) === demoMark) return;
      localStorage.setItem(SAMPLED(scope), demoMark);
    } catch { return; }
    const fresh = sampleReminders(desk.items, new Date(), newKey);
    save((l) => [...l.filter((r) => !r.sample), ...fresh]);
  }, [desk.loaded, demoMark, desk.items, scope, save]);

  const items = desk.items;
  const goals = desk.goals;
  const say = desk.say;
  useEffect(() => {
    if (!desk.loaded) return;
    const now = new Date();
    if (!dueNow(list, items, goals, now).length) return;
    // Claim against what is stored now, so a second open tab that already fired these does not fire them again.
    cache.delete(scope);
    const due = dueNow(read(scope), items, goals, now);
    if (!due.length) { listeners.forEach((l) => l()); return; }
    const at = now.toISOString();
    save((l) => l.map((r) => (due.some((d) => d.id === r.id) ? { ...r, firedAt: at } : r)));
    const first = inAppText(due[0], items, reminderText, now);
    if (first) say({ tone: "ok", text: c.toast(first.title) });
    if (sync && typeof Notification !== "undefined" && Notification.permission === "granted") {
      for (const r of due.slice(0, 3)) {
        const t = outsideText(r, items, reminderText, now);
        if (t) { try { new Notification(t.title, { body: t.body, tag: r.id, icon: "/icon-192.png" }); } catch { /* some browsers only notify from a service worker */ } }
      }
    }
    // tick re-runs this every few seconds; list, items and goals re-run it when they change.
  }, [tick, list, items, goals, desk.loaded, save, say, scope, sync]);
  return sync ? <GoogleAutoSync /> : null;
}

/** How many fired reminders this person has not read yet. A count only: Sprig never shows a reminder's title.
 *  `markRead` is for the Sprig desktop app, whose storage is not the browser desk's, so opening the desk from her counts as reading. */
export function useUnreadReminders(): { count: number; markRead: () => void } {
  const desk = useDesk();
  const { list, save } = useReminders();
  const now = useNow() ?? new Date();
  const count = list.filter((r) => r.firedAt && !r.readAt && inAppText(r, desk.items, reminderText, now)).length;
  const markRead = useCallback(() => { const at = new Date().toISOString(); save((l) => l.map((r) => (r.firedAt && !r.readAt ? { ...r, readAt: at } : r))); }, [save]);
  return { count, markRead };
}

/* ---------- Bell and inbox ---------- */
export function ReminderBell({ compact = false }: { compact?: boolean }) {
  const desk = useDesk();
  const { list, save } = useReminders();
  const now = useNow();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const unread = list.filter((r) => r.firedAt && !r.readAt && inAppText(r, desk.items, reminderText, now ?? new Date())).length;

  const bellBtn = useRef<HTMLButtonElement>(null);
  const close = useCallback((refocus: boolean) => { setOpen(false); if (refocus) bellBtn.current?.focus(); }, []);
  useEffect(() => {
    if (!open) return;
    box.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    const onDown = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [open]);

  const btn = compact
    ? "relative inline-flex size-9 items-center justify-center rounded-lg border border-[#2E3239] text-on-rail-muted hover:bg-rail-hover hover:text-on-rail cursor-pointer transition-colors duration-150 active:bg-rail-sel"
    : "relative inline-flex size-10 cursor-pointer items-center justify-center rounded-lg border border-line-strong bg-raised text-ink transition-colors duration-150 hover:border-muted hover:bg-stone active:bg-stone-2";
  const Icon = unread ? BellRing : Bell;
  return (
    <div ref={box} className="relative" onKeyDown={(e) => { if (open && e.key === "Escape") { e.stopPropagation(); e.preventDefault(); close(true); } }}>
      <button ref={bellBtn} type="button" data-testid="reminder-bell" className={btn} aria-label={c.bellCount(unread)} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((o) => !o)}>
        <Icon size={compact ? 16 : 18} aria-hidden className={unread ? "reminder-ring" : undefined} />
        {unread ? <b aria-hidden className="absolute -right-1.5 -top-1.5 min-w-5 rounded-full bg-[#D9B45E] px-1 text-center text-xs leading-5 text-[#16181C]">{unread}</b> : null}
      </button>
      {open ? <Inbox list={list} save={save} compact={compact} onClose={() => close(false)} /> : null}
    </div>
  );
}

function Inbox({ list, save, onClose, compact }: { list: Reminder[]; save: ReturnType<typeof useReminders>["save"]; onClose: () => void; compact: boolean }) {
  const desk = useDesk();
  const now = useNow() ?? new Date();
  const [perm, setPerm] = useState<NotificationPermission | "none">(() => (typeof Notification === "undefined" ? "none" : Notification.permission));
  const fired = list.filter((r) => r.firedAt).sort((a, b) => b.firedAt!.localeCompare(a.firedAt!))
    .map((r) => ({ r, t: inAppText(r, desk.items, reminderText, now) })).filter((x) => x.t);
  const upcoming = list.filter((r) => !r.firedAt).map((r) => ({ r, t: inAppText(r, desk.items, reminderText, now), at: fireTime(r, desk.items, desk.goals) }))
    .filter((x) => x.t && x.at).sort((a, b) => a.at!.getTime() - b.at!.getTime());
  const anySample = list.some((r) => r.sample);
  // What was new when the inbox opened stays highlighted while it is open, though opening marks it read.
  const [fresh] = useState(() => new Set(list.filter((r) => r.firedAt && !r.readAt).map((r) => r.id)));

  // Reading the inbox marks what is in it as read.
  useEffect(() => {
    if (list.some((r) => r.firedAt && !r.readAt)) { const at = new Date().toISOString(); save((l) => l.map((r) => (r.firedAt && !r.readAt ? { ...r, readAt: at } : r))); }
  }, [list, save]);

  const go = (r: Reminder) => {
    onClose();
    if (r.target.kind === "card") desk.openItem(r.target.id);
  };
  const remove = (id: string) => save((l) => l.filter((x) => x.id !== id));
  const askNotify = async () => { try { setPerm(await Notification.requestPermission()); } catch { /* unsupported */ } };

  const row = (r: Reminder, t: NonNullable<ReturnType<typeof inAppText>>, meta: string, live: boolean) => (
    <li key={r.id} className={`flex items-start gap-2 rounded-lg border px-3 py-2 ${live ? "border-[#D9B45E]/60 bg-[#FBF3DF] dark:bg-[#3A3020]" : "border-line bg-raised"}`}>
      <div className="min-w-0 flex-1">
        {r.target.kind === "card" ? (
          <button type="button" onClick={() => go(r)} className="cursor-pointer text-left font-semibold leading-snug text-ink underline-offset-2 hover:underline">
            {t.sealed ? <Lock size={14} aria-hidden className="mr-1 inline align-[-1px] text-porphyry" /> : null}{t.title}
          </button>
        ) : (
          <Link href={projectHref(r.target.key)} onClick={onClose} className="font-semibold leading-snug text-ink no-underline underline-offset-2 hover:underline">{t.title}</Link>
        )}
        <p className="text-sm text-ink-body">{t.body}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">{meta}{r.sample ? <Chip tone="laurel">{c.sample}</Chip> : null}</p>
      </div>
      <button type="button" aria-label={c.remove(t.title)} onClick={() => remove(r.id)} className={xBtn}><X size={16} aria-hidden /></button>
    </li>
  );

  return (
    <div role="dialog" aria-label={c.inboxTitle} data-testid="reminder-inbox"
      className={`${compact ? "fixed inset-x-3 top-16" : "absolute right-0 top-full mt-2 w-[min(380px,calc(100vw-24px))]"} z-[90] flex max-h-[min(70dvh,560px)] flex-col gap-3 overflow-y-auto rounded-xl border border-line bg-raised p-4 text-left text-ink shadow-2`}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-bold">{c.inboxTitle}</h2>
        <Button variant="icon" size="sm" icon={X} aria-label={c.close} onClick={onClose} data-autofocus />
      </div>
      {anySample ? <p className="rounded-lg bg-stone px-3 py-2 text-sm text-ink-body">{c.sampleNote}</p> : null}
      {!fired.length && !upcoming.length ? <p className="text-sm text-muted">{c.empty}</p> : null}
      {fired.length ? (
        <section aria-label={c.fired}>
          <h3 className="mb-1.5 text-sm font-semibold text-muted">{c.fired}</h3>
          <ul className="flex flex-col gap-2">{fired.map(({ r, t }) => row(r, t!, c.at(new Date(r.firedAt!)), fresh.has(r.id)))}</ul>
        </section>
      ) : null}
      {upcoming.length ? (
        <section aria-label={c.upcoming}>
          <h3 className="mb-1.5 text-sm font-semibold text-muted">{c.upcoming}</h3>
          <ul className="flex flex-col gap-2">{upcoming.map(({ r, t, at }) => row(r, t!, c.at(at!), false))}</ul>
        </section>
      ) : null}
      <div className="border-t border-line pt-3 text-sm">
        {perm === "default" ? <Button size="sm" icon={BellRing} onClick={() => void askNotify()}>{c.notifyOn}</Button>
          : perm === "denied" ? <p className="text-muted">{c.notifyBlocked}</p>
          : perm === "granted" ? <p className="text-muted">{c.notifyActive}</p> : null}
        <CalendarDownloads className="mt-3" />
        <p className="mt-2 text-xs text-muted">{c.privacy}</p>
      </div>
    </div>
  );
}

/* ---------- Calendar downloads ---------- */
function useDownload() {
  const desk = useDesk();
  return (name: string, file: string, items: readonly Item[]) => {
    const ev = dueEvents(items, { origin: typeof location !== "undefined" ? location.origin : undefined, alarmMinutes: DAY_BEFORE_9AM });
    if (!ev.length) { desk.say({ tone: "warn", text: c.calendarNone }); return; }
    downloadIcs(file, buildIcs(name, ev));
    desk.say({ tone: "ok", text: c.calendarDone(ev.length) });
  };
}

export function CalendarDownloads({ className }: { className?: string }) {
  const desk = useDesk();
  const dl = useDownload();
  const dated = desk.items.filter((i) => i.status !== "done" && i.dueDate);
  const mine = dated.filter((i) => isMine(i.ownerName, desk.myNames));
  return (
    <div className={className}>
      <p className="mb-1.5 flex items-center gap-1.5 font-semibold text-ink"><CalendarPlus size={16} aria-hidden />{c.calendar}</p>
      <div className="flex flex-wrap gap-2">
        {mine.length ? <Button size="sm" onClick={() => dl(c.calName.mine, "my-hr-due-dates.ics", mine)}>{c.calendarMine}</Button> : null}
        <Button size="sm" disabled={!dated.length} onClick={() => dl(c.calName.all, "hr-desk-due-dates.ics", dated)}>{c.calendarAll}</Button>
      </div>
      <p className="mt-1.5 text-xs text-muted">{c.calendarNote}</p>
      <GoogleCalendarPanel />
    </div>
  );
}

/* ---------- Setting a reminder (card drawer, project page) ---------- */
export function RemindPicker({ target, label, dueDate, file, heading = true }: { target: Target; label: string; dueDate: string | null; file?: { name: string; items: readonly Item[] }; heading?: boolean }) {
  const desk = useDesk();
  const { list, save } = useReminders();
  const dl = useDownload();
  const now = useNow();
  const [custom, setCustom] = useState("");
  const uid = useId();
  const tKind = target.kind;
  const tRef = target.kind === "card" ? target.id : target.key;
  const mine = useMemo(() => forTarget(list, tKind === "card" ? { kind: "card", id: tRef } : { kind: "project", key: tRef }).filter((r) => !r.firedAt), [list, tKind, tRef]);

  const add = (when: When, at: string | null) => {
    const r: Reminder = { id: newKey(), target, when, at, createdAt: new Date().toISOString(), firedAt: null, readAt: null };
    const t = fireTime(r, desk.items, desk.goals);
    if (!t || t.getTime() <= Date.now()) { desk.say({ tone: "warn", text: !t ? c.needsDate : c.passed }); return; }
    save((l) => upsert(l, r));
    desk.say({ tone: "ok", text: c.saved(c.at(t)) });
  };
  const passed = (when: When) => {
    if (!now) return true;
    const t = fireTime({ target, when, at: null }, desk.items, desk.goals);
    return !t || t.getTime() <= now.getTime();
  };
  const min = now ? new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : undefined;

  return (
    <section aria-labelledby={heading ? `${uid}-h` : undefined} data-testid="remind-picker">
      {heading ? <h3 id={`${uid}-h`} className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-muted"><Bell size={16} aria-hidden />{c.set}</h3> : <p className="mb-2 text-sm text-muted">{c.setCardNote}</p>}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={!dueDate || passed("day_before")} onClick={() => add("day_before", null)}>{c.dayBefore}</Button>
        <Button size="sm" disabled={!dueDate || passed("morning_of")} onClick={() => add("morning_of", null)}>{c.morningOf}</Button>
      </div>
      <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (custom) { add("custom", new Date(custom).toISOString()); setCustom(""); } }}>
        <label className="sr-only" htmlFor={`${uid}-at`}>{c.customLabel}</label>
        <input id={`${uid}-at`} type="datetime-local" min={min} value={custom} onChange={(e) => setCustom(e.target.value)} className={`${fieldClass} min-h-9 flex-1 text-sm`} />
        <Button size="sm" type="submit" disabled={!custom}>{c.customSet}</Button>
      </form>
      {!dueDate ? <p className="mt-1.5 text-xs text-muted">{c.needsDate}</p> : null}
      {mine.length ? (
        <ul className="mt-2 flex flex-col gap-1" aria-label={c.current}>
          {mine.map((r) => {
            const t = fireTime(r, desk.items, desk.goals);
            return (
              <li key={r.id} className="flex items-center gap-2 text-sm text-ink">
                <BellRing size={14} aria-hidden className="text-muted" />
                <span className="flex-1">{t ? c.at(t) : c.needsDate}{r.sample ? <Chip tone="laurel" className="ml-1.5">{c.sample}</Chip> : null}</span>
                <button type="button" aria-label={c.remove(label)} className={xBtn} onClick={() => { save((l) => l.filter((x) => x.id !== r.id)); desk.say({ tone: "ok", text: c.removed }); }}><X size={16} aria-hidden /></button>
              </li>
            );
          })}
        </ul>
      ) : null}
      {file ? (
        <div className="mt-3">
          <Button size="sm" icon={CalendarPlus} title={c.calendarCardTitle} disabled={!file.items.some((i) => i.dueDate && i.status !== "done")} onClick={() => dl(file.name, icsFileName(file.name), file.items)}>
            {target.kind === "card" ? c.calendarCard : c.calendarProject}
          </Button>
        </div>
      ) : null}
    </section>
  );
}

/** The drawer's block for one card. */
export function DrawerReminders({ item }: { item: Item }) {
  if (item.status === "done") return null;
  return <RemindPicker target={{ kind: "card", id: item.id }} label={item.id} dueDate={item.dueDate} file={{ name: item.sealed ? c.cardFile : item.title, items: [item] }} />;
}

/** The project page's block. */
export function ProjectReminders({ projectKey, name }: { projectKey: string; name: string }) {
  const desk = useDesk();
  const cards = desk.items.filter((i) => projectOf(i) === projectKey);
  const goal = desk.goals.find((g) => g.project === projectKey)?.date ?? null;
  const soonest = cards.filter((i) => i.status !== "done" && i.dueDate).map((i) => i.dueDate!).sort()[0] ?? null;
  return <RemindPicker target={{ kind: "project", key: projectKey }} label={`p-${name}`} dueDate={goal ?? soonest} file={{ name, items: cards }} heading={false} />;
}
