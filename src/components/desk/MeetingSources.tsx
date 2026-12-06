"use client";

// The meeting sources panel: connect Granola or Tactiq, see whether each one is live, paused or needs a sign-in,
// and see what the desk pulled in. Every state is color plus words, never an icon alone.
import Link from "next/link";
import { useEffect, useState } from "react";
import { BookOpenCheck, ChevronDown, ChevronRight, ChevronUp, CloudDownload, ExternalLink, Link2, ListX, Lock, Pause, Play, PlugZap, RefreshCw, SkipForward, Sparkles, Undo2, Unplug, Zap } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import { useSync, type ReadProgress, type SourceStatus, type SourceView } from "@/components/desk/MeetingSync";
import { HelpTip } from "@/components/shell/HelpTip";
import { Button, Chip, Panel, Pending, RunProgress, useRun, type ChipTone, type RunView } from "@/ui/kit";
import { runs } from "@/ui/copy/progress";
import { clock, shortDate } from "@/ui/format";
import { byFit, hrFit } from "@/lib/connectors/hrFit";
import { copy } from "@/ui/copy";
import { loading } from "@/ui/copy/loading";

const c = copy.sources;
const TONE: Record<SourceStatus, ChipTone> = { off: "neutral", live: "ok", syncing: "laurel", paused: "warn", reconnect: "danger", error: "warn", sample: "laurel" };
const MARK: Record<string, string> = { granola: "G", tactiq: "T" };

function Dot({ status }: { status: SourceStatus }) {
  const color = status === "live" ? "bg-ok" : status === "syncing" || status === "sample" ? "bg-laurel" : status === "reconnect" ? "bg-danger" : status === "off" ? "bg-line-strong" : "bg-warn";
  return (
    <span className="relative inline-flex size-2.5" aria-hidden>
      {status === "live" || status === "syncing" ? <span className={`absolute inline-flex size-full animate-ping rounded-full opacity-60 motion-reduce:hidden ${color}`} /> : null}
      <span className={`relative inline-flex size-2.5 rounded-full ${color}`} />
    </span>
  );
}

