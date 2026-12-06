"use client";

// The Desk: one box for questions and jobs. A plain question is answered at once from the shareable board in this browser
// (src/lib/ask/answer.ts, no model, never a sealed item). A job or a planning ask goes to the agent (/api/agent), which plans with
// read-only tools and proposes steps for a person's yes (AgentPlan). src/lib/desk/route.ts decides which; "Plan this" escalates by hand.
// Stop (the send button turns into it) and Esc cancel anything in flight: the agent request, the voice, and listening. Only the answer
// is spoken (lead, three lines, or the plan's first two sentences); framing notes stay on screen.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, Bot, FileText, Loader2, Mic, Send, Sparkles, Square, Volume2, VolumeX, Workflow, Zap } from "lucide-react";
import { useListen, useVoice } from "@/components/desk/useVoice";
import { answerSpeech, summarySpeech } from "@/lib/voice/script";
import { useDesk } from "@/components/desk/DeskProvider";
import AgentPlan, { type Run } from "@/components/desk/AgentPlan";
import { Button, Chip, CountUp, Panel, fieldClass } from "@/ui/kit";
import { answer, people, type Answer } from "@/lib/ask/answer";
import { docOf, routeOf, type DeskDoc } from "@/lib/desk/route";
import { openDocument } from "@/components/desk/Documents";
import type { AgentCard } from "@/lib/agent/tools";
import type { Item } from "@/lib/data/types";
import { touchesSensitive } from "@/lib/followups/rules";
import { proposalProject, NO_PROJECT } from "@/lib/projects/summary";
import { copy } from "@/ui/copy";
import { usageOf } from "@/lib/ai/usage";

const LIVE = "border-ok! bg-ok-soft! text-ok! hover:brightness-95";
const SPEAK_KEY = "hrid-speak-answers";
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

type Turn =
  | { q: string; kind: "answer"; a: Answer }
  | { q: string; kind: "busy"; started: number }
  | { q: string; kind: "agent"; run: Run }
  | { q: string; kind: "stopped"; back?: boolean }
  | { q: string; kind: "doc"; type: DeskDoc; choices: { id: string; title: string }[]; opened: string | null }
  | { q: string; kind: "error"; msg: string };

/** Latest value of a function without re-creating callbacks that hold it. */
function useRefLatest<T>(v: T) {
  const r = useRef(v);
  useEffect(() => { r.current = v; });
  return r;
}

/** Three bars that move while the desk is talking. Static under reduced motion; the text beside it says the same. */
function TalkBars() {
  return (
    <span aria-hidden className="inline-flex h-3.5 items-end gap-[2px]">
      {[0, 1, 2].map((k) => <span key={k} className="desk-talk w-[3px] rounded-[1px] bg-current" style={{ height: "100%", animationDelay: `${k * 140}ms` }} />)}
    </span>
  );
}

/** Seconds since the agent started, so a long plan visibly moves. */
function Elapsed({ since }: { since: number }) {
  const [s, setS] = useState(0);
  useEffect(() => { const id = setInterval(() => setS(Math.floor((Date.now() - since) / 1000)), 500); return () => clearInterval(id); }, [since]);
  return <span className="tabular-nums text-muted">{copy.deskBox.elapsed(s)}</span>;
}

