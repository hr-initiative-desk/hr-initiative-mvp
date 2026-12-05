"use client";

// The room. With LiveKit set up, LiveKit carries the audio, and each person's browser turns only their own microphone into text and
// sends it with their LiveKit identity, which the server set from their Clerk sign-in, so every line is attributed to a verified person.
// Without LiveKit (not set up, join failed, or no microphone), the room still works as a notes-only room: type notes, or dictate where
// the browser can, then send them to the desk. Masking is a display rule (others' sensitive phrases are hidden); the raw text still
// reaches each browser, so real enforcement for sealed content must move to a server relay before this handles anything confidential.
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Room as LkRoom, RoomEvent, type Participant, type RemoteParticipant } from "livekit-client";
import { copy } from "@/ui/copy";
import { AudioLines, FileAudio, FileText, LogOut, Mic, MicOff, Plus, Send, Sparkles, Undo2, Users } from "lucide-react";
import { Button, Empty, fieldClass } from "@/ui/kit";
import type { PolishRow } from "@/lib/room/polish";
import { dictationState, shouldListen } from "@/lib/room/controls";
import { DESK_HANDOFF_KEY, MAX_LINE, clean, shown, toDeskNotes, typedLine, type Line } from "@/lib/room/transcript";

type Person = { id: string; name: string; speaking: boolean; mine: boolean };
type SpeechRec = { continuous: boolean; interimResults: boolean; lang: string; start(): void; stop(): void; abort?(): void; onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null; onend: (() => void) | null; onerror: ((e: { error?: string }) => void) | null };
type Phase = "consent" | "joining" | "in" | "solo" | "error";

// State colours, always with words beside them: green means capturing, amber means paused, porphyry means muted or stopped.
const STATE = {
  live: "border-ok! bg-ok-soft! text-ok! hover:brightness-95",
  paused: "border-warn! bg-warn-soft! text-warn! hover:brightness-95",
  stopped: "border-porphyry-line! bg-porphyry-soft! text-porphyry! hover:brightness-95",
};

const enc = new TextEncoder();
const dec = new TextDecoder();
const newId = () => (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `l${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`);

