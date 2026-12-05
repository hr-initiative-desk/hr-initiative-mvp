"use client";

// Ask the desk: plain questions answered from the shareable board (R6, never a sealed item) and your own waiting proposals.
// No model call; src/lib/ask/answer.ts drops anything sealed before it reads. Voice: ask by speaking (browser recognition) and hear the
// answer (ElevenLabs when the server has a key, else the browser voice). Only the on-screen answer is spoken, and the net checks it again.
import { useCallback, useEffect, useRef, useState } from "react";
import { Bot, Mic, Send, Square, Volume2, VolumeX } from "lucide-react";
import { useListen, useVoice } from "@/components/desk/useVoice";
import { answerSpeech } from "@/lib/voice/script";
import { useDesk } from "@/components/desk/DeskProvider";
import { Button, Panel, fieldClass } from "@/ui/kit";
import { answer, type Answer } from "@/lib/ask/answer";
import { proposalProject, NO_PROJECT } from "@/lib/projects/summary";
import { copy } from "@/ui/copy";

const LIVE = "border-ok! bg-ok-soft! text-ok! hover:brightness-95";
const SPEAK_KEY = "hrid-speak-answers";

/** Latest value of a function without re-creating callbacks that hold it. */
function useRefLatest<T>(v: T) {
  const r = useRef(v);
  useEffect(() => { r.current = v; });
  return r;
}

export default function AskPanel({ now }: { now: Date }) {
  const desk = useDesk();
  const [q, setQ] = useState("");
  const [out, setOut] = useState<{ q: string; a: Answer } | null>(null);
  // This panel only renders after mount (it waits for the clock), so reading storage here never mismatches the server render.
  const [speakOn, setSpeakOn] = useState(() => { try { return typeof window !== "undefined" && localStorage.getItem(SPEAK_KEY) === "1"; } catch { return false; } });
  const voice = useVoice();
  const toggleSpeak = () => {
    const next = !speakOn; setSpeakOn(next);
    try { localStorage.setItem(SPEAK_KEY, next ? "1" : "0"); } catch { /* private mode */ }
    if (!next) voice.stop();
  };
  const say = (a: Answer) => { const s = answerSpeech(a); if (s.ok) void voice.speak(s.text); };
  const ask = (text: string, aloud = speakOn) => {
    const t = text.trim();
    if (!t) return;
    // Same focus as the page: a picked project narrows both the board and the waiting list.
    const items = desk.project === null ? desk.shareableItems : desk.shareableItems.filter((i) => (i.project ?? NO_PROJECT) === desk.project);
    const props = desk.project === null ? desk.proposals : desk.proposals.filter((p) => proposalProject(p, desk.meetings) === desk.project);
    const waiting = props.map((p) => {
      const k = proposalProject(p, desk.meetings);
      return { title: p.data.title, project: k === NO_PROJECT ? null : k, sealed: p.data.sensitivity.level !== "standard" };
    });
    const a = answer(t, { items, waiting, now, all: desk.shareableItems });
    setOut({ q: t, a });
    setQ("");
    if (aloud) say(a);
  };
  // A question asked out loud is always answered out loud.
  const askRef = useRefLatest(ask);
  const onHeard = useCallback((t: string) => { askRef.current(t, true); }, [askRef]);
  const listen = useListen(onHeard);
  const speaking = voice.state !== "idle";
  return (
    <Panel title={copy.ask.title} icon={Bot} meta={copy.ask.meta} id="ask">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
        <label htmlFor="ask-in" className="sr-only">{copy.ask.label}</label>
        <input id="ask-in" value={listen.listening ? listen.heard : q} onChange={(e) => setQ(e.target.value)} placeholder={listen.listening ? copy.voice.listening : copy.ask.placeholder} readOnly={listen.listening} autoComplete="off" maxLength={200} className={`${fieldClass} min-w-0 flex-1`} />
        <Button data-guide="mic" icon={listen.listening ? Square : Mic} onClick={listen.listening ? listen.stop : listen.start} data-state={listen.listening ? "listening" : "off"} title={copy.voice.micPrivacy}
          className={listen.listening ? LIVE : undefined} aria-label={listen.listening ? copy.voice.talkStop : copy.voice.talk}>
          <span className="hidden sm:inline">{listen.listening ? copy.voice.talkStop : copy.voice.talk}</span>
        </Button>
        <Button type="submit" variant="primary" icon={Send} disabled={!q.trim() || listen.listening}>{copy.ask.button}</Button>
      </form>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="ghost" icon={speakOn ? Volume2 : VolumeX} aria-pressed={speakOn} onClick={toggleSpeak} title={copy.voice.speakAnswersHint} data-state={speakOn ? "on" : "off"}>
          {copy.voice.speakAnswers}<span aria-hidden>: {speakOn ? copy.voice.on : copy.voice.off}</span>
        </Button>
        {speaking ? (
          <Button size="sm" icon={Square} onClick={voice.stop} className={LIVE} data-state={voice.state}>
            {voice.state === "loading" ? copy.voice.loading : `${copy.voice.speaking}, ${voice.source ? copy.voice.source[voice.source] : ""}`}. {copy.voice.stop}
          </Button>
        ) : null}
        <p role="status" className="text-sm text-warn empty:hidden">{listen.note ?? voice.note ?? ""}</p>
      </div>
      <ul className="mt-3 flex flex-wrap gap-2">
        {copy.ask.suggestions.map((s) => (
          <li key={s}><button type="button" onClick={() => ask(s)} className="min-h-9 rounded-lg border border-line bg-stone px-3 text-sm font-semibold text-ink-body cursor-pointer transition-colors duration-150 hover:border-muted hover:bg-stone-2 active:border-laurel active:bg-laurel-soft">{s}</button></li>
        ))}
      </ul>
      <div aria-live="polite" className="mt-3">
        {out ? (
          <div data-guide="answer" data-q={out.q} className="rounded-lg border border-line bg-stone p-3.5">
            <p className="text-sm text-muted">&ldquo;{out.q}&rdquo;</p>
            <div className="mt-2 flex items-center gap-1.5">
              <p className="flex items-center gap-1.5 text-sm font-semibold text-ink"><Bot size={16} aria-hidden className="text-laurel" />{copy.ask.who}</p>
              {!speaking ? <Button size="sm" variant="ghost" icon={Volume2} className="ml-auto" onClick={() => say(out.a)}>{copy.voice.read}</Button> : null}
            </div>
            <p className="mt-1 text-[15px] text-ink-body">{out.a.lead}</p>
            {out.a.lines.length ? (
              <ul className="mt-1.5 flex flex-col gap-1">
                {out.a.lines.slice(0, 10).map((l) => (
                  <li key={l.id} className="text-[15px] text-ink">{l.text}{l.note ? <span className="text-muted">, {l.note}</span> : null}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : <p className="text-xs text-muted">{copy.ask.note}</p>}
      </div>
    </Panel>
  );
}
