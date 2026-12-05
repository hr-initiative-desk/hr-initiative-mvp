"use client";

// The desk agent: a goal in, a plan out. It reads the shareable board with read-only tools on the server (/api/agent), then proposes
// steps and check-in drafts. Every step waits for a person's yes here; drafts are copied and sent by a person. Sealed work never
// leaves this browser: only desk.shareableItems are sent, under short refs, and the server's net drops anything it flags.
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ClipboardCopy, RotateCcw, Loader2, Mail, Mic, Send, Sparkles, Square, Volume2, Workflow, X } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import { useListen, useVoice } from "@/components/desk/useVoice";
import { people } from "@/lib/ask/answer";
import type { AgentCard, Action, Finish } from "@/lib/agent/tools";
import { speakable } from "@/lib/voice/script";
import type { Item, ItemStatus } from "@/lib/data/types";
import { Button, Chip, Panel, Quote, fieldClass } from "@/ui/kit";
import { scanSensitivity } from "@/lib/sensitivity";
import { mailtoHref, touchesSensitive } from "@/lib/followups/rules";
import { followups as fu } from "@/ui/copy/followups";
import { copy } from "@/ui/copy";

type Step = { tool: string; args: Record<string, unknown>; count: number };
/** ids and titles are frozen when the run starts, so a later board change can never point an approval at a different card. */
type Run = { goal: string; by: "claude" | "openai" | "local"; steps: Step[]; finish: Finish; dropped: number; cards: Map<string, { id: string; title: string }> };
const LIVE = "border-ok! bg-ok-soft! text-ok! hover:brightness-95";
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const laneName = (s: ItemStatus) => (s === "in_progress" ? copy.lanes.inProgress : s === "done" ? copy.lanes.done : copy.lanes.open);