function speechCtor(): (new () => SpeechRec) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export default function Room({ liveReady }: { liveReady: boolean }) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("consent");
  const [error, setError] = useState("");
  const [people, setPeople] = useState<Person[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [muted, setMuted] = useState(false);
  const [want, setWant] = useState(false);
  const wantRef = useRef(false);
  const mutedRef = useRef(false);
  const [draft, setDraft] = useState("");
  const [tidy, setTidy] = useState<{ ids: string[]; rows: PolishRow[] } | null>(null);
  const [tidying, setTidying] = useState(false);
  const tidyBusy = useRef(false);
  const roomRef = useRef<LkRoom | null>(null);
  const recRef = useRef<SpeechRec | null>(null);
  const muteBusy = useRef(false);
  const meRef = useRef<{ id: string; name: string }>({ id: "me", name: copy.room.soloName });

  const refreshPeople = (room: LkRoom) => {
    const all: Participant[] = [room.localParticipant, ...Array.from(room.remoteParticipants.values())];
    setPeople(all.map((p) => ({ id: p.identity, name: p.name || p.identity, speaking: p.isSpeaking, mine: p === room.localParticipant })));
  };

  const addLine = (l: Line) => setLines((xs) => [...xs.slice(-199), l]);

  /** Adds one of my lines and, in a live room, sends it to everyone else. */
  function say(text: string, typed: boolean) {
    const base = typedLine(text, meRef.current);
    if (!base) return;
    addLine({ ...base, typed });
    const room = roomRef.current;
    if (room) void room.localParticipant.publishData(enc.encode(JSON.stringify({ text: base.text })), { reliable: true, topic: "notes" }).catch(() => { /* line stays local */ });
  }

  /** Starts one recognizer. Results and restarts from any older recognizer are ignored, so toggling fast never leaves two running. */
  function startRec() {
    const Ctor = speechCtor();
    if (!Ctor) { setError(copy.room.noSpeech); wantRef.current = false; setWant(false); return; }
    if (recRef.current) return;
    const rec = new Ctor();
    const current = () => recRef.current === rec && shouldListen({ want: wantRef.current, muted: mutedRef.current });
    rec.continuous = true; rec.interimResults = false; rec.lang = "en-US";
    rec.onresult = (e) => {
      if (!current()) return; // a late result after Mute or Stop is dropped, never added
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) say(r[0].transcript, false);
      }
    };
    // The browser stops listening after silence; keep going while this is still the live recognizer.
    rec.onend = () => {
      if (current()) { try { rec.start(); } catch { recRef.current = null; wantRef.current = false; setWant(false); setError(copy.room.noSpeech); } }
      else if (recRef.current === rec) recRef.current = null;
    };
    // Silence and aborts are normal (onend restarts). Anything else means dictation cannot work here, so say why instead of looking broken.
    rec.onerror = (e) => {
      const why = e?.error;
      if (!why || why === "no-speech" || why === "aborted" || recRef.current !== rec) return;
      wantRef.current = false; setWant(false); stopRec();
      setError(why === "not-allowed" || why === "service-not-allowed" ? copy.room.micDenied : why === "audio-capture" ? copy.room.micMissing : why === "network" ? copy.room.speechNetwork : copy.room.noSpeech);
    };
    recRef.current = rec;
    try { rec.start(); } catch { recRef.current = null; setError(copy.room.noSpeech); }
  }

  function stopRec() {
    const rec = recRef.current;
    recRef.current = null;
    if (!rec) return;
    rec.onresult = null; rec.onend = null; rec.onerror = null;
    // abort() also throws away audio heard but not yet turned into text, so nothing said after Mute or Stop lands.
    try { if (rec.abort) rec.abort(); else rec.stop(); } catch { /* already stopped */ }
  }

  function startDictation() {
    setError("");
    wantRef.current = true; setWant(true);
    if (!mutedRef.current) startRec();
  }

  function stopDictation() {
    wantRef.current = false; setWant(false);
    stopRec();
  }

  function startSolo() {
    mutedRef.current = false; setMuted(false);
    setError(""); setPhase("solo");
  }

  async function join(withMic: boolean) {
    setPhase("joining"); setError("");
    try {
      const res = await fetch("/api/livekit/token", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
      const out = (await res.json()) as { token?: string; url?: string; message?: string };
      if (!res.ok || !out.token || !out.url) { setError(out.message ?? copy.room.failed); setPhase("error"); return; }
      const room = new LkRoom({ adaptiveStream: true, dynacast: true });
      roomRef.current = room;
      room
        .on(RoomEvent.ParticipantConnected, () => refreshPeople(room))
        .on(RoomEvent.ParticipantDisconnected, () => refreshPeople(room))
        .on(RoomEvent.ActiveSpeakersChanged, () => refreshPeople(room))
        .on(RoomEvent.DataReceived, (payload: Uint8Array, p?: RemoteParticipant, _k?: unknown, topic?: string) => {
          if (topic !== "notes" || !p) return;
          try {
            const { text } = JSON.parse(dec.decode(payload)) as { text?: unknown };
            if (typeof text !== "string" || !clean(text)) return;
            addLine({ id: newId(), who: p.identity, name: p.name || p.identity, text: clean(text).slice(0, MAX_LINE), at: Date.now(), mine: false, typed: false });
          } catch { /* ignore malformed */ }
        });
      await room.connect(out.url, out.token);
      const me = room.localParticipant;
      meRef.current = { id: me.identity, name: me.name || me.identity };
      try { await me.setMicrophoneEnabled(withMic); } catch { withMic = false; setError(copy.room.micBlocked); }
      mutedRef.current = !withMic; setMuted(!withMic);
      refreshPeople(room);
      setPhase("in");
      if (withMic) startDictation();
    } catch {
      roomRef.current = null;
      setError(copy.room.failed); setPhase("error");
    }
  }

  async function leave() {
    stopDictation();
    await roomRef.current?.disconnect();
    roomRef.current = null;
    mutedRef.current = false; setMuted(false);
    setPeople([]); setPhase("consent");
  }

  async function toggleMute() {
    const room = roomRef.current; if (!room || muteBusy.current) return;
    muteBusy.current = true;
    const next = !mutedRef.current;
    // Muting pauses dictation at once, before the audio call returns, so nothing said after the press is captured.
    if (next) { mutedRef.current = true; setMuted(true); stopRec(); }
    try {
      await room.localParticipant.setMicrophoneEnabled(!next);
      if (!next) { mutedRef.current = false; setMuted(false); if (wantRef.current) startRec(); }
    } catch {
      // Show what the microphone really is, never "Muted" while it is still sending.
      const live = room.localParticipant.isMicrophoneEnabled;
      mutedRef.current = !live; setMuted(!live);
      if (!live) stopRec(); else if (wantRef.current) startRec();
      setError(copy.room.micBlocked);
    } finally { muteBusy.current = false; }
  }

  /** Ask the AI to tidy my own lines. It only proposes; nothing changes until I press Use. */
  async function tidyUp() {
    if (tidyBusy.current) return;
    // The most recent stretch only, so a long meeting never hits the size limits.
    let mine = lines.filter((l) => l.mine && !l.raw).slice(-40);
    while (mine.length > 1 && mine.reduce((n, l) => n + l.text.length, 0) > 5_000) mine = mine.slice(1);
    if (!mine.length) { setError(copy.room.tidyNothing); return; }
    tidyBusy.current = true; setTidying(true); setError("");
    try {
      const res = await fetch("/api/polish", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lines: mine.map((l) => l.text) }) });
      const out = (await res.json()) as { ok?: boolean; rows?: PolishRow[]; message?: string };
      if (!res.ok || !out.ok || !Array.isArray(out.rows)) { setError(out.message ?? copy.room.tidyFailed); return; }
      if (!out.rows.some((r) => r.changed)) { setError(copy.room.tidyNothing); return; }
      setTidy({ ids: mine.map((l) => l.id), rows: out.rows });
    } catch { setError(copy.room.tidyFailed); } finally { tidyBusy.current = false; setTidying(false); }
  }

  function useTidy() {
    if (!tidy) return;
    setLines((xs) => xs.map((l) => {
      const row = tidy.rows[tidy.ids.indexOf(l.id)];
      return row?.changed && l.text === row.original ? { ...l, raw: l.text, text: row.polished } : l;
    }));
    setTidy(null);
  }

  const undoTidy = () => setLines((xs) => xs.map((l) => (l.raw ? { ...l, text: l.raw, raw: undefined } : l)));

  function sendToDesk() {
    try { sessionStorage.setItem(DESK_HANDOFF_KEY, toDeskNotes(lines)); } catch { setError(copy.room.sendFailed); return; }
    stopDictation();
    window.dispatchEvent(new Event("hrid-handoff"));
    router.push("/intake");
  }

  useEffect(() => () => { wantRef.current = false; stopRec(); void roomRef.current?.disconnect(); }, []);

  const inside = phase === "in" || phase === "solo";
  const dict = dictationState({ want, muted });

  return (
    <div className="grid w-full gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <section aria-labelledby="room-people" className="min-w-0 rounded-xl border border-line bg-raised px-5 py-[18px] shadow-1">
        <h2 id="room-people" className="flex items-center gap-2.5 text-[17px] font-bold text-ink"><Users size={18} aria-hidden className="text-muted" />{copy.room.people}</h2>
        {!inside ? (
          <div className="mt-4 rounded-xl border border-line bg-stone p-4">
            <h3 className="text-sm font-semibold text-ink">{copy.room.consentTitle}</h3>
            <p className="mt-1 text-sm text-muted">{liveReady ? copy.room.consentBody : copy.room.soloBody}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {liveReady ? (
                <>
                  <Button variant="primary" icon={Mic} disabled={phase === "joining"} onClick={() => join(true)}>{copy.room.joinAgree}</Button>
                  <Button icon={MicOff} disabled={phase === "joining"} onClick={() => join(false)}>{copy.room.joinMuted}</Button>
                  <Button icon={FileText} disabled={phase === "joining"} onClick={startSolo}>{copy.room.notesOnly}</Button>
                </>
              ) : (
                <Button variant="primary" icon={FileText} onClick={startSolo}>{copy.room.startSolo}</Button>
              )}
            </div>
            {phase === "error" && liveReady ? <p className="mt-3 text-sm text-muted">{copy.room.fallbackHint}</p> : null}
          </div>
        ) : (
          <>
            <div className="mt-4 flex flex-wrap gap-2">
              {phase === "in" ? (
                <Button icon={muted ? MicOff : Mic} onClick={toggleMute} data-state={muted ? "muted" : "live"} className={muted ? STATE.stopped : STATE.live}>{muted ? copy.room.micMuted : copy.room.micLive}</Button>
              ) : null}
              {speechCtor() ? (
                <Button icon={dict === "off" ? FileAudio : AudioLines} onClick={want ? stopDictation : startDictation} data-state={dict} className={dict === "on" ? STATE.live : dict === "paused" ? STATE.paused : undefined}>{copy.room.dictLabel[dict]}</Button>
              ) : null}
              <Button icon={LogOut} className="border-porphyry-line bg-porphyry-soft" onClick={leave}>{phase === "solo" ? copy.room.endSolo : copy.room.leave}</Button>
            </div>
            <p className="mt-3 text-sm text-muted" role="status">{dict === "on" ? copy.room.listening : dict === "paused" ? copy.room.pausedNote : ""}</p>
            {phase === "in" ? (
              <>
                <h3 className="mt-4 text-sm font-semibold text-ink">{copy.room.people}</h3>
                <ul className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(min(100%,140px),1fr))] gap-2">
                  {people.map((p) => (
                    <li key={p.id} className={`rounded-xl border p-3 text-sm ${p.speaking ? "border-laurel bg-laurel-soft" : "border-line bg-stone"}`}>
                      <span className="font-medium text-ink">{p.name}</span>{p.mine ? <span className="text-xs text-muted"> ({copy.room.you})</span> : null}
                    </li>
                  ))}
                </ul>
              </>
            ) : <p className="mt-4 text-sm text-muted">{copy.room.soloNote}</p>}
            <form
              className="mt-4 grid gap-2"
              onSubmit={(e) => { e.preventDefault(); say(draft, true); setDraft(""); }}
            >
              <label htmlFor="room-type" className="text-sm text-muted">{copy.room.typeLabel}</label>
              <textarea
                id="room-type"
                value={draft}
                maxLength={MAX_LINE}
                rows={3}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); say(draft, true); setDraft(""); } }}
                placeholder={copy.room.typePlaceholder}
                className={`${fieldClass} min-h-24 py-2.5`}
              />
              <div><Button type="submit" icon={Plus} disabled={!draft.trim()}>{copy.room.addLine}</Button></div>
            </form>
          </>
        )}
        {error ? <p role="alert" className="mt-3 rounded-lg border border-porphyry-line bg-porphyry-soft px-3 py-2 text-sm text-ink">{error}</p> : null}
      </section>
      <section aria-labelledby="room-notes" className="min-w-0 rounded-xl border border-line bg-raised px-5 py-[18px] shadow-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="room-notes" className="flex items-center gap-2.5 text-[17px] font-bold text-ink"><FileText size={18} aria-hidden className="text-muted" />{copy.room.transcript}</h2>
          {lines.length ? (
            <div className="flex flex-wrap gap-2">
              {lines.some((l) => l.raw) ? <Button icon={Undo2} onClick={undoTidy}>{copy.room.tidyUndo}</Button> : null}
              {lines.some((l) => l.mine && !l.raw) ? <Button icon={Sparkles} disabled={tidying} onClick={tidyUp}>{tidying ? copy.room.tidying : copy.room.tidy}</Button> : null}
              <Button variant="primary" icon={Send} onClick={sendToDesk}>{copy.room.sendToDesk}</Button>
            </div>
          ) : null}
        </div>
        {tidy ? (
          <div className="mt-3 rounded-xl border border-laurel bg-laurel-soft p-4" role="region" aria-label={copy.room.tidyTitle}>
            <h3 className="text-sm font-semibold text-ink">{copy.room.tidyTitle}</h3>
            <p className="mt-1 text-sm text-muted">{copy.room.tidyBody}</p>
            <ol className="mt-3 grid gap-2">
              {tidy.rows.filter((r) => r.changed).map((r, i) => (
                <li key={i} className="rounded-lg border border-line bg-raised px-3 py-2 text-[15px]">
                  <p className="text-xs font-semibold text-muted">{copy.room.tidyYouSaid}</p>
                  <p className="text-muted">{r.original}</p>
                  <p className="mt-1.5 text-xs font-semibold text-muted">{copy.room.tidyTidied}</p>
                  <p className="text-ink">{r.polished}</p>
                </li>
              ))}
            </ol>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="primary" onClick={useTidy}>{copy.room.tidyUse}</Button>
              <Button onClick={() => setTidy(null)}>{copy.room.tidyKeep}</Button>
            </div>
          </div>
        ) : null}
        {lines.length === 0 ? (
          <div className="mt-3"><Empty>{copy.room.empty}</Empty></div>
        ) : (
          <ol className="mt-3 grid gap-2" aria-live="polite">
            {lines.map((l) => (
              <li key={l.id} className="rounded-lg border border-line bg-stone px-3 py-2 text-[15px]">
                <span className="font-semibold text-ink">{l.name}</span>
                <span className="ml-2 text-xs text-muted">{new Date(l.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}{l.typed ? ` · ${copy.room.typedTag}` : ""}{l.raw ? ` · ${copy.room.tidiedTag}` : ""}</span>
                <p className="mt-0.5 text-ink">{shown(l)}</p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
