"use client";

// Meeting sources, in two steps so the person stays in charge of what gets read. While the desk is open it asks Granola
// and Tactiq for new meetings every five minutes (titles and dates only) and lists them under "New from your sources".
// The person ticks the ones worth reading; only those go through the reader, net and grounding, and come back as proposals
// in "Needs your yes". "Read new meetings on their own" is an opt-in, and it only reads meetings whose titles look like HR
// work (src/lib/connectors/hrFit.ts): webinars, classes and other calls always wait for the person.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useDesk } from "@/components/desk/DeskProvider";
import { CONNECTOR_IDS, type ConnectorId, type MeetingRef, type SyncedMeeting } from "@/lib/connectors/registry";
import { sampleMeetings } from "@/lib/connectors/samples";
import { autoReadable } from "@/lib/connectors/hrFit";
import { copy } from "@/ui/copy";

const c = copy.sources;
export const SYNC_EVERY_MS = 5 * 60_000;
const LOOKBACK_MS = 7 * 86_400_000;
const LOG_MAX = 8;
/** Meetings read per request. One at a time: the reader takes 20 to 40 seconds each, so one request stays inside the server time limit and the progress bar moves per meeting. */
export const READ_BATCH = 1;
/** With auto-read on, at most this many meetings are read per check, so one busy day never floods "Needs your yes". */
export const AUTO_READ_MAX = 2;

export type SourceStatus = "off" | "live" | "syncing" | "paused" | "reconnect" | "error" | "sample";
export type LogRow = { externalId: string; title: string; date: string | null; at: string; url: string | null; result: "proposed" | "empty" | "failed"; found?: number; sealed?: number };
/** A meeting the source listed that the person has not picked or skipped yet. note: why an earlier read came back empty. */
export type Found = MeetingRef & { note?: "empty" | "failed" };
/** skipped: meetings set aside on purpose, kept with their titles so they can be put back. skipTracked: false on a desk saved
 *  before skips were kept; the next check looks for those older skips once (see recoverSkipped). */
export type Saved = { mode: "off" | "live" | "sample"; paused: boolean; since: string; lastSyncAt: string | null; seen: string[]; log: LogRow[]; problem: "reconnect" | "error" | null; tries?: Record<string, number>; found?: Found[]; autoRead?: boolean; skipped?: Found[]; skipTracked?: boolean };
/** How many skipped meetings are kept to put back; the oldest fall off (they stay in seen, so they are not listed again). */
export const SKIPPED_MAX = 100;
export const MAX_TRIES = 3;
/** Where a read of picked meetings is. Two steps per meeting: fetch it from the source, then read it for commitments.
 *  stageAt is when the current step began, so the bar can creep forward while a slow step runs. */
export type ReadProgress = { total: number; done: number; stage: "fetch" | "read"; title: string; stageAt: number; cancelling: boolean };
export type SourceView = { id: ConnectorId; name: string; status: SourceStatus; lastSyncAt: string | null; log: LogRow[]; mode: Saved["mode"]; paused: boolean; found: Found[]; skipped: Found[]; autoRead: boolean; reading: number; progress: ReadProgress | null };

type SyncState = {
  /** False when the server has no secret for sealing tokens; sample mode still works. */
  liveReady: boolean;
  /** False until this browser's saved sources and the server's sign-ins have both been read. */
  checked: boolean;
  sources: SourceView[];
  connect(id: ConnectorId): void;
  sample(id: ConnectorId): void;
  /** Lists new meetings now (reads nothing unless auto-read is on). */
  syncNow(id: ConnectorId): Promise<void>;
  /** Reads the picked meetings into proposals. */
  read(id: ConnectorId, externalIds: string[]): Promise<void>;
  /** Stops a read in progress. Meetings already read stay read; the rest stay on the list. */
  cancelRead(id: ConnectorId): void;
  /** Sets picked meetings aside without reading them. They move to "Skipped", where Restore puts them back; an Undo toast follows. */
  skip(picks: { id: ConnectorId; ids: string[] }[]): void;
  /** Puts skipped meetings back on the pick list. */
  restore(id: ConnectorId, externalIds: string[]): void;
  setAutoRead(id: ConnectorId, on: boolean): void;
  setPaused(id: ConnectorId, paused: boolean): void;
  disconnect(id: ConnectorId): Promise<void>;
};

