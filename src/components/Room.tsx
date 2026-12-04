"use client";

// Live room skeleton. LiveKit carries the audio. Each person's browser turns only their own microphone into text and sends it
// with their LiveKit identity, which the server set from their Clerk sign-in, so every line is attributed to a verified person.
// Masking here is a display rule (others' sensitive phrases are hidden); the raw text still reaches each browser, so real
// enforcement for sealed content must move to a server relay before this handles anything confidential.
import { useEffect, useRef, useState } from "react";
import { Room as LkRoom, RoomEvent, type Participant, type RemoteParticipant } from "livekit-client";
import { copy } from "@/ui/copy";
import { maskSensitive } from "@/lib/sensitivity";

type Line = { id: string; who: string; name: string; text: string; at: number; mine: boolean };
type Person = { id: string; name: string; speaking: boolean; mine: boolean };
type SpeechRec = { continuous: boolean; interimResults: boolean; lang: string; start(): void; stop(): void; onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null; onend: (() => void) | null };

const ROOM = "people-team";
const enc = new TextEncoder();
const dec = new TextDecoder();
const btn = "inline-flex min-h-9 items-center justify-center rounded-lg border px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-laurel disabled:opacity-50";

function speechCtor(): (new () => SpeechRec) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export default function Room() {
  const [phase, setPhase] = useState<"consent" | "joining" | "in" | "error">("consent");
  const [error, setError] = useState("");
  const [people, setPeople] = useState<Person[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [muted, setMuted] = useState(false);
  const [notes, setNotes] = useState(true);
  const roomRef = useRef<LkRoom | null>(null);
  const recRef = useRef<SpeechRec | null>(null);
  const notesRef = useRef(true);

  const refreshPeople = (room: LkRoom) => {
    const all: Participant[] = [room.localParticipant, ...Array.from(room.remoteParticipants.values())];
    setPeople(all.map((p) => ({ id: p.identity, name: p.name || p.identity, speaking: p.isSpeaking, mine: p === room.localParticipant })));
  };

  const addLine = (l: Line) => setLines((xs) => [...xs.slice(-199), l]);

  function startNotes(room: LkRoom) {
    const Ctor = speechCtor();
    if (!Ctor) { setError(copy.room.noSpeech); return; }
    const rec = new Ctor();
    rec.continuous = true; rec.interimResults = false; rec.lang = "en-US";
    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        const text = r[0].transcript.trim();
        if (!r.isFinal || !text) continue;
        const me = room.localParticipant;
        addLine({ id: crypto.randomUUID(), who: me.identity, name: me.name || me.identity, text, at: Date.now(), mine: true });
        void me.publishData(enc.encode(JSON.stringify({ text })), { reliable: true, topic: "notes" });
      }
    };
    rec.onend = () => { if (notesRef.current && roomRef.current) { try { rec.start(); } catch { /* already running */ } } };
    rec.start();
    recRef.current = rec;
  }

  async function join(withMic: boolean) {
    setPhase("joining"); setError("");
    try {
      const res = await fetch("/api/livekit/token", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ room: ROOM }) });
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
            if (typeof text !== "string" || !text.trim()) return;
            addLine({ id: crypto.randomUUID(), who: p.identity, name: p.name || p.identity, text: text.slice(0, 2000), at: Date.now(), mine: false });
          } catch { /* ignore malformed */ }
        });
      await room.connect(out.url, out.token);
      await room.localParticipant.setMicrophoneEnabled(withMic);
      setMuted(!withMic);
      refreshPeople(room);
      setPhase("in");
      if (withMic) startNotes(room); else { notesRef.current = false; setNotes(false); }
    } catch {
      setError(copy.room.failed); setPhase("error");
    }
  }

  async function leave() {
    notesRef.current = false;
    recRef.current?.stop();
    await roomRef.current?.disconnect();
    roomRef.current = null;
    setPeople([]); setPhase("consent"); notesRef.current = true; setNotes(true);
  }

  async function toggleMute() {
    const room = roomRef.current; if (!room) return;
    await room.localParticipant.setMicrophoneEnabled(muted);
    setMuted(!muted);
  }

  function toggleNotes() {
    const room = roomRef.current; if (!room) return;
    if (notes) { notesRef.current = false; recRef.current?.stop(); setNotes(false); }
    else { notesRef.current = true; setNotes(true); startNotes(room); }
  }

  useEffect(() => () => { notesRef.current = false; recRef.current?.stop(); void roomRef.current?.disconnect(); }, []);

  return (
    <main id="main" className="mx-auto grid w-full max-w-7xl flex-1 gap-4 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <section aria-labelledby="room-people" className="min-w-0 rounded-xl border border-line bg-raised p-4">
        <h2 id="room-people" className="font-display text-lg font-semibold text-ink">{copy.room.title}</h2>
        <p className="mt-1 text-sm text-muted">{copy.room.intro}</p>
        {phase !== "in" ? (
          <div className="mt-4 rounded-xl border border-line bg-surface p-4">
            <h3 className="text-sm font-semibold text-ink">{copy.room.consentTitle}</h3>
            <p className="mt-1 text-sm text-muted">{copy.room.consentBody}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button className={`${btn} border-laurel bg-laurel text-surface`} disabled={phase === "joining"} onClick={() => join(true)}>{copy.room.joinAgree}</button>
              <button className={`${btn} border-line bg-raised text-ink`} disabled={phase === "joining"} onClick={() => join(false)}>{copy.room.joinMuted}</button>
            </div>
          </div>
        ) : (
          <>
            <div className="mt-4 flex flex-wrap gap-2">
              <button className={`${btn} border-line bg-raised text-ink`} onClick={toggleMute} aria-pressed={muted}>{muted ? copy.room.unmute : copy.room.mute}</button>
              <button className={`${btn} border-line bg-raised text-ink`} onClick={toggleNotes} aria-pressed={notes}>{notes ? copy.room.notesOn : copy.room.notesOff}</button>
              <button className={`${btn} border-porphyry bg-porphyry-soft text-ink`} onClick={leave}>{copy.room.leave}</button>
            </div>
            <h3 className="mt-4 text-sm font-semibold text-ink">{copy.room.people}</h3>
            <ul className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(min(100%,140px),1fr))] gap-2">
              {people.map((p) => (
                <li key={p.id} className={`rounded-xl border p-3 text-sm ${p.speaking ? "border-laurel bg-laurel-soft" : "border-line bg-surface"}`}>
                  <span className="font-medium text-ink">{p.name}</span>{p.mine ? <span className="text-xs text-muted"> ({copy.room.you})</span> : null}
                </li>
              ))}
            </ul>
          </>
        )}
        {error ? <p role="alert" className="mt-3 rounded-lg border border-porphyry bg-porphyry-soft px-3 py-2 text-sm text-ink">{error}</p> : null}
      </section>
      <section aria-labelledby="room-notes" className="min-w-0 rounded-xl border border-line bg-raised p-4">
        <h2 id="room-notes" className="font-display text-lg font-semibold text-ink">{copy.room.transcript}</h2>
        {lines.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-line bg-stone p-4 text-sm text-muted">{copy.room.empty}</p>
        ) : (
          <ol className="mt-3 grid gap-2" aria-live="polite">
            {lines.map((l) => (
              <li key={l.id} className="rounded-lg border border-line bg-surface px-3 py-2 text-sm">
                <span className="font-semibold text-ink">{l.name}</span>
                <span className="ml-2 text-xs text-muted">{new Date(l.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>
                <p className="mt-0.5 text-ink">{l.mine ? l.text : maskSensitive(l.text, "[sensitive, hidden]")}</p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </main>
  );
}