export default function DeskPanel({ now }: { now: Date }) {
  const desk = useDesk();
  const d = copy.deskBox;
  const [q, setQ] = useState("");
  const [turn, setTurn] = useState<Turn | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => () => abortRef.current?.abort(), []);
  // This panel only renders after mount (it waits for the clock), so reading storage here never mismatches the server render.
  const [speakOn, setSpeakOn] = useState(() => { try { return typeof window !== "undefined" && localStorage.getItem(SPEAK_KEY) === "1"; } catch { return false; } });
  const voice = useVoice();
  const toggleSpeak = () => {
    const next = !speakOn; setSpeakOn(next);
    try { localStorage.setItem(SPEAK_KEY, next ? "1" : "0"); } catch { /* private mode */ }
    if (!next) voice.stop();
  };

  // The agent's board: shareable cards only, each under a short ref so no database id goes to the model.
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

  const answerFor = (t: string) => {
    // Same focus as the page: a picked project narrows both the board and the waiting list.
    const items = desk.project === null ? desk.shareableItems : desk.shareableItems.filter((i) => (i.project ?? NO_PROJECT) === desk.project);
    const props = desk.project === null ? desk.proposals : desk.proposals.filter((p) => proposalProject(p, desk.meetings) === desk.project);
    const waiting = props.map((p) => {
      const k = proposalProject(p, desk.meetings);
      return { title: p.data.title, project: k === NO_PROJECT ? null : k, sealed: p.data.sensitivity.level !== "standard" };
    });
    return answer(t, { items, waiting, now, all: desk.shareableItems });
  };

  const sayAnswer = (a: Answer) => { const s = answerSpeech(a); if (s.ok) void voice.speak(s.text); };
  const sayPlan = (r: Run) => { const s = summarySpeech(r.finish.summary); if (s.ok) void voice.speak(s.text); };

  const plan = async (t: string, aloud: boolean) => {
    const ctl = new AbortController(); abortRef.current = ctl;
    const cards = new Map([...byRef.entries()].map(([r, i]) => [r, { id: i.id, title: i.title }]));
    const t0 = Date.now();
    setTurn({ q: t, kind: "busy", started: t0 });
    try {
      const res = await fetch("/api/agent", { method: "POST", signal: ctl.signal, headers: { "content-type": "application/json" }, body: JSON.stringify({ goal: t, today: iso(now), board, local: desk.outage || undefined }) });
      const j = await res.json().catch(() => null);
      if (ctl.signal.aborted) return;
      const by = j?.by === "claude" || j?.by === "openai" || j?.by === "local" ? j.by : null;
      desk.logAi({ kind: "agent", ok: res.ok && j?.ok === true, ms: Date.now() - t0, by, fellBack: by === "local" && !desk.outage && desk.reader !== "local", steps: Array.isArray(j?.steps) ? j.steps.length : undefined, usage: usageOf(j) });
      if (res.status === 422) { setTurn({ q: t, kind: "error", msg: copy.agent.sensitive }); return; }
      if (!res.ok || !j?.ok) { setTurn({ q: t, kind: "error", msg: copy.agent.failed }); return; }
      const r: Run = { goal: t, by: j.by, steps: j.steps, finish: j.finish, dropped: j.dropped, cards };
      setTurn({ q: t, kind: "agent", run: r });
      if (aloud) sayPlan(r);
    } catch (e) {
      if ((e as Error)?.name === "AbortError" || ctl.signal.aborted) return;
      desk.logAi({ kind: "agent", ok: false, ms: Date.now() - t0, by: null, fellBack: false });
      setTurn({ q: t, kind: "error", msg: copy.agent.failed });
    } finally { if (abortRef.current === ctl) abortRef.current = null; }
  };

  const startDoc = (t: string, type: DeskDoc, rest: string) => {
    if (type === "status_report") { openDocument({ type }); setTurn({ q: t, kind: "doc", type, choices: [], opened: "" }); return; }
    const open = desk.shareableItems.filter((i) => i.sealed === false && i.status !== "done" && !touchesSensitive(i));
    const hits = rest ? answer(rest, { items: open, waiting: [], now }).lines.filter((l) => open.some((i) => i.id === l.id)) : [];
    const choices = (hits.length ? hits.map((l) => ({ id: l.id, title: l.text })) : open.map((i) => ({ id: i.id, title: i.title }))).slice(0, 8);
    if (hits.length === 1) { openDocument({ type, itemId: hits[0].id }); setTurn({ q: t, kind: "doc", type, choices, opened: hits[0].id }); return; }
    setTurn({ q: t, kind: "doc", type, choices, opened: null });
  };
  const pickDoc = (cur: Extract<Turn, { kind: "doc" }>, id: string) => { openDocument({ type: cur.type, itemId: id }); setTurn({ ...cur, opened: id }); };

  const submit = (text: string, aloud = speakOn, force?: "agent") => {
    const t = text.trim();
    if (!t) return;
    abortRef.current?.abort(); abortRef.current = null;
    voice.stop();
    setQ("");
    // "Draft an offer letter for ..." opens the document studio on the right card (it drafts, the person fills blanks and approves).
    const doc = docOf(t);
    if (doc) { startDoc(t, doc.type, doc.rest); return; }
    const a = answerFor(t);
    const route = force ?? routeOf(t, { intent: a.intent, hits: a.lines.length });
    if (route === "agent" && board.length) { void plan(t, aloud); return; }
    setTurn({ q: t, kind: "answer", a });
    if (aloud) sayAnswer(a);
  };

  const submitRef = useRefLatest(submit);
  const onHeard = useCallback((t: string) => { submitRef.current(t, true); }, [submitRef]);
  const listen = useListen(onHeard);
  const speaking = voice.state !== "idle";
  const busy = turn?.kind === "busy";
  const turnRef = useRefLatest(turn);
  const qRef = useRefLatest(q);
  const active = busy || speaking || listen.listening;
  // The send button is Stop only while there is nothing new to send: typed words always go (and replace whatever was running).
  const showStop = (busy || listen.listening) && !q.trim();

  /** One stop for everything in flight. Words not yet answered go back in the box, so a half-finished question can be finished. */
  const stopAll = useCallback(() => {
    if (abortRef.current) { abortRef.current.abort(); abortRef.current = null; }
    voice.stop();
    const heard = listen.listening ? listen.cancel() : "";
    const cur = turnRef.current;
    // Words typed while the agent worked are kept; only an empty box gets the question back.
    const back = heard || (cur?.kind === "busy" && !qRef.current.trim() ? cur.q : "");
    if (!back && cur?.kind === "busy") setTurn({ q: cur.q, kind: "stopped" });
    if (back) { setQ(back); setTurn({ q: back, kind: "stopped", back: true }); }
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [voice, listen, turnRef, qRef]);

  // Esc stops the desk from anywhere on the page, unless a dialog is open (Esc closes that first).
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || document.querySelector("dialog[open]")) return;
      e.preventDefault(); stopAll();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [active, stopAll]);

  // What the desk would tell you if you walked up to it: a few live counts, each one a question you can tap.
  const facts = turn ? [] : ([
    { q: d.asks[1], n: answerFor(d.asks[1]).lines.length, label: d.facts.stuck },
    { q: d.asks[2], n: answerFor(d.asks[2]).lines.length, label: d.facts.due },
    { q: d.asks[0], n: answerFor(d.asks[0]).lines.length, label: d.facts.waiting },
  ].filter((f) => f.n > 0));
  const chip = "inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-stone px-3 text-sm font-semibold text-ink-body transition-colors duration-150 hover:border-muted hover:bg-stone-2 active:border-laurel active:bg-laurel-soft disabled:pointer-events-none disabled:opacity-45";
  const openable = (id: string) => desk.shareableItems.some((i) => i.id === id && i.sealed === false);
  const count = turn?.kind === "answer" && turn.a.intent !== "owners" && turn.a.lines.length ? turn.a.lines.length : null;

  return (
    <Panel title={d.title} icon={Bot} meta={d.meta} id="ask">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (q.trim() && !listen.listening) submit(q); else if (active) stopAll(); }}>
        <label htmlFor="ask-in" className="sr-only">{d.label}</label>
        <input id="ask-in" ref={inputRef} value={listen.listening ? listen.heard : q} onChange={(e) => setQ(e.target.value)} placeholder={listen.listening ? copy.voice.listening : d.placeholder}
          readOnly={listen.listening} autoComplete="off" maxLength={300} className={`${fieldClass} min-w-0 flex-1`} />
        <Button data-guide="mic" icon={listen.listening ? Square : Mic} onClick={listen.listening ? listen.stop : listen.start} data-state={listen.listening ? "listening" : "off"} title={copy.voice.micPrivacy}
          className={listen.listening ? LIVE : undefined} aria-label={listen.listening ? copy.voice.talkStop : copy.voice.talk} disabled={busy}>
          <span className="hidden sm:inline">{listen.listening ? copy.voice.talkStop : copy.voice.talk}</span>
        </Button>
        {showStop ? (
          <Button type="submit" variant="primary" icon={Square} title={d.stopHint} aria-keyshortcuts="Escape" data-testid="desk-stop">{d.stop}</Button>
        ) : (
          <Button type="submit" variant="primary" icon={Send} disabled={!q.trim()}>{d.send}</Button>
        )}
      </form>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="ghost" icon={speakOn ? Volume2 : VolumeX} aria-pressed={speakOn} onClick={toggleSpeak} title={copy.voice.speakAnswersHint} data-state={speakOn ? "on" : "off"}>
          <span>{copy.voice.speakAnswers}<span aria-hidden>: {speakOn ? copy.voice.on : copy.voice.off}</span></span>
        </Button>
        {speaking ? (
          <Button size="sm" onClick={stopAll} className={LIVE} data-state={voice.state} title={d.stopHint}>
            {voice.state === "loading" ? <Loader2 size={14} aria-hidden className="animate-spin motion-reduce:animate-none" /> : <TalkBars />}
            {voice.state === "loading" ? copy.voice.loading : `${copy.voice.speaking}, ${voice.source ? copy.voice.source[voice.source] : ""}`}. {copy.voice.stop}
          </Button>
        ) : null}
        <p role="status" className="text-sm text-warn empty:hidden">{listen.note ?? voice.note ?? ""}</p>
      </div>

      {!turn && facts.length ? (
        <div className="mt-3">
              <div className="flex flex-wrap items-center gap-2" data-testid="desk-now">
                <span className="text-sm font-semibold text-ink">{d.rightNow}</span>
                {facts.map((f, k) => (
                  <button key={f.q} type="button" onClick={() => submit(f.q)} className={`${chip} bg-raised motion-safe:animate-[fadein_.3s_ease-out_both]`} style={{ animationDelay: `${k * 90}ms` }}>
                    <b className="text-ink tabular-nums"><CountUp value={f.n} from={0} /></b>{f.label}
                  </button>
                ))}
              </div>
        </div>
      ) : null}
      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <span className="text-xs font-semibold text-muted sm:mr-1">{d.askTitle}</span>
        <ul className="flex flex-wrap gap-2">
          {d.asks.map((s) => <li key={s}><button type="button" disabled={busy} onClick={() => submit(s)} className={chip}><Zap size={14} aria-hidden className="text-muted" />{s}</button></li>)}
        </ul>
      </div>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <span className="text-xs font-semibold text-muted sm:mr-1">{d.jobTitle}</span>
        <ul className="flex flex-wrap gap-2">
          {d.jobs.map((s) => <li key={s}><button type="button" disabled={busy || !board.length} onClick={() => submit(s, speakOn, "agent")} className={chip}><Sparkles size={14} aria-hidden className="text-laurel" />{s}</button></li>)}
        </ul>
      </div>

      <div aria-live="polite" aria-busy={busy} className="mt-3">
        {!turn ? (
          <div>
            <p className="mt-2 text-xs text-muted">{d.empty} {d.escape}</p>
          </div>
        ) : (
          <div key={`${turn.kind}:${turn.q}`} className="rounded-lg border border-line bg-stone p-4 motion-safe:animate-[fadein_.25s_ease-out_both]" data-testid="desk-turn" data-guide="answer" data-q={turn.q} data-kind={turn.kind}>
            <div className="flex flex-wrap items-center gap-2">
              {turn.kind === "answer" ? <Chip tone="laurel" icon={Zap}>{d.instant}</Chip> : turn.kind === "doc" ? <Chip tone="laurel" icon={FileText}>{d.docChip}</Chip> : turn.kind === "agent" ? <Chip tone={turn.run.by === "local" ? "neutral" : "laurel"} icon={turn.run.by === "local" ? Workflow : Sparkles}>{copy.agent.by[turn.run.by]}</Chip> : null}
              <span className="min-w-0 text-sm text-muted">&ldquo;{turn.q}&rdquo;</span>
              {!speaking && turn.kind !== "doc" && (turn.kind === "answer" || (turn.kind === "agent" && turn.run.finish.summary)) ? (
                <Button size="sm" variant="ghost" icon={Volume2} className="ml-auto" onClick={() => (turn.kind === "answer" ? sayAnswer(turn.a) : turn.kind === "agent" ? sayPlan(turn.run) : undefined)}>{copy.voice.read}</Button>
              ) : null}
            </div>

            {turn.kind === "busy" ? (
              <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-ink-body" data-testid="agent-working">
                <Loader2 size={16} aria-hidden className="animate-spin text-laurel motion-reduce:animate-none" />
                <span className="font-semibold text-ink">{d.thinking}</span>
                <span>{d.reading(board.length)}</span>
                <Elapsed since={turn.started} />
                <Button size="sm" variant="ghost" icon={Square} className="ml-auto" onClick={stopAll} title={d.stopHint}>{d.stop}</Button>
              </div>
            ) : null}

            {turn.kind === "stopped" ? <p role="status" className="mt-2 text-sm text-ink-body">{turn.back ? d.stopped : d.stoppedPlain}</p> : null}
            {turn.kind === "error" ? <p role="status" className="mt-2 text-sm text-warn">{turn.msg}</p> : null}

            {turn.kind === "answer" ? (
              <div className="mt-3">
                <div className="flex items-start gap-3">
                  {count !== null ? <b className="desk-pop grid min-w-11 place-items-center rounded-lg border border-line bg-raised px-2 py-1 text-[1.625rem] leading-none text-ink tabular-nums"><CountUp value={count} from={0} /></b> : null}
                  <div className="min-w-0">
                    <p className="text-[0.9375rem] font-semibold text-ink">{turn.a.lead}</p>
                    {turn.a.note ? <p className="mt-0.5 text-sm text-muted">{turn.a.note}</p> : null}
                  </div>
                </div>
                {turn.a.lines.length ? (
                  <ul className="mt-2.5 flex flex-col gap-1">
                    {turn.a.lines.slice(0, 10).map((l, k) => (
                      <li key={l.id} className="motion-safe:animate-[fadein_.3s_ease-out_both]" style={{ animationDelay: `${80 + k * 55}ms` }}>
                        {openable(l.id) ? (
                          <button type="button" onClick={() => desk.openItem(l.id)} aria-label={d.openCard(l.text)}
                            className="group inline-flex max-w-full cursor-pointer items-baseline gap-1 rounded-md px-1.5 py-0.5 text-left text-[0.9375rem] text-ink transition-colors duration-150 hover:bg-raised active:bg-stone-2">
                            <span className="min-w-0">{l.text}{l.note ? <span className="text-muted">, {l.note}</span> : null}</span>
                            <ArrowUpRight size={14} aria-hidden className="shrink-0 self-center text-muted opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
                          </button>
                        ) : <span className="px-1.5 text-[0.9375rem] text-ink">{l.text}{l.note ? <span className="text-muted">, {l.note}</span> : null}</span>}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {board.length ? (
                  <div className="mt-3"><Button size="sm" icon={Sparkles} onClick={() => submit(turn.q, speakOn, "agent")}>{d.planIt}</Button></div>
                ) : null}
              </div>
            ) : null}

            {turn.kind === "doc" ? (
              <div className="mt-3" data-testid="desk-doc">
                <p className="text-[0.9375rem] font-semibold text-ink">
                  {turn.opened !== null ? d.docOpened(d.docNames[turn.type], turn.choices.find((c) => c.id === turn.opened)?.title ?? null) : turn.choices.length ? d.docPick(d.docNames[turn.type]) : d.docNoCards}
                </p>
                {turn.opened !== null ? <p className="mt-0.5 text-sm text-muted">{d.docNote}</p> : null}
                {turn.opened === null && turn.choices.length ? (
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {turn.choices.map((c, k) => (
                      <li key={c.id} className="motion-safe:animate-[fadein_.3s_ease-out_both]" style={{ animationDelay: `${k * 50}ms` }}>
                        <button type="button" className={`${chip} bg-raised`} onClick={() => pickDoc(turn, c.id)}><FileText size={14} aria-hidden className="text-laurel" />{c.title}</button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}

            {turn.kind === "agent" ? <div className="mt-3"><AgentPlan key={turn.q + turn.run.finish.summary} run={turn.run} /></div> : null}
          </div>
        )}
      </div>
    </Panel>
  );
}