const Ctx = createContext<SyncState | null>(null);
export function useSync(): SyncState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSync must be used inside SyncProvider");
  return v;
}

const blank = (): Saved => ({ mode: "off", paused: false, since: new Date(Date.now() - LOOKBACK_MS).toISOString(), lastSyncAt: null, seen: [], log: [], problem: null, found: [], autoRead: false, skipped: [], skipTracked: true });
/** What a card shows before this desk's sources are loaded (no clock read, so the page can prerender). */
const OFF: Saved = { mode: "off", paused: false, since: "", lastSyncAt: null, seen: [], log: [], problem: null, found: [], autoRead: false };
const storeKey = (ws: string) => `hrid-sources-v1:${ws}`;
// A pause belongs to the person, not the desk: a fresh desk (Start a fresh desk) starts with the same sources paused.
const PAUSED_KEY = "hrid-sources-paused-v1";
function readPaused(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(PAUSED_KEY) ?? "[]") as string[]); } catch { return new Set(); }
}
function readSaved(ws: string): Record<ConnectorId, Saved> {
  const paused = readPaused();
  const base = { granola: { ...blank(), paused: paused.has("granola") }, tactiq: { ...blank(), paused: paused.has("tactiq") } };
  try {
    const got = { ...base, ...(JSON.parse(localStorage.getItem(storeKey(ws)) ?? "{}") as Partial<Record<ConnectorId, Saved>>) };
    for (const id of CONNECTOR_IDS) got[id] = unstick(got[id]);
    return got;
  } catch { return base; }
}

/** Pure: a meeting that was set aside without being read (nothing to read, or a failed read) can be listed again.
 *  Only meetings read into proposals, or skipped on purpose, stay done. Exported for tests. */
export function unstick(s: Saved): Saved {
  const unread = new Set(s.log.filter((r) => r.result !== "proposed").map((r) => r.externalId));
  return unread.size ? { ...s, seen: s.seen.filter((id) => !unread.has(id)), tries: {} } : s;
}

/** Pure: adds newly listed meetings to the pick list, newest first, never twice and never one already done. Exported for tests. */
export function addFound(s: Saved, listed: MeetingRef[]): Saved {
  const have = new Set([...(s.found ?? []).map((f) => f.externalId), ...s.seen, ...(s.skipped ?? []).map((f) => f.externalId)]);
  const fresh = listed.filter((m) => !have.has(m.externalId));
  if (!fresh.length) return s;
  const found = [...(s.found ?? []), ...fresh].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  return { ...s, found };
}

/** Pure: marks meetings done (read): off the pick list (and the skipped list) and into seen, so they are never listed again. Exported for tests. */
export function markDone(s: Saved, ids: string[]): Saved {
  const done = new Set(ids);
  const seen = [...s.seen, ...ids.filter((x) => !s.seen.includes(x))].slice(-500);
  return { ...s, seen, found: (s.found ?? []).filter((f) => !done.has(f.externalId)), skipped: (s.skipped ?? []).filter((f) => !done.has(f.externalId)) };
}

/** Pure: sets picked meetings aside without reading them. They leave the pick list, are not listed again by a check, and wait
 *  under "Skipped" (newest first) with their titles, so Restore can put them back. Exported for tests. */
export function markSkipped(s: Saved, ids: string[]): Saved {
  const want = new Set(ids);
  const moved = (s.found ?? []).filter((f) => want.has(f.externalId)).map(({ externalId, title, date, url }) => ({ externalId, title, date, url }));
  if (!moved.length) return s;
  const has = new Set(moved.map((f) => f.externalId));
  const skipped = [...moved, ...(s.skipped ?? []).filter((f) => !has.has(f.externalId))].slice(0, SKIPPED_MAX);
  return { ...markDone({ ...s, skipped: [] }, moved.map((f) => f.externalId)), skipped };
}