export default function AgentPanel({ now }: { now: Date }) {
  const desk = useDesk();
  const a = copy.agent;
  const [goal, setGoal] = useState("");
  const [busy, setBusy] = useState(false);
  const [run, setRun] = useState<Run | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [state, setState] = useState<Record<number, "done" | "skipped" | "busy" | "changed" | "failed">>({});
  const inFlight = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => () => abortRef.current?.abort(), []);
  const [copied, setCopied] = useState<number | null>(null);
  const voice = useVoice();

  // Shareable cards only, each under a short ref so no database id goes to the model.
  const { board, byRef } = useMemo(() => {
    // A card whose notes trip the net stays off the agent board too, so no plan or draft is ever about it.
    const items = desk.shareableItems.filter((i) => i.sealed === false && !touchesSensitive(i));
    const refOf = new Map(items.map((i, k) => [i.id, `c${k + 1}`]));
    const byRef = new Map<string, Item>(items.map((i) => [refOf.get(i.id)!, i]));
    const board: AgentCard[] = items.map((i) => ({
      ref: refOf.get(i.id)!, title: i.title.slice(0, 300), status: i.status, owner: i.ownerName?.slice(0, 80) ?? null, due: i.dueDate ?? null,
      project: i.project?.slice(0, 120) ?? null, fn: i.hrFunction.slice(0, 8), waitsOn: i.waitsOn ? refOf.get(i.waitsOn) ?? null : null, people: Math.min(people(i), 50),
    }));
    return { board, byRef };
  }, [desk.shareableItems]);

  const go = async (g: string, aloud = false) => {
    const t = g.trim();
    if (!t || inFlight.current) return;
    inFlight.current = true;
    const ctl = new AbortController(); abortRef.current = ctl;
    const cards = new Map([...byRef.entries()].map(([r, i]) => [r, { id: i.id, title: i.title }]));
    setBusy(true); setErr(null); setRun(null); setState({}); setGoal(t);
    const t0 = Date.now();
    try {
      const res = await fetch("/api/agent", { method: "POST", signal: ctl.signal, headers: { "content-type": "application/json" }, body: JSON.stringify({ goal: t, today: iso(now), board, local: desk.outage || undefined }) });
      const j = await res.json().catch(() => null);
      const by = j?.by === "claude" || j?.by === "openai" || j?.by === "local" ? j.by : null;
      desk.logAi({ kind: "agent", ok: res.ok && j?.ok === true, ms: Date.now() - t0, by, fellBack: by === "local" && !desk.outage && desk.reader !== "local", steps: Array.isArray(j?.steps) ? j.steps.length : undefined });
      if (res.status === 422) { setErr(a.sensitive); return; }
      if (!res.ok || !j?.ok) { setErr(a.failed); return; }
      const r: Run = { goal: t, by: j.by, steps: j.steps, finish: j.finish, dropped: j.dropped, cards };
      setRun(r);
      if (aloud) { const s = speakable(r.finish.summary); if (s.ok) void voice.speak(s.text); }
    } catch (e) { if ((e as Error)?.name !== "AbortError") { desk.logAi({ kind: "agent", ok: false, ms: Date.now() - t0, by: null, fellBack: false }); setErr(a.failed); } } finally { inFlight.current = false; setBusy(false); }
  };
  const listen = useListen((t) => { void go(t, true); });

  const label = (x: Action, r: Run) => (x.kind === "move" ? a.moveTo(laneName(x.to)) : x.kind === "link" ? a.link(r.cards.get(x.waitsOn)?.title ?? "") : a.open);
  /** The card as it is now, found by the id frozen at run time. Gone, sealed or retitled means it changed: do nothing. */
  const current = (r: Run, ref: string) => {
    const c = r.cards.get(ref);
    const now = c ? desk.shareableItems.find((i) => i.id === c.id) : undefined;
    return now && now.sealed === false && now.title === c!.title ? now : null;
  };
  const approve = async (k: number, x: Action, r: Run) => {
    if (state[k] === "busy") return;
    const item = current(r, x.ref);
    const other = x.kind === "link" ? current(r, x.waitsOn) : null;
    if (!item || (x.kind === "link" && !other)) { setState((s) => ({ ...s, [k]: "changed" })); return; }
    setState((s) => ({ ...s, [k]: "busy" }));
    let ok = true;
    try {
      if (x.kind === "move") ok = (await desk.move(item, x.to)) === true;
      else if (x.kind === "link") ok = (await desk.link(item, other!.id)) === true;
      else desk.openItem(item.id);
    } catch { ok = false; }
    setState((s) => ({ ...s, [k]: ok ? "done" : "failed" }));
  };

  if (!board.length) return null;
  const speaking = voice.state !== "idle";
  return (
    <Panel title={a.title} icon={Workflow} meta={a.meta} id="agent">
      <p className="mb-3 max-w-[68ch] text-sm text-muted">{a.intro}</p>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void go(goal); }}>
        <label htmlFor="agent-in" className="sr-only">{a.label}</label>
        <input id="agent-in" value={listen.listening ? listen.heard : goal} onChange={(e) => setGoal(e.target.value)} readOnly={listen.listening || busy}
          placeholder={listen.listening ? copy.voice.listening : a.placeholder} autoComplete="off" maxLength={300} className={`${fieldClass} min-w-0 flex-1`} />
        <Button icon={listen.listening ? Square : Mic} onClick={listen.listening ? listen.stop : listen.start} className={listen.listening ? LIVE : undefined} title={copy.voice.micPrivacy}
          aria-label={listen.listening ? copy.voice.talkStop : a.talk} data-state={listen.listening ? "listening" : "off"} disabled={busy}>
          <span className="hidden sm:inline">{listen.listening ? copy.voice.talkStop : a.talk}</span>
        </Button>
        <Button type="submit" variant="primary" icon={busy ? Loader2 : Send} disabled={!goal.trim() || busy || listen.listening} className={busy ? "[&>svg]:animate-spin" : undefined}>{busy ? a.running : a.run}</Button>
      </form>
      <ul className="mt-3 flex flex-wrap gap-2">
        {a.goals.map((s) => (
          <li key={s}><button type="button" disabled={busy} onClick={() => void go(s)} className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-stone px-3 text-sm font-semibold text-ink-body transition-colors duration-150 hover:border-muted hover:bg-stone-2 active:border-laurel active:bg-laurel-soft disabled:opacity-45"><Sparkles size={14} aria-hidden className="text-laurel" />{s}</button></li>
        ))}
      </ul>
      <p role="status" className="mt-2 text-sm text-warn empty:hidden">{err ?? listen.note ?? voice.note ?? ""}</p>

      <div aria-live="polite" aria-busy={busy}>
        {busy ? (
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-line bg-stone p-3.5 text-sm text-ink-body" data-testid="agent-working">
            <Loader2 size={16} aria-hidden className="animate-spin text-laurel motion-reduce:animate-none" />{a.running}: &ldquo;{goal}&rdquo;
          </div>
        ) : null}
        {run ? (
          <div className="mt-3 flex flex-col gap-4 rounded-lg border border-line bg-stone p-4" data-testid="agent-run">
            <div className="flex flex-wrap items-center gap-2">
              <Chip tone="laurel" icon={Workflow}>{a.by[run.by]}</Chip>
              <span className="text-sm text-muted">&ldquo;{run.goal}&rdquo;</span>
              {speaking ? (
                <Button size="sm" icon={Square} onClick={voice.stop} className={`ml-auto ${LIVE}`}>{voice.state === "loading" ? copy.voice.loading : copy.voice.speaking}. {copy.voice.stop}</Button>
              ) : run.finish.summary ? (
                <Button size="sm" variant="ghost" icon={Volume2} className="ml-auto" onClick={() => { const s = speakable(run.finish.summary); if (s.ok) void voice.speak(s.text); }}>{copy.voice.read}</Button>
              ) : null}
            </div>
            <p className="text-[15px] text-ink">{run.finish.summary || a.nothing}</p>

            {run.steps.length ? (
              <div>
                <h3 className="text-sm font-bold text-ink">{a.stepsTitle}</h3>
                <ol className="mt-1.5 flex flex-col gap-1 text-sm text-ink-body">
                  {run.steps.map((s, k) => (
                    <li key={k} className="flex items-baseline gap-2 motion-safe:animate-[fadein_.3s_ease-out_both]" style={{ animationDelay: `${k * 70}ms` }}>
                      <span className="inline-grid size-5 shrink-0 place-items-center rounded-[2px] bg-raised text-xs font-bold text-muted tabular-nums">{k + 1}</span>{a.step(s.tool, s.args, s.count)}
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}

            {run.finish.actions.length ? (
              <div>
                <h3 className="text-sm font-bold text-ink">{a.actionsTitle}</h3>
                <ul className="mt-1.5 flex flex-col gap-2">
                  {run.finish.actions.map((x, k) => {
                    const c = run.cards.get(x.ref); const st = state[k];
                    return (
                      <li key={k} className="rounded-lg border border-line bg-raised p-3" data-testid="agent-action">
                        <p className="font-semibold text-ink">{c?.title}</p>
                        <p className="mt-0.5 text-sm text-ink-body"><b className="font-semibold">{label(x, run)}.</b> {x.why}</p>
                        <div className="mt-2 flex items-center gap-2">
                          {st === "done" ? <Chip tone="ok" icon={Check}>{a.done}</Chip> : st === "skipped" ? <><Chip icon={X}>{a.skipped}</Chip><Button size="sm" variant="ghost" icon={RotateCcw} aria-label={a.undoSkipFor(c?.title ?? "")} onClick={() => setState((s) => { const n = { ...s }; delete n[k]; return n; })}>{a.undoSkip}</Button></> : st === "changed" ? <Chip tone="warn">{a.changed}</Chip> : (
                            <>
                              <Button size="sm" variant="primary" icon={Check} disabled={st === "busy"} aria-label={a.approveFor(c?.title ?? "")} onClick={() => void approve(k, x, run)}>{a.approve}</Button>
                              <Button size="sm" variant="ghost" icon={X} disabled={st === "busy"} aria-label={a.skipFor(c?.title ?? "")} onClick={() => setState((s) => ({ ...s, [k]: "skipped" }))}>{a.skip}</Button>
                              {st === "failed" ? <span role="status" className="text-sm text-warn">{a.notSaved}</span> : null}
                            </>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}

            {run.finish.drafts.length ? (
              <div>
                <h3 className="text-sm font-bold text-ink">{a.draftsTitle}</h3>
                <ul className="mt-1.5 flex flex-col gap-2">
                  {run.finish.drafts.map((d, k) => {
                    // Every draft quotes the notes of the cards it is about (shareable cards only, and only quotes the net clears).
                    const quotes = d.about.map((r) => run.cards.get(r)).map((c) => (c ? desk.shareableItems.find((i) => i.id === c.id && i.sealed === false)?.sourceQuote?.trim() : undefined))
                      .filter((q): q is string => !!q && scanSensitivity(q).categories.length === 0);
                    const full = quotes.length ? `${d.text}\n\n${fu.source}: ${quotes.map((q) => `"${q}"`).join(" ")}` : d.text;
                    const subject = fu.agentSubject(d.about.length === 1 ? run.cards.get(d.about[0])?.title ?? null : null);
                    return (
                      <li key={k} className="rounded-lg border border-line bg-raised p-3" data-testid="agent-draft">
                        <p className="text-sm font-semibold text-muted">{a.to(d.to)}</p>
                        <p className="mt-1 whitespace-pre-wrap text-[15px] text-ink">{d.text}</p>
                        {quotes.length ? <div className="mt-2 flex flex-col gap-1.5"><p className="text-xs font-semibold text-muted">{fu.source}</p>{quotes.map((q, n) => <Quote key={n}>{q}</Quote>)}</div> : null}
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <Button size="sm" icon={ClipboardCopy} aria-label={a.copyFor(d.to)} onClick={async () => { try { await navigator.clipboard.writeText(full); setCopied(k); setTimeout(() => setCopied(null), 2500); } catch { /* clipboard blocked */ } }}>{a.copy}</Button>
                          <a href={mailtoHref({ subject, text: full })} aria-label={fu.mailFor(d.to)} title={fu.mailNote} className="inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-lg border border-line-strong bg-raised px-3 text-sm font-semibold text-ink transition-colors duration-150 hover:border-muted hover:bg-stone active:bg-stone-2"><Mail size={16} aria-hidden />{fu.mail}</a>
                          <span role="status">{copied === k ? <Chip tone="ok" icon={Check}>{a.copied}</Chip> : null}</span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}
            {run.dropped ? <p className="text-xs text-muted">{a.dropped(run.dropped)}</p> : null}
          </div>
        ) : null}
      </div>
    </Panel>
  );
}