function SourceCard({ s, compact }: { s: SourceView; compact: boolean }) {
  const sync = useSync();
  const on = s.mode !== "off";
  const busy = s.status === "syncing";
  // A check for new meetings has no known length: the shared card glides and counts seconds until it answers.
  const check = useRun(1800);
  const checking = busy && !s.progress;
  const { api: checkApi, run: checkRun } = check;
  useEffect(() => {
    queueMicrotask(() => {
      if (checking) checkApi.start(runs.sync.label(s.name), [], 4000);
      else if (s.status === "error" || s.status === "reconnect") checkApi.fail(c.state[s.status]);
      else checkApi.done();
    });
  }, [checking, checkApi, s.name, s.status]);
  // Disconnecting signs this browser out of the source; reconnecting means signing in again, so it asks first.
  const [unplug, setUnplug] = useState(false);
  return (
    <article className="flex min-w-0 flex-col rounded-lg border border-line bg-raised p-3.5" aria-label={s.name} data-source={s.id} data-status={s.status}>
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-line-strong bg-stone font-display text-lg text-ink" aria-hidden>{MARK[s.id]}</span>
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold text-ink">{s.name}</h3>
          <p className="mt-0.5 flex flex-wrap items-center gap-2">
            <Chip tone={TONE[s.status]}><Dot status={s.status} />{c.state[s.status]}</Chip>
            {on ? <span className="text-xs text-muted">{s.lastSyncAt ? c.lastSync(clock(s.lastSyncAt)) : c.never}</span> : null}
          </p>
        </div>
      </div>
      {!compact ? <p className="mt-2.5 text-sm text-ink-body">{s.mode === "sample" ? c.sampleNote : c.blurbs[s.id]}</p> : null}
      {!compact && on ? <p className="mt-1.5 text-sm text-muted">{c.autoReadNote(2)}</p> : null}
      {!compact && s.found.length ? <p className="mt-1.5 text-sm font-semibold text-laurel-ink"><Link href="/intake#source-pick-title" className="underline-offset-2 hover:underline">{c.waitingPick(s.found.length)}</Link></p> : null}
      {checkRun ? <RunProgress compact className="mt-3" testId="source-check" run={checkRun} /> : null}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {!on ? (
          <>
            <Button size="sm" variant="primary" icon={PlugZap} onClick={() => sync.connect(s.id)} disabled={!sync.liveReady}>{c.connect(s.name)}</Button>
            <Button size="sm" icon={Sparkles} onClick={() => sync.sample(s.id)}>{c.sample}</Button>
          </>
        ) : (
          <>
            {s.status === "reconnect" ? <Button size="sm" variant="primary" icon={Link2} onClick={() => sync.connect(s.id)}>{c.reconnect}</Button> : null}
            <Button size="sm" variant={s.status === "reconnect" ? "quiet" : "primary"} icon={busy ? CloudDownload : RefreshCw} disabled={busy} onClick={() => { void sync.syncNow(s.id); }}>{busy ? c.state.syncing : c.syncNow}</Button>
            <Button size="sm" icon={s.paused ? Play : Pause} aria-pressed={s.paused} onClick={() => sync.setPaused(s.id, !s.paused)}>{s.paused ? c.resume : c.pause}</Button>
            <Button size="sm" icon={Zap} aria-pressed={s.autoRead} title={c.autoReadNote(2)} onClick={() => sync.setAutoRead(s.id, !s.autoRead)}>{s.autoRead ? c.autoOn : c.autoOff}</Button>
            {unplug ? (
              <span className="flex flex-wrap items-center gap-2" role="group" aria-label={c.disconnectAsk(s.name)}>
                <span className="text-sm font-semibold text-ink">{c.disconnectAsk(s.name)}</span>
                <Button size="sm" variant="primary" icon={Unplug} onClick={() => { setUnplug(false); void sync.disconnect(s.id); }}>{c.disconnectGo}</Button>
                <Button size="sm" onClick={() => setUnplug(false)}>{c.cancel}</Button>
              </span>
            ) : <Button size="sm" variant="ghost" icon={Unplug} onClick={() => (s.mode === "live" ? setUnplug(true) : void sync.disconnect(s.id))}>{c.disconnect}</Button>}
          </>
        )}
      </div>
      {on && !compact ? (
        <div className="mt-3 border-t border-line pt-2.5">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted">{c.activity}</h4>
          {s.log.length ? (
            <ul className="mt-1.5 flex flex-col gap-1.5">
              {s.log.map((r) => (
                <li key={r.externalId} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                  <span className="min-w-0 truncate font-medium text-ink">{r.title}</span>
                  {r.date ? <span className="text-xs text-muted">{shortDate(r.date)}</span> : null}
                  <span className={`text-xs ${r.result === "failed" ? "text-warn" : "text-ink-body"}`}>
                    {r.result === "proposed" ? c.proposed(r.found ?? 0, r.sealed ?? 0) : r.result === "empty" ? c.nothing : c.failed}
                  </span>
                  {r.sealed ? <Lock size={12} className="text-porphyry" aria-hidden /> : null}
                  {r.url ? <a href={r.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-laurel-ink underline-offset-2 hover:underline focus-visible:underline">{c.open}<ExternalLink size={11} aria-hidden /></a> : null}
                </li>
              ))}
            </ul>
          ) : <p className="mt-1.5 text-sm text-muted">{c.activityEmpty}</p>}
        </div>
      ) : null}
    </article>
  );
}

/** Where a read is: which meeting, which of its two steps, a bar that fills as steps finish and creeps while a slow step
 *  runs (so it is never frozen), the seconds so far, and a Cancel that stops it. Never claims more than is known. */
function ReadBar({ s, p }: { s: SourceView; p: ReadProgress }) {
  const sync = useSync();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, []);
  const secs = Math.max(0, Math.floor((now - p.stageAt) / 1000));
  // Each meeting is two steps. The current one counts as half done at most, easing toward it over about a minute.
  const creep = 0.5 * (1 - Math.exp(-secs / 20));
  const steps = p.total * 2;
  const doneSteps = p.done * 2 + (p.stage === "read" ? 1 : 0);
  const pct = Math.min(99, Math.round(((doneSteps + creep) / steps) * 100));
  // Drawn by the shared progress card (src/ui/kit/RunProgress.tsx): the share is known here, so the bar is determinate.
  const run: RunView = {
    label: `${s.name}: ${c.readOf(Math.min(p.done + 1, p.total), p.total)}${p.title ? `, ${p.title}` : ""}`,
    steps: [], step: 0, within: pct / 100, state: "running", startedAt: p.stageAt, stepStartedAt: p.stageAt, endedAt: null, expectMs: 30_000,
    note: `${p.cancelling ? c.cancelling : p.stage === "fetch" ? c.stageFetch(s.name) : c.stageRead} \u00b7 ${c.stepOf(Math.min(doneSteps + 1, steps), steps)}`,
    cancelling: p.cancelling,
  };
  return <RunProgress className="mt-3" testId="read-progress" run={run} onCancel={() => sync.cancelRead(s.id)} />;
}

/** How the title reads: HR work, or probably not (a webinar, a class, an outside call). Unsure titles get no chip. */
function FitChip({ title }: { title: string }) {
  const f = hrFit(title);
  if (f.fit === "hr") return <span className="text-laurel-ink">{c.fitHr}</span>;
  if (f.fit === "not") return <span>{c.fitNot(f.word ?? "")}</span>;
  return null;
}

/** The pick list: what the sources listed, waiting for the person to choose. Nothing here has been read yet. */
function Picker() {
  const sync = useSync();
  const rows = byFit(sync.sources.flatMap((s) => s.found.map((f) => ({ ...f, src: s }))));
  const [sel, setSel] = useState<Set<string>>(new Set());
  const key = (src: string, id: string) => `${src}:${id}`;
  const picked = rows.filter((r) => sel.has(key(r.src.id, r.externalId)));
  const hrRows = rows.filter((r) => hrFit(r.title).fit === "hr");
  const reading = sync.sources.reduce((n, s) => n + s.reading, 0);
  // The list can be folded away (a read keeps going and its bar stays in view).
  const [open, setOpen] = useState(true);
  const toggle = (k: string) => setSel((x) => { const n = new Set(x); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const each = (fn: (id: (typeof sync.sources)[number]["id"], ids: string[]) => void) => {
    for (const s of sync.sources) {
      const ids = picked.filter((r) => r.src.id === s.id).map((r) => r.externalId);
      if (ids.length) fn(s.id, ids);
    }
    setSel(new Set());
  };
  if (!sync.sources.some((s) => s.mode !== "off")) return null;
  return (
    <div className="mt-3 border-t border-line pt-3" data-testid="source-pick">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="source-pick-title" className="font-semibold text-ink">{c.pickTitle} {rows.length ? <span className="text-muted">({rows.length})</span> : null}</h3>
        <span className="flex items-center gap-2">
          {reading ? <Chip tone="laurel">{c.readingLeft(reading)}</Chip> : null}
          <Button size="sm" variant="ghost" icon={open ? ChevronUp : ChevronDown} aria-expanded={open} aria-controls="source-pick-body" onClick={() => setOpen(!open)}>{open ? c.hideList : c.showList(rows.length)}</Button>
        </span>
      </div>
      {sync.sources.map((s) => (s.progress ? <ReadBar key={s.id} s={s} p={s.progress} /> : null))}
      <div id="source-pick-body" hidden={!open}>
      {rows.length ? (
        <>
          <p className="mt-1 text-sm text-muted">{c.pickNote}</p>
          <ul className="mt-2 flex max-h-80 flex-col gap-1 overflow-y-auto pr-1">
            {rows.map((r) => {
              const k = key(r.src.id, r.externalId);
              return (
                <li key={k}>
                  <label className="flex cursor-pointer items-start gap-2.5 rounded-md px-2 py-1.5 hover:bg-stone has-[:checked]:bg-laurel-soft">
                    <input type="checkbox" className="mt-1 size-4 accent-laurel" checked={sel.has(k)} onChange={() => toggle(k)} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-ink">{r.title}</span>
                      <span className="flex flex-wrap gap-x-2 text-xs text-muted">
                        <span>{r.src.name}</span>
                        {r.date ? <span>{shortDate(r.date)}</span> : null}
                        {r.note ? <span className="text-warn">{r.note === "empty" ? c.noteEmpty : c.noteFailed}</span> : null}
                        <FitChip title={r.title} />
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <Button size="sm" variant="primary" icon={BookOpenCheck} disabled={!picked.length || reading > 0} onClick={() => each((id, ids) => { void sync.read(id, ids); })}>{c.readPicked(picked.length)}</Button>
            {hrRows.length && hrRows.length < rows.length ? <Button size="sm" onClick={() => setSel(new Set(hrRows.map((r) => key(r.src.id, r.externalId))))}>{c.pickHr(hrRows.length)}</Button> : null}
            <Button size="sm" onClick={() => setSel(picked.length === rows.length ? new Set() : new Set(rows.map((r) => key(r.src.id, r.externalId))))}>{picked.length === rows.length ? c.pickNone : c.pickAll}</Button>
            <Button size="sm" variant="ghost" icon={SkipForward} disabled={!picked.length} title={c.skipHint} aria-describedby="source-skip-hint" onClick={() => { sync.skip(sync.sources.map((s) => ({ id: s.id, ids: picked.filter((r) => r.src.id === s.id).map((r) => r.externalId) }))); setSel(new Set()); }}>{c.skipPicked(picked.length)}</Button>
          </div>
          <p id="source-skip-hint" className="mt-1.5 text-xs text-muted">{c.skipHint}</p>
        </>
      ) : <p className="mt-1 text-sm text-muted">{c.pickEmpty}</p>}
      <Skipped />
      <ClearSourced />
      </div>
    </div>
  );
}

/** Meetings set aside with Not now, newest first, each with Put back. Closed by default so the pick list stays the focus. */
function Skipped() {
  const sync = useSync();
  const rows = sync.sources.flatMap((s) => s.skipped.map((f) => ({ ...f, src: s })));
  if (!rows.length) return null;
  return (
    <details className="group mt-3 rounded-md border border-line bg-raised" data-testid="source-skipped">
      <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-md px-2.5 text-sm font-semibold text-ink hover:bg-stone focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-laurel [&::-webkit-details-marker]:hidden">
        <ChevronRight size={16} aria-hidden className="transition-transform duration-150 group-open:rotate-90 motion-reduce:transition-none" />
        {c.skippedTitle(rows.length)}
      </summary>
      <div className="border-t border-line px-2.5 pb-2.5 pt-2">
        <p className="text-xs text-muted">{c.skippedNote}</p>
        <ul className="mt-1.5 flex max-h-64 flex-col gap-1 overflow-y-auto pr-1">
          {rows.map((r) => (
            <li key={`${r.src.id}:${r.externalId}`} className="flex items-center gap-2.5 rounded-md px-1 py-1">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-ink">{r.title}</span>
                <span className="flex flex-wrap gap-x-2 text-xs text-muted"><span>{r.src.name}</span>{r.date ? <span>{shortDate(r.date)}</span> : null}</span>
              </span>
              <Button size="sm" icon={Undo2} aria-label={c.putBackFor(r.title)} onClick={() => sync.restore(r.src.id, [r.externalId])}>{c.putBack}</Button>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}

/** Rejects every open proposal a source brought in. A two-step button, since it touches many proposals at once. */
function ClearSourced() {
  const desk = useDesk();
  const [asking, setAsking] = useState(false);
  const from = new Set(desk.meetings.filter((m) => m.source).map((m) => m.id));
  const n = desk.proposals.filter((p) => from.has(p.meetingId)).length;
  if (!n) return null;
  const busy = desk.pending.has("clear-sourced");
  return asking ? (
    <div className="mt-3 rounded-md border border-warn bg-warn-soft p-2.5" role="group" aria-label={c.clearGo(n)}>
      <p className="text-sm text-ink">{c.clearAsk(n)}</p>
      <div className="mt-2 flex gap-2">
        <Button size="sm" variant="primary" icon={ListX} disabled={busy} onClick={() => { setAsking(false); void desk.clearSourced(); }}>{c.clearYes}</Button>
        <Button size="sm" onClick={() => setAsking(false)}>{c.cancel}</Button>
      </div>
    </div>
  ) : (
    <div className="mt-3 flex flex-wrap items-center gap-1.5">
      <Button size="sm" variant="ghost" icon={ListX} disabled={busy} onClick={() => setAsking(true)}>{c.clearGo(n)}</Button>
      <HelpTip tip="clearSourced" />
    </div>
  );
}

export default function MeetingSources({ compact = false }: { compact?: boolean }) {
  const sync = useSync();
  return (
    <Panel title={compact ? c.intakeTitle : c.title} icon={CloudDownload} id="meeting-sources" meta={compact ? <Link href="/settings#meeting-sources-title" className="inline-flex min-h-11 items-center text-sm text-laurel-ink underline-offset-2 hover:underline">{c.manage}</Link> : undefined}>
      {!compact ? <p className="max-w-[66ch] text-ink-body">{c.subtitle}</p> : null}
      <div className={`grid gap-3 ${compact ? "grid-cols-1" : "mt-3 grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))]"}`}>
        {sync.checked ? sync.sources.map((s) => <SourceCard key={s.id} s={s} compact={compact} />) : <Pending>{loading.sources}</Pending>}
      </div>
      {compact ? <Picker /> : null}
      {!compact ? (
        <>
          <p className="mt-3 max-w-[70ch] text-sm text-muted">{c.how}</p>
          <p className="mt-1.5 max-w-[70ch] text-sm text-muted">{sync.liveReady ? c.privacy : c.notReady}</p>
        </>
      ) : null}
    </Panel>
  );
}