/** Pure: puts skipped meetings back on the pick list, exactly those ids and nothing else. Exported for tests. */
export function restoreSkipped(s: Saved, ids: string[]): Saved {
  const want = new Set(ids);
  const back = (s.skipped ?? []).filter((f) => want.has(f.externalId));
  if (!back.length) return s;
  const out = new Set(back.map((f) => f.externalId));
  const cleared = { ...s, seen: s.seen.filter((x) => !out.has(x)), skipped: (s.skipped ?? []).filter((f) => !out.has(f.externalId)), found: (s.found ?? []).filter((f) => !out.has(f.externalId)) };
  return addFound(cleared, back);
}

/** Pure, once per source: a desk saved before skips were kept only has the ids in seen. A meeting the source lists again that
 *  is in seen, was never read into proposals (not in the log as read, no desk meeting saved under its source id) is an older skip: it goes
 *  to the skipped list so it can be put back. Read meetings are never touched. Exported for tests. */
export function recoverSkipped(s: Saved, listed: MeetingRef[], readIds: string[]): Saved {
  const seen = new Set(s.seen);
  const read = new Set([...s.log.filter((r) => r.result === "proposed").map((r) => r.externalId), ...readIds]);
  const have = new Set((s.skipped ?? []).map((f) => f.externalId));
  const older = listed.filter((m) => seen.has(m.externalId) && !read.has(m.externalId) && !have.has(m.externalId));
  const skipped = [...(s.skipped ?? []), ...older].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "")).slice(0, SKIPPED_MAX);
  return { ...s, skipped, skipTracked: true };
}

/** Pure: the status a card shows. Exported for tests. */
export function statusOf(s: Saved, busy: boolean): SourceStatus {
  if (s.mode === "off") return "off";
  if (busy) return "syncing";
  if (s.mode === "live" && s.problem) return s.problem;
  if (s.paused) return "paused";
  return s.mode === "sample" ? "sample" : "live";
}

