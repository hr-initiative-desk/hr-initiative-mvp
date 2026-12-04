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
import { DESK_HANDOFF_KEY, MAX_LINE, clean, shown, toDeskNotes, typedLine, type Line } from "@/lib/room/transcript";

type Person = { id: string; name: string; speaking: boolean; mine: boolean };
type SpeechRec = { continuous: boolean; interimResults: boolean; lang: string; start(): void; stop(): void; onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };
type Phase = "consent" | "joining" | "in" | "solo" | "error";

const enc = new TextEncoder();
const dec = new TextDecoder();
const btn = "inline-flex min-h-9 items-center justify-center rounded-lg border px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-laurel disabled:opacity-50";
const btnQuiet = `${btn} border-line bg-raised text-ink`;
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
  const [notes, setNotes] = useState(false);
  const [draft, setDraft] = useState("");
  const roomRef = useRef<LkRoom | null>(null);
  const recRef = useRef<SpeechRec | null>(null);
  const notesRef = useRef(false);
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

  function startDictation() {
    const Ctor = speechCtor();
    if (!Ctor) { setError(copy.room.noSpeech); notesRef.current = false; setNotes(false); return; }
    const rec = new Ctor();
    rec.continuous = true; rec.interimResults = false; rec.lang = "en-US";
    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) say(r[0].transcript, false);
      }
    };
    // The browser stops listening after silence; keep going while notes are on.
    rec.onend = () => { if (notesRef.current) { try { rec.start(); } catch { /* already running */ } } };
    rec.onerror = () => { /* onend follows and restarts, or typing still works */ };
    try { rec.start(); } catch { setError(copy.room.noSpeech); return; }
    recRef.current = rec;
    notesRef.current = true; setNotes(true);
  }

  function stopDictation() {
    notesRef.current = false; setNotes(false);
    recRef.current?.stop(); recRef.current = null;
  }

  function startSolo() {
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
      setMuted(!withMic);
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
    setPeople([]); setPhase("consent");
  }

  async function toggleMute() {
    const room = roomRef.current; if (!room) return;
    try { await room.localParticipant.setMicrophoneEnabled(muted); setMuted(!muted); } catch { setError(copy.room.micBlocked); }
  }

  function sendToDesk() {
    try { sessionStorage.setItem(DESK_HANDOFF_KEY, toDeskNotes(lines)); } catch { setError(copy.room.sendFailed); return; }
    stopDictation();
    window.dispatchEvent(new Event("hrid-handoff"));
    router.push("/intake");
  }

  useEffect(() => () => { notesRef.current = false; recRef.current?.stop(); void roomRef.current?.disconnect(); }, []);

  const inside = phase === "in" || phase === "solo";

  return (
    <div className="grid w-full gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <section aria-labelledby="room-people" className="min-w-0 rounded-xl border border-line bg-raised p-4">
        <h2 id="room-people" className="font-display text-lg font-semibold text-ink">{copy.room.title}</h2>
        <p className="mt-1 text-sm text-muted">{liveReady ? copy.room.intro : copy.room.introSolo}</p>
        {!inside ? (
          <div className="mt-4 rounded-xl border border-line bg-surface p-4">
            <h3 className="text-sm font-semibold text-ink">{copy.room.consentTitle}</h3>
            <p className="mt-1 text-sm text-muted">{liveReady ? copy.room.consentBody : copy.room.soloBody}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {liveReady ? (
                <>
                  <button className={`${btn} border-laurel bg-laurel text-surface`} disabled={phase === "joining"} onClick={() => join(true)}>{copy.room.joinAgree}</button>
                  <button className={btnQuiet} disabled={phase === "joining"} onClick={() => join(false)}>{copy.room.joinMuted}</button>
                  <button className={btnQuiet} disabled={phase === "joining"} onClick={startSolo}>{copy.room.notesOnly}</button>
                </>
              ) : (
                <button className={`${btn} border-laurel bg-laurel text-surface`} onClick={startSolo}>{copy.room.startSolo}</button>
              )}
            </div>
            {phase === "error" && liveReady ? <p className="mt-3 text-sm text-muted">{copy.room.fallbackHint}</p> : null}
          </div>
        ) : (
          <>
            <div className="mt-4 flex flex-wrap gap-2">
              {phase === "in" ? <button className={btnQuiet} onClick={toggleMute} aria-pressed={muted}>{muted ? copy.room.unmute : copy.room.mute}</button> : null}
              {speechCtor() ? (
                <button className={btnQuiet} onClick={notes ? stopDictation : startDictation} aria-pressed={notes}>{notes ? copy.room.notesOn : copy.room.notesOff}</button>
              ) : null}
              <button className={`${btn} border-porphyry bg-porphyry-soft text-ink`} onClick={leave}>{phase === "solo" ? copy.room.endSolo : copy.room.leave}</button>
            </div>
            {phase === "in" ? (
              <>
                <h3 className="mt-4 text-sm font-semibold text-ink">{copy.room.people}</h3>
                <ul className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(min(100%,140px),1fr))] gap-2">
                  {people.map((p) => (
                    <li key={p.id} className={`rounded-xl border p-3 text-sm ${p.speaking ? "border-laurel bg-laurel-soft" : "border-line bg-surface"}`}>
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
                className="rounded-lg border border-line bg-surface p-3 text-sm text-ink"
              />
              <div><button type="submit" className={btnQuiet} disabled={!draft.trim()}>{copy.room.addLine}</button></div>
            </form>
          </>
        )}
        {error ? <p role="alert" className="mt-3 rounded-lg border border-porphyry bg-porphyry-soft px-3 py-2 text-sm text-ink">{error}</p> : null}
      </section>
      <section aria-labelledby="room-notes" className="min-w-0 rounded-xl border border-line bg-raised p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="room-notes" className="font-display text-lg font-semibold text-ink">{copy.room.transcript}</h2>
          {lines.length ? <button className={`${btn} border-laurel bg-laurel text-surface`} onClick={sendToDesk}>{copy.room.sendToDesk}</button> : null}
        </div>
        {lines.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-line bg-stone p-4 text-sm text-muted">{copy.room.empty}</p>
        ) : (
          <ol className="mt-3 grid gap-2" aria-live="polite">
            {lines.map((l) => (
              <li key={l.id} className="rounded-lg border border-line bg-surface px-3 py-2 text-sm">
                <span className="font-semibold text-ink">{l.name}</span>
                <span className="ml-2 text-xs text-muted">{new Date(l.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}{l.typed ? ` · ${copy.room.typedTag}` : ""}</span>
                <p className="mt-0.5 text-ink">{shown(l)}</p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
