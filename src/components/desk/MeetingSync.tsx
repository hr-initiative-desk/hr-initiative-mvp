"use client";

// Auto-sync for meeting sources. The desk is the agent here: while it is open it asks Granola and Tactiq for new meetings
// every five minutes (and right after you connect), reads each one with the same reader, net and grounding as pasted notes,
// and leaves proposals in "Needs your yes". It never approves anything itself.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useDesk } from "@/components/desk/DeskProvider";
import { CONNECTOR_IDS, type ConnectorId, type SyncedMeeting } from "@/lib/connectors/registry";
import { sampleMeetings } from "@/lib/connectors/samples";
import { copy } from "@/ui/copy";

const c = copy.sources;
export const SYNC_EVERY_MS = 5 * 60_000;
const LOOKBACK_MS = 7 * 86_400_000;
const LOG_MAX = 8;

export type SourceStatus = "off" | "live" | "syncing" | "paused" | "reconnect" | "error" | "sample";
export type LogRow = { externalId: string; title: string; date: string | null; at: string; url: string | null; result: "proposed" | "empty" | "failed"; found?: number; sealed?: number };
export type Saved = { mode: "off" | "live" | "sample"; paused: boolean; since: string; lastSyncAt: string | null; seen: string[]; log: LogRow[]; problem: "reconnect" | "error" | null; tries?: Record<string, number> };
/** A meeting that keeps failing (or has nothing to read) is set aside after this many checks, so it never blocks newer ones
 *  or spends readings forever. */
export const MAX_TRIES = 3;
export type SourceView = { id: ConnectorId; name: string; status: SourceStatus; lastSyncAt: string | null; log: LogRow[]; mode: Saved["mode"]; paused: boolean };

type SyncState = {
  /** False when the server has no secret for sealing tokens; sample mode still works. */
  liveReady: boolean;
  sources: SourceView[];
  connect(id: ConnectorId): void;
  sample(id: ConnectorId): void;
  syncNow(id: ConnectorId): Promise<void>;
  setPaused(id: ConnectorId, paused: boolean): void;
  disconnect(id: ConnectorId): Promise<void>;
};

const Ctx = createContext<SyncState | null>(null);
export function useSync(): SyncState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSync must be used inside SyncProvider");
  return v;
}

const blank = (): Saved => ({ mode: "off", paused: false, since: new Date(Date.now() - LOOKBACK_MS).toISOString(), lastSyncAt: null, seen: [], log: [], problem: null });
/** What a card shows before this desk's sources are loaded (no clock read, so the page can prerender). */
const OFF: Saved = { mode: "off", paused: false, since: "", lastSyncAt: null, seen: [], log: [], problem: null };
const storeKey = (ws: string) => `hrid-sources-v1:${ws}`;
function readSaved(ws: string): Record<ConnectorId, Saved> {
  const base = { granola: blank(), tactiq: blank() };
  try {
    const got = { ...base, ...(JSON.parse(localStorage.getItem(storeKey(ws)) ?? "{}") as Partial<Record<ConnectorId, Saved>>) };
    for (const id of CONNECTOR_IDS) got[id] = unstick(got[id]);
    return got;
  } catch { return base; }
}

/** Pure: a meeting that was set aside without being read (nothing to read, or a failed read) gets another chance when the desk
 *  next opens. Only meetings read into proposals stay done. Exported for tests. */
