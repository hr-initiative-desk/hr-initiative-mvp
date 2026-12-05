"use client";

// The meeting sources panel: connect Granola or Tactiq, see whether each one is live, paused or needs a sign-in,
// and see what the desk pulled in. Every state is color plus words, never an icon alone.
import Link from "next/link";
import { CloudDownload, ExternalLink, Link2, Lock, Pause, Play, PlugZap, RefreshCw, Sparkles, Unplug } from "lucide-react";
import { useSync, type SourceStatus, type SourceView } from "@/components/desk/MeetingSync";
import { Button, Chip, Panel, type ChipTone } from "@/ui/kit";
import { clock, shortDate } from "@/ui/format";
import { copy } from "@/ui/copy";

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
            <Button size="sm" variant="ghost" icon={Unplug} onClick={() => { void sync.disconnect(s.id); }}>{c.disconnect}</Button>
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

export default function MeetingSources({ compact = false }: { compact?: boolean }) {
  const sync = useSync();
  return (
    <Panel title={compact ? c.intakeTitle : c.title} icon={CloudDownload} id="meeting-sources" meta={compact ? <Link href="/settings#meeting-sources-title" className="text-sm text-laurel-ink underline-offset-2 hover:underline">{c.manage}</Link> : undefined}>
      {!compact ? <p className="max-w-[66ch] text-ink-body">{c.subtitle}</p> : null}
      <div className={`grid grid-cols-1 gap-3 ${compact ? "" : "mt-3 md:grid-cols-2"}`}>
        {sync.sources.map((s) => <SourceCard key={s.id} s={s} compact={compact} />)}
      </div>
      {!compact ? (
        <>
          <p className="mt-3 max-w-[70ch] text-sm text-muted">{c.how}</p>
          <p className="mt-1.5 max-w-[70ch] text-sm text-muted">{sync.liveReady ? c.privacy : c.notReady}</p>
        </>
      ) : null}
    </Panel>
  );
}