export function SyncProvider({ children }: { children: ReactNode }) {
  const desk = useDesk();
  const deskRef = useRef(desk);
  useEffect(() => { deskRef.current = desk; });
  const ws = desk.workspaceId;
  const [saved, setSaved] = useState<Record<ConnectorId, Saved> | null>(null);
  const savedRef = useRef(saved);
  const [busy, setBusy] = useState<Set<ConnectorId>>(new Set());
  const lock = useRef<Set<ConnectorId>>(new Set());
  const [liveReady, setLiveReady] = useState(false);
  const [serverOn, setServerOn] = useState<Set<ConnectorId> | null>(null);

  const write = useCallback((id: ConnectorId, patch: (s: Saved) => Saved) => {
    if (!ws) return;
    const cur = savedRef.current ?? readSaved(ws);
    const next = { ...cur, [id]: patch(cur[id]) };
    savedRef.current = next;
    setSaved(next);
    try {
      localStorage.setItem(storeKey(ws), JSON.stringify(next));
      localStorage.setItem(PAUSED_KEY, JSON.stringify(CONNECTOR_IDS.filter((x) => next[x].paused)));
    } catch { /* private mode: kept in memory */ }
  }, [ws]);

  // Load this desk's sources, then ask the server which ones this browser has signed in to.
  useEffect(() => {
    if (!ws) return;
    const s = readSaved(ws);
    savedRef.current = s;
    queueMicrotask(() => setSaved(s));
    fetch("/api/connectors", { cache: "no-store" }).then((r) => r.json()).then((d: { live: boolean; sources: { id: ConnectorId; connected: boolean }[] }) => {
      setLiveReady(d.live);
      setServerOn(new Set(d.sources.filter((x) => x.connected).map((x) => x.id)));
    }).catch(() => {
      // The status check itself failed (offline, a server blip): keep every source as it was instead of showing a live one as
      // signed out. Its next check reports a real sign-in problem as "Sign in again".
      setServerOn(new Set(CONNECTOR_IDS.filter((id) => s[id].mode === "live")));
    });
  }, [ws]);

  // A live sign-in on the server wins over sample mode; a lost one falls back to off.
  useEffect(() => {
    if (!serverOn || !savedRef.current) return;
    for (const id of CONNECTOR_IDS) {
      const s = savedRef.current[id];
      if (serverOn.has(id) && s.mode !== "live") queueMicrotask(() => write(id, (x) => ({ ...blank(), log: x.log, seen: x.seen, paused: x.paused, skipped: x.skipped ?? [], skipTracked: x.skipTracked ?? !x.seen.length, mode: "live" })));
      if (!serverOn.has(id) && s.mode === "live") queueMicrotask(() => write(id, (x) => ({ ...x, mode: "off", problem: null })));
    }
  }, [serverOn, write]);

  const [progress, setProgress] = useState<Record<string, ReadProgress>>({});
  const aborts = useRef<Record<string, AbortController>>({});
  const logRow = (row: LogRow) => (x: Saved): Saved => ({ ...x, log: [row, ...x.log.filter((r) => r.externalId !== row.externalId)].slice(0, LOG_MAX) });

  const fail = useCallback((id: ConnectorId, code: string | undefined, quiet: boolean) => {
    const problem = code === "reconnect" ? "reconnect" : "error";
    write(id, (x) => ({ ...x, problem }));
    if (!quiet) deskRef.current.say({ tone: "warn", text: problem === "reconnect" ? c.reconnectNote(c.names[id]) : c.down(c.names[id]) });
  }, [write]);

  // Step 2: read the meetings the person picked, one at a time, each into proposals. Done ones leave the list.
  // Each meeting is two steps (fetch it, read it) and the person sees which one, with a Cancel that stops at once.
  const read = useCallback(async (id: ConnectorId, externalIds: string[]) => {
    const s = savedRef.current?.[id];
    if (!s || s.mode === "off" || !deskRef.current.repo || aborts.current[id]) return;
    const picked = (s.found ?? []).filter((f) => externalIds.includes(f.externalId));
    if (!picked.length) return;
    const name = c.names[id];
    const ctl = new AbortController();
    aborts.current[id] = ctl;
    let read = 0;
    let stopped = false;
    const step = (done: number, stage: ReadProgress["stage"], title: string) => setProgress((p) => ({ ...p, [id]: { total: picked.length, done, stage, title, stageAt: Date.now(), cancelling: ctl.signal.aborted } }));
    try {
      for (let i = 0; i < picked.length; i += READ_BATCH) {
        if (ctl.signal.aborted) { stopped = true; break; }
        const batch = picked.slice(i, i + READ_BATCH);
        step(i, "fetch", batch[0].title);
        let meetings: SyncedMeeting[] = [];
        let waiting: string[] = [];
        let failed: string[] = [];
        if (s.mode === "sample") {
          const all = sampleMeetings(id);
          meetings = batch.map((b) => all.find((m) => m.externalId === b.externalId)).filter((m): m is SyncedMeeting => !!m);
        } else {
          const res = await fetch(`/api/connectors/${id}/sync`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ refs: batch.map(({ externalId, title, date, url }) => ({ externalId, title, date, url })) }), signal: AbortSignal.any([ctl.signal, AbortSignal.timeout(75_000)]) });
          const out = (await res.json()) as { ok: boolean; code?: string; meetings?: SyncedMeeting[]; waiting?: string[]; failed?: string[] };
          if (!out.ok) { fail(id, out.code, false); return; }
          meetings = out.meetings ?? []; waiting = out.waiting ?? []; failed = out.failed ?? [];
        }
        const at = new Date().toISOString();
        const note = (ids: string[], why: "empty" | "failed") => write(id, (x) => ({ ...x, found: (x.found ?? []).map((f) => (ids.includes(f.externalId) ? { ...f, note: why } : f)) }));
        note(waiting, "empty");
        note(failed, "failed");
        for (const m of meetings) {
          if (ctl.signal.aborted) { stopped = true; break; }
          step(i, "read", m.title);
          const r = await deskRef.current.ingest({ key: `${id}:${m.externalId}`, title: m.title, notes: m.text, date: m.date, signal: ctl.signal });
          if (!r.ok && ctl.signal.aborted) { stopped = true; break; }
          const row: LogRow = { externalId: m.externalId, title: m.title, date: m.date, at, url: m.url, result: r.ok ? "proposed" : "failed", ...(r.ok ? { found: r.found, sealed: r.sealed } : {}) };
          write(id, (x) => logRow(row)(r.ok ? markDone(x, [m.externalId]) : x));
          if (!r.ok) note([m.externalId], "failed");
          if (r.ok) read += 1;
        }
        if (stopped) break;
        step(i + batch.length, "fetch", "");
      }
      write(id, (x) => ({ ...x, problem: null }));
      deskRef.current.say(stopped ? { tone: "ok", text: c.readStopped(read) } : read ? { tone: "ok", text: c.pulled(name, read) } : { tone: "warn", text: c.nothingRead(name) });
    } catch {
      if (ctl.signal.aborted) deskRef.current.say({ tone: "ok", text: c.readStopped(read) });
      else fail(id, undefined, false);
    } finally {
      delete aborts.current[id];
      setProgress((p) => { const n = { ...p }; delete n[id]; return n; });
    }
  }, [fail, write]);

  // Step 1: list new meetings (titles and dates only). Nothing is read unless the person turned auto-read on.
  const pull = useCallback(async (id: ConnectorId, quiet: boolean) => {
    const s = savedRef.current?.[id];
    if (!s || s.mode === "off" || lock.current.has(id) || !deskRef.current.repo) return;
    lock.current.add(id);
    setBusy((b) => new Set(b).add(id));
    const name = c.names[id];
    let auto: string[] = [];
    try {
      let listed: MeetingRef[] = [];
      if (s.mode === "sample") {
        listed = sampleMeetings(id).map(({ externalId, title, date, url }) => ({ externalId, title, date, url }));
      } else {
        // Once, on a desk saved before skips were kept, ask for the full list so older skips can be found and put back.
        const res = await fetch(`/api/connectors/${id}/sync`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ since: s.since, skip: s.skipTracked ? s.seen : [] }), signal: AbortSignal.timeout(45_000) });
        const out = (await res.json()) as { ok: boolean; code?: string; found?: MeetingRef[] };
        if (!out.ok) { fail(id, out.code, quiet); return; }
        listed = out.found ?? [];
      }
      // Recovery trusts the desk's own meetings to know what was read, so it waits until they have loaded for this person.
      const d = deskRef.current;
      const canRecover = d.loaded && !d.viewerIsColleague;
      const readIds = d.meetings.filter((m) => m.source === id && m.sourceId).map((m) => m.sourceId!);
      const before = new Set((savedRef.current?.[id].found ?? []).map((f) => f.externalId));
      write(id, (x) => ({ ...addFound(x.skipTracked || !canRecover ? x : recoverSkipped(x, listed, readIds), listed), lastSyncAt: new Date().toISOString(), problem: null }));
      const now = savedRef.current?.[id];
      const fresh = (now?.found ?? []).filter((f) => !before.has(f.externalId));
      if (now?.autoRead) {
        // Only meetings that look like HR read on their own; the rest stay on the pick list, and the person hears how many.
        auto = fresh.filter((f) => !f.note && autoReadable(f.title)).slice(0, AUTO_READ_MAX).map((f) => f.externalId);
        // Held means "did not look like HR", not "over the per-check cap": capped HR meetings read on the next check.
        const held = fresh.filter((f) => !f.note && !autoReadable(f.title)).length;
        if (held > 0) deskRef.current.say({ tone: "ok", text: c.heldForPick(name, held) });
      } else if (fresh.length) deskRef.current.say({ tone: "ok", text: c.listed(name, fresh.length) });
      else if (!quiet) deskRef.current.say({ tone: "ok", text: c.upToDate(name) });
    } catch {
      fail(id, undefined, quiet);
    } finally {
      lock.current.delete(id);
      setBusy((b) => { const n = new Set(b); n.delete(id); return n; });
    }
    if (auto.length) await read(id, auto);
  }, [fail, read, write]);

  const pullAll = useCallback(async (quiet: boolean) => {
    for (const id of CONNECTOR_IDS) {
      const s = savedRef.current?.[id];
      if (s && s.mode !== "off" && !s.paused) await pull(id, quiet);
    }
  }, [pull]);

  // Back from a sign-in: say so, sync that source now, and tidy the address bar.
  const ready = Boolean(saved && serverOn && desk.repo);
  useEffect(() => {
    if (!ready) return;
    const q = new URLSearchParams(window.location.search);
    const ok = q.get("connected");
    const bad = q.get("connect_error");
    if (!ok && !bad) return;
    q.delete("connected"); q.delete("connect_error");
    window.history.replaceState(null, "", `${window.location.pathname}${q.size ? `?${q}` : ""}`);
    if (ok && (CONNECTOR_IDS as string[]).includes(ok)) {
      deskRef.current.say({ tone: "ok", text: c.connected(c.names[ok]) });
      queueMicrotask(() => { void pull(ok as ConnectorId, true); });
    } else if (bad) {
      deskRef.current.say({ tone: "warn", text: bad === "not_ready" ? c.notReady : c.connectFailed(c.names[bad] ?? "The source") });
    }
  }, [ready, pull]);

  // The schedule: once when the desk opens, then every five minutes, and when the tab comes back into view.
  useEffect(() => {
    if (!ready) return;
    const first = setTimeout(() => { void pullAll(true); }, 1500);
    const timer = setInterval(() => { void pullAll(true); }, SYNC_EVERY_MS);
    const onShow = () => {
      if (document.visibilityState !== "visible") return;
      const stale = CONNECTOR_IDS.some((id) => { const t = savedRef.current?.[id].lastSyncAt; return !t || Date.now() - Date.parse(t) > SYNC_EVERY_MS; });
      if (stale) void pullAll(true);
    };
    document.addEventListener("visibilitychange", onShow);
    return () => { clearTimeout(first); clearInterval(timer); document.removeEventListener("visibilitychange", onShow); };
  }, [ready, pullAll]);

  const value = useMemo<SyncState>(() => ({
    liveReady,
    checked: saved !== null && serverOn !== null,
    sources: CONNECTOR_IDS.map((id) => {
      const s = saved?.[id] ?? OFF;
      return { id, name: c.names[id], status: statusOf(s, busy.has(id) || id in progress), lastSyncAt: s.lastSyncAt, log: s.log, mode: s.mode, paused: s.paused, found: s.found ?? [], skipped: s.skipped ?? [], autoRead: Boolean(s.autoRead), reading: progress[id] ? progress[id].total - progress[id].done : 0, progress: progress[id] ?? null };
    }),
    // A full page load on purpose: the server answers with a redirect to the source's own sign-in page.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    connect: (id) => { window.location.href = `/api/connectors/${id}/connect?back=${encodeURIComponent(window.location.pathname)}`; },
    sample: (id) => { write(id, (s) => ({ ...s, mode: "sample", paused: false, problem: null })); queueMicrotask(() => { void pull(id, false); }); },
    syncNow: (id) => pull(id, false),
    read,
    cancelRead: (id) => {
      const ctl = aborts.current[id];
      if (!ctl) return;
      ctl.abort();
      setProgress((p) => (p[id] ? { ...p, [id]: { ...p[id], cancelling: true } } : p));
    },
    skip: (picks) => {
      const groups = picks.filter((g) => g.ids.length);
      if (!groups.length) return;
      for (const g of groups) write(g.id, (s) => markSkipped(s, g.ids));
      // Undo puts back exactly the meetings this press skipped, across sources, and nothing skipped earlier.
      const n = groups.reduce((k, g) => k + g.ids.length, 0);
      deskRef.current.say({ tone: "ok", text: c.skippedToast(n), back: { id: `skip:${Date.now()}:${n}`, run: () => {
        for (const g of groups) write(g.id, (s) => restoreSkipped(s, g.ids));
        deskRef.current.say({ tone: "ok", text: c.restored(n) });
      } } });
    },
    restore: (id, ids) => { write(id, (s) => restoreSkipped(s, ids)); deskRef.current.say({ tone: "ok", text: c.restored(ids.length) }); },
    setAutoRead: (id, on) => write(id, (s) => ({ ...s, autoRead: on })),
    setPaused: (id, paused) => write(id, (s) => ({ ...s, paused })),
    disconnect: async (id) => {
      if (savedRef.current?.[id].mode === "live") await fetch(`/api/connectors/${id}`, { method: "DELETE" }).catch(() => {});
      setServerOn((on) => { const n = new Set(on); n.delete(id); return n; });
      write(id, (s) => ({ ...s, mode: "off", paused: false, problem: null, found: [] }));
    },
  }), [liveReady, saved, serverOn, busy, progress, pull, read, write]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