export function unstick(s: Saved): Saved {
  const unread = new Set(s.log.filter((r) => r.result !== "proposed").map((r) => r.externalId));
  return unread.size ? { ...s, seen: s.seen.filter((id) => !unread.has(id)), tries: {} } : s;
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
    try { localStorage.setItem(storeKey(ws), JSON.stringify(next)); } catch { /* private mode: kept in memory */ }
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
    }).catch(() => setServerOn(new Set()));
  }, [ws]);

  // A live sign-in on the server wins over sample mode; a lost one falls back to off.
  useEffect(() => {
    if (!serverOn || !savedRef.current) return;
    for (const id of CONNECTOR_IDS) {
      const s = savedRef.current[id];
      if (serverOn.has(id) && s.mode !== "live") queueMicrotask(() => write(id, (x) => ({ ...blank(), log: x.log, seen: x.seen, mode: "live" })));
      if (!serverOn.has(id) && s.mode === "live") queueMicrotask(() => write(id, (x) => ({ ...x, mode: "off", problem: null })));
    }
  }, [serverOn, write]);

  // Done meetings are seen at once; a miss is counted and set aside after MAX_TRIES checks.
  const record = useCallback((id: ConnectorId, row: LogRow, done: boolean) => write(id, (s) => {
    const tries = { ...(s.tries ?? {}) };
    if (!done) tries[row.externalId] = (tries[row.externalId] ?? 0) + 1;
    const seen = done || tries[row.externalId] >= MAX_TRIES;
    if (seen) delete tries[row.externalId];
    return {
      ...s,
      tries,
      seen: seen && !s.seen.includes(row.externalId) ? [...s.seen, row.externalId].slice(-500) : s.seen,
      log: [row, ...s.log.filter((r) => r.externalId !== row.externalId)].slice(0, LOG_MAX),
    };
  }), [write]);

  const pull = useCallback(async (id: ConnectorId, quiet: boolean) => {
    const s = savedRef.current?.[id];
    if (!s || s.mode === "off" || lock.current.has(id) || !deskRef.current.repo) return;
    lock.current.add(id);
    setBusy((b) => new Set(b).add(id));
    const name = c.names[id];
    try {
      let meetings: SyncedMeeting[] = [];
      let waiting: { externalId: string; title: string; date: string | null }[] = [];
      let failed: string[] = [];
      if (s.mode === "sample") {
        // One new sample meeting per check, so the second one arrives on its own, like a real day.
        meetings = sampleMeetings(id).filter((m) => !s.seen.includes(m.externalId)).slice(0, 1);
      } else {
        const res = await fetch(`/api/connectors/${id}/sync`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ since: s.since, skip: s.seen }), signal: AbortSignal.timeout(75_000) });
        const out = (await res.json()) as { ok: boolean; code?: string; meetings?: SyncedMeeting[]; waiting?: typeof waiting; failed?: string[] };
        if (!out.ok) {
          const problem = out.code === "reconnect" ? "reconnect" : "error";
          write(id, (x) => ({ ...x, problem }));
          if (!quiet) deskRef.current.say({ tone: "warn", text: problem === "reconnect" ? c.reconnectNote(name) : c.down(name) });
          return;
        }
        meetings = out.meetings ?? [];
        waiting = out.waiting ?? [];
        failed = out.failed ?? [];
      }
      const at = new Date().toISOString();
      for (const w of waiting) record(id, { ...w, at, url: null, result: "empty" }, false);
      for (const f of failed) record(id, { externalId: f, title: s.log.find((r) => r.externalId === f)?.title ?? c.names[id], date: null, at, url: null, result: "failed" }, false);
      let read = 0;
      for (const m of meetings) {
        const r = await deskRef.current.ingest({ key: `${id}:${m.externalId}`, title: m.title, notes: m.text, date: m.date });
        const row: LogRow = { externalId: m.externalId, title: m.title, date: m.date, at, url: m.url, result: r.ok ? "proposed" : "failed", ...(r.ok ? { found: r.found, sealed: r.sealed } : {}) };
        record(id, row, r.ok);
        if (r.ok) read += 1;
      }
      write(id, (x) => ({ ...x, lastSyncAt: at, problem: null }));
      if (read) deskRef.current.say({ tone: "ok", text: c.pulled(name, read) });
      else if (!quiet) deskRef.current.say({ tone: "ok", text: c.upToDate(name) });
    } catch {
      write(id, (x) => ({ ...x, problem: "error" }));
      if (!quiet) deskRef.current.say({ tone: "warn", text: c.down(name) });
    } finally {
      lock.current.delete(id);
      setBusy((b) => { const n = new Set(b); n.delete(id); return n; });
    }
  }, [record, write]);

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
    sources: CONNECTOR_IDS.map((id) => {
      const s = saved?.[id] ?? OFF;
      return { id, name: c.names[id], status: statusOf(s, busy.has(id)), lastSyncAt: s.lastSyncAt, log: s.log, mode: s.mode, paused: s.paused };
    }),
    // A full page load on purpose: the server answers with a redirect to the source's own sign-in page.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    connect: (id) => { window.location.href = `/api/connectors/${id}/connect?back=${encodeURIComponent(window.location.pathname)}`; },
    sample: (id) => { write(id, (s) => ({ ...s, mode: "sample", paused: false, problem: null })); queueMicrotask(() => { void pull(id, false); }); },
    syncNow: (id) => pull(id, false),
    setPaused: (id, paused) => write(id, (s) => ({ ...s, paused })),
    disconnect: async (id) => {
      if (savedRef.current?.[id].mode === "live") await fetch(`/api/connectors/${id}`, { method: "DELETE" }).catch(() => {});
      setServerOn((on) => { const n = new Set(on); n.delete(id); return n; });
      write(id, (s) => ({ ...s, mode: "off", paused: false, problem: null }));
    },
  }), [liveReady, saved, busy, pull, write]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
