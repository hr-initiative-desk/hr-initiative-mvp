"use client";

// The room. With LiveKit set up, LiveKit carries the audio, and each person's browser turns only their own microphone into text and
// sends it with their LiveKit identity, which the server set from their Clerk sign-in, so every line is attributed to a verified person.
// Without LiveKit (not set up, join failed, or no microphone), the room still works as a notes-only room: type notes, or dictate where
// the browser can, then send them to the desk. Masking is a display rule (others' sensitive phrases are hidden); the raw text still
// reaches each browser, so real enforcement for sealed content must move to a server relay before this handles anything confidential.
import { aiHeaders } from "@/lib/ai/modelPrefs";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { copy } from "@/ui/copy";
import { roomGuide as g } from "@/ui/copy/room";
import { AudioLines, Bell, ChevronDown, FileAudio, FileText, Lock, LogOut, Mic, MicOff, Plus, Send, ShieldCheck, Sparkles, Undo2, Users, UserX, Volume2 } from "lucide-react";
import { Button, Chip, fieldClass } from "@/ui/kit";
import type { PolishRow } from "@/lib/room/polish";
import { dictationState, shouldListen } from "@/lib/room/controls";
import { DESK_HANDOFF_KEY, MAX_LINE, shown, toDeskNotes, typedLine, type Line } from "@/lib/room/transcript";
import { connectLiveKit, connectTestRelay, type Peer, type RoomLink } from "@/lib/room/link";
import { useAgentic } from "@/components/desk/useAgentic";
import { handoff as hc } from "@/ui/copy/handoff";
import { useDesk } from "@/components/desk/DeskProvider";
import RoomInvite, { type Invitee } from "@/components/RoomInvite";
import RoomSchedule from "@/components/RoomSchedule";
import { roomInvite as ri } from "@/ui/copy/roomInvite";
import { addSampleCall } from "@/lib/room/calls";
import { convexClient } from "@/components/ConvexClerk";
import { makeFunctionReference } from "convex/server";
import { DEMO_PEOPLE } from "@/lib/demo/script";

type SpeechRec = { continuous: boolean; interimResults: boolean; lang: string; start(): void; stop(): void; abort?(): void; onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null; onend: (() => void) | null; onerror: ((e: { error?: string }) => void) | null };
type Phase = "consent" | "joining" | "in" | "solo" | "error";

// State colours, always with words beside them: green means capturing, amber means paused, porphyry means muted or stopped.
const STATE = {
  live: "border-ok! bg-ok-soft! text-ok! hover:brightness-95",
  paused: "border-warn! bg-warn-soft! text-warn! hover:brightness-95",
  stopped: "border-porphyry-line! bg-porphyry-soft! text-porphyry! hover:brightness-95",
};

const newId = () => (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `l${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`);

function speechCtor(): (new () => SpeechRec) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** relay: test builds only. The page passes it after checking it is a localhost address and not a Vercel build. */
export default function Room({ liveReady, relay = null }: { liveReady: boolean; relay?: string | null }) {
  const gone = useRef(false);
  const [presenceKey, setPresenceKey] = useState(0);
  const router = useRouter();
  // What Send does next depends on the AI help dial: open Intake on the notes, fill a project and title, or read them too.
  const { level } = useAgentic();
  // Invites: real ones go to signed-in members; on the demo (guests, judges) they are samples, and a sample teammate joins.
  const desk = useDesk();
  const sample = desk.mode === "guest";
  const [samplePeers, setSamplePeers] = useState<Invitee[]>([]);
  // Sample invitees wait here until the person is inside the room (consent first), then join one by one.
  const sampleQueue = useRef<Invitee[]>([]);
  // Refs, not render state, so two quick invites cannot both speak or both join the same person.
  const sampleIds = useRef<Set<string>>(new Set());
  const sampleSpoke = useRef(false);
  const previewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sampleTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const clearSampleTimers = () => { sampleTimers.current.forEach(clearTimeout); if (previewTimer.current) clearTimeout(previewTimer.current); sampleTimers.current = []; };
  const invitees: Invitee[] = sample
    ? DEMO_PEOPLE.filter((p) => p.name !== desk.actor.name).map((p) => ({ id: `sample-${p.name}`, name: p.name }))
    : desk.members.filter((m) => m.userId !== desk.actor.id).map((m) => ({ id: m.userId, name: m.name }));
  const [phase, setPhase] = useState<Phase>("consent");
  const [error, setError] = useState("");
  const [people, setPeople] = useState<Peer[]>([]);
  const [presence, setPresence] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [muted, setMuted] = useState(false);
  const [want, setWant] = useState(false);
  const wantRef = useRef(false);
  const mutedRef = useRef(false);
  const [draft, setDraft] = useState("");
  const [tidy, setTidy] = useState<{ ids: string[]; rows: PolishRow[] } | null>(null);
  const [tidying, setTidying] = useState(false);
  const tidyBusy = useRef(false);
  const roomRef = useRef<RoomLink | null>(null);
  const recRef = useRef<SpeechRec | null>(null);
  const muteBusy = useRef(false);
  const meRef = useRef<{ id: string; name: string }>({ id: "me", name: copy.room.soloName });

  const addLine = (l: Line) => setLines((xs) => [...xs.slice(-199), l]);

  /** Adds one of my lines and, in a live room, sends it to everyone else. */
  function say(text: string, typed: boolean) {
    const base = typedLine(text, meRef.current);
    if (!base) return;
    addLine({ ...base, typed });
    const room = roomRef.current;
    if (room) void room.send(base.text).catch(() => { /* line stays local */ });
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
    flushSamples();
  }

  async function join(withMic: boolean) {
    setPhase("joining"); setError("");
    try {
      const res = await fetch("/api/livekit/token", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
      const out = (await res.json()) as { token?: string; url?: string; message?: string };
      if (!res.ok || !out.token || !out.url) { setError(out.message ?? copy.room.failed); setPhase("error"); return; }
      const handlers = {
        onPeers: setPeople,
        onLine: (from: { id: string; name: string }, text: string) => addLine({ id: newId(), who: from.id, name: from.name, text, at: Date.now(), mine: false, typed: false }),
        onPresence: (kind: "joined" | "left", name: string) => { setPresence(kind === "joined" ? g.joined(name) : g.left(name)); setPresenceKey((k) => k + 1); },
        // The connection dropped (network, or the token ran out): say so instead of still showing Live. Notes already taken stay.
        onDropped: () => {
          if (gone.current || roomRef.current === null) return;
          roomRef.current = null; stopDictation();
          mutedRef.current = false; setMuted(false); setPeople([]); setPresence("");
          setError(g.dropped); setPhase("consent");
        },
      };
      const room = relay ? await connectTestRelay(relay, out.token, handlers) : await connectLiveKit(out.url, out.token, handlers);
      // Left the page while joining: hang up at once, so the mic never goes live with nothing on screen to turn it off.
      if (gone.current) { void room.leave(); return; }
      roomRef.current = room;
      meRef.current = room.me;
      try { await room.setMic(withMic); } catch { withMic = false; setError(copy.room.micBlocked); }
      if (gone.current) return;
      mutedRef.current = !withMic; setMuted(!withMic);
      setPhase("in"); flushSamples();
      if (withMic) startDictation();
    } catch {
      roomRef.current = null;
      setError(copy.room.failed); setPhase("error");
    }
  }

  async function leave() {
    stopDictation();
    const room = roomRef.current;
    roomRef.current = null; // first, so the disconnect this causes is not reported as a drop
    await room?.leave();
    mutedRef.current = false; setMuted(false);
    clearSampleTimers(); sampleQueue.current = []; sampleIds.current = new Set(); sampleSpoke.current = false;
    setPeople([]); setPresence(""); setSamplePeers([]); setPhase("consent");
  }

  async function toggleMute() {
    const room = roomRef.current; if (!room || muteBusy.current) return;
    muteBusy.current = true;
    const next = !mutedRef.current;
    // Muting pauses dictation at once, before the audio call returns, so nothing said after the press is captured.
    if (next) { mutedRef.current = true; setMuted(true); stopRec(); }
    try {
      await room.setMic(!next);
      if (!next) { mutedRef.current = false; setMuted(false); if (wantRef.current) startRec(); }
    } catch {
      // Show what the microphone really is, never "Muted" while it is still sending.
      const live = room.micOn();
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
      const res = await fetch("/api/polish", { method: "POST", headers: aiHeaders(), body: JSON.stringify({ lines: mine.map((l) => l.text) }) });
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

  /** Demo invite: opens the notes room if needed, then the first invitee "joins" as a sample person and says one line. */
  async function sendSampleInvite(ids: string[]): Promise<boolean> {
    const picked = invitees.filter((p) => ids.includes(p.id) && !sampleIds.current.has(p.id));
    if (!picked.length) return false;
    picked.forEach((p) => sampleIds.current.add(p.id));
    sampleQueue.current = [...sampleQueue.current, ...picked];
    if (phase === "in" || phase === "solo") flushSamples();
    return true;
  }

  /** Once inside, each queued sample person joins a couple of seconds apart; the first one also says a line. Leave cancels it all. */
  function flushSamples() {
    const queue = sampleQueue.current;
    if (!queue.length) return;
    sampleQueue.current = [];
    const speaker = sampleSpoke.current ? null : queue[0];
    sampleSpoke.current = true;
    queue.forEach((p, i) => {
      sampleTimers.current.push(setTimeout(() => {
        setSamplePeers((xs) => (xs.some((x) => x.id === p.id) ? xs : [...xs, p]));
        setPresence(ri.sampleJoined(p.name)); setPresenceKey((k) => k + 1);
      }, 2200 + i * 1500));
    });
    if (speaker) sampleTimers.current.push(setTimeout(() => addLine({ id: newId(), who: speaker.id, name: speaker.name, text: ri.sampleLine, at: Date.now(), mine: false, typed: true, sample: true }), 4000));
  }

  /** A real invite: the server checks each person is on the desk, then it shows in their app, Sprig pop-out and Sprig desktop app. */
  async function sendInvite(ids: string[], email: boolean): Promise<boolean | string | number> {
    if (!convexClient) return false;
    try { const r = (await convexClient.mutation(makeFunctionReference<"mutation">("room:invite"), { to: ids, email, tz: Intl.DateTimeFormat().resolvedOptions().timeZone })) as { emailed?: number }; return r.emailed ?? 0; }
    catch (e) { return JSON.stringify((e as { data?: unknown })?.data ?? "").includes("RateLimited") ? ri.tooMany : false; }
  }

  function previewIncoming() {
    if (previewTimer.current) clearTimeout(previewTimer.current);
    previewTimer.current = setTimeout(() => addSampleCall(ri.sampleIncomingFrom), 1200);
  }

  function sendToDesk() {
    try { sessionStorage.setItem(DESK_HANDOFF_KEY, toDeskNotes(lines)); } catch { setError(copy.room.sendFailed); return; }
    stopDictation();
    window.dispatchEvent(new Event("hrid-handoff"));
    router.push("/intake");
  }

  useEffect(() => { gone.current = false; return () => { gone.current = true; sampleTimers.current.forEach(clearTimeout); wantRef.current = false; stopRec(); void roomRef.current?.leave(); roomRef.current = null; }; }, []);

  const inside = phase === "in" || phase === "solo";
  const dict = dictationState({ want, muted });
  // One plain state for the whole room, colour plus words, never an icon alone.
  const status: keyof typeof g.stateLabel = phase === "in" ? (muted ? "muted" : "live") : phase === "solo" ? "solo" : "out";
  const statusText = status === "live" ? (dict === "on" ? g.state.live : g.state.liveNoDict) : status === "muted" ? g.state.muted : status === "solo" ? (dict === "on" ? g.state.soloDict : g.state.solo) : g.state.out;
  const statusTone = { live: "border-ok bg-ok-soft text-ok", muted: "border-porphyry-line bg-porphyry-soft text-porphyry", solo: "border-line-strong bg-stone text-ink", out: "border-line bg-stone text-muted" }[status];
  const speakers = new Set(lines.map((l) => l.who)).size;

  return (
    <div className="grid w-full gap-5">
      {/* Open on arrival; folds away once you are in, so the room itself stays on screen (a phone especially). Remounts on the switch. */}
      <details key={inside ? "in" : "out"} open={!inside} className="group min-w-0 rounded-xl border border-line bg-raised px-5 py-[18px] shadow-1">
        <summary id="room-how" className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-lg text-[17px] font-bold text-ink [&::-webkit-details-marker]:hidden">
          {g.howTitle}
          <ChevronDown size={18} aria-hidden className="text-muted transition-transform duration-150 group-open:rotate-180" />
        </summary>
        <ol className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {g.steps.map((st, i) => (
            <li key={st.title} className="flex gap-3 rounded-lg border border-line bg-stone p-3">
              <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-ink text-sm font-bold text-surface">{i + 1}</span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink">{st.title}</p>
                <p className="mt-0.5 text-sm text-muted">{st.body}</p>
              </div>
            </li>
          ))}
        </ol>
        <ul className="mt-3 flex flex-wrap gap-2" aria-label={g.promisesLabel}>
          <li><Chip tone="ok" icon={ShieldCheck}>{g.promises.approve}</Chip></li>
          <li><Chip tone="seal" icon={Lock}>{g.promises.sealed}</Chip></li>
          <li><Chip icon={UserX}>{g.promises.noScore}</Chip></li>
          <li><Chip tone="warn" icon={Volume2}>{g.promises.google}</Chip></li>
        </ul>
      </details>

      <div className="grid w-full gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <section aria-labelledby="room-people" className="min-w-0 rounded-xl border border-line bg-raised px-5 py-[18px] shadow-1">
        <h2 id="room-people" className="flex items-center gap-2.5 text-[17px] font-bold text-ink"><Users size={18} aria-hidden className="text-muted" />{copy.room.people}</h2>
        <div data-room-state={status} role="status" className={`mt-3 flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-sm ${statusTone}`}>
          <span aria-hidden className={`mt-1.5 size-2.5 shrink-0 rounded-full ${status === "live" ? "bg-ok motion-safe:animate-pulse" : status === "muted" ? "bg-porphyry" : status === "solo" ? "bg-ink" : "bg-line-strong"}`} />
          <span><strong className="font-semibold">{g.stateLabel[status]}.</strong> <span className="text-ink">{statusText}</span></span>
        </div>
        <div className="relative mt-3 flex flex-wrap items-start gap-2">
          {sample ? <RoomInvite people={invitees} sample onSend={sendSampleInvite} after={inside ? null : ri.sampleAfterConsent} />
            : desk.mode === "live" ? <RoomInvite people={invitees} sample={false} onSend={sendInvite} /> : null}
          {sample || desk.mode === "live" ? <RoomSchedule people={invitees} sample={sample} /> : null}
          {sample ? <Button variant="ghost" icon={Bell} onClick={previewIncoming} title={ri.previewHint} data-testid="room-preview-call">{ri.previewIncoming}</Button> : null}
        </div>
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
            {!liveReady ? <p className="mt-3 text-sm text-muted">{g.guestHint}</p> : null}
            {phase === "error" && liveReady ? <p className="mt-3 text-sm text-muted">{copy.room.fallbackHint}</p> : null}
          </div>
        ) : (
          <>
            <div className="mt-4 flex flex-wrap gap-2">
              {phase === "in" ? (
                <Button icon={muted ? MicOff : Mic} onClick={toggleMute} data-state={muted ? "muted" : "live"} aria-pressed={!muted} className={muted ? STATE.stopped : STATE.live}>{muted ? copy.room.micMuted : copy.room.micLive}</Button>
              ) : null}
              {speechCtor() ? (
                <Button icon={dict === "off" ? FileAudio : AudioLines} onClick={want ? stopDictation : startDictation} data-state={dict} className={dict === "on" ? STATE.live : dict === "paused" ? STATE.paused : undefined}>{copy.room.dictLabel[dict]}</Button>
              ) : null}
              <Button icon={LogOut} className="border-porphyry-line bg-porphyry-soft" onClick={leave}>{phase === "solo" ? copy.room.endSolo : copy.room.leave}</Button>
            </div>
            <p className="mt-3 text-sm text-muted" role="status">{dict === "on" ? copy.room.listening : dict === "paused" ? copy.room.pausedNote : ""}</p>
            {phase === "in" ? (
              <>
                <h3 className="mt-4 text-sm font-semibold text-ink">{copy.room.people} <span className="font-normal text-muted">({people.length})</span></h3>
                <ul className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(min(100%,150px),1fr))] gap-2" aria-label={copy.room.people}>
                  {people.map((p) => (
                    <li key={p.id} data-person={p.name} data-mic={p.micOn ? "on" : "off"} className={`rounded-xl border p-3 text-sm ${p.speaking ? "border-laurel bg-laurel-soft" : "border-line bg-stone"}`}>
                      <span className="font-medium text-ink">{p.name}</span>{p.mine ? <span className="text-xs text-muted"> ({copy.room.you})</span> : null}
                      <span className="mt-1.5 flex flex-wrap gap-1.5">
                        {p.micOn ? <Chip tone="ok" icon={Mic}>{g.micOn}</Chip> : <Chip tone="seal" icon={MicOff}>{g.micOff}</Chip>}
                        {p.speaking ? <Chip tone="laurel">{g.speaking}</Chip> : null}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-muted" aria-live="polite"><span key={presenceKey}>{presence || g.lateJoin}</span></p>
              </>
            ) : <p className="mt-4 text-sm text-muted">{copy.room.soloNote}</p>}
            {samplePeers.length ? (
              <>
                <ul className="mt-3 flex flex-wrap gap-2" aria-label={copy.room.people} data-testid="room-sample-people">
                  {samplePeers.map((p) => (
                    <li key={p.id} data-person={p.name} className="flex items-center gap-2 rounded-xl border border-line bg-stone px-3 py-2 text-sm">
                      <span className="font-medium text-ink">{p.name}</span><Chip tone="warn">{ri.sampleTag}</Chip>
                    </li>
                  ))}
                </ul>
                {phase === "solo" ? <p className="mt-2 text-xs text-muted" aria-live="polite"><span key={presenceKey}>{presence}</span></p> : null}
              </>
            ) : null}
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
              <Button variant="primary" icon={Send} onClick={sendToDesk}>{g.send(lines.length)}</Button>
            </div>
          ) : null}
        </div>
        {lines.length ? <p className="mt-1 text-sm text-muted"><span className="font-semibold text-ink">{g.summary(lines.length, speakers)}</span> {g.sendHint} <span data-testid="room-send-next" className="text-ai-ink">{hc.roomHint[level]}</span></p> : null}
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
          <div className="mt-3 rounded-lg border border-dashed border-line-strong bg-stone p-5">
            <p className="text-sm font-semibold text-ink">{g.emptyTitle}</p>
            <p className="mt-1 text-sm text-muted">{g.emptyBody}</p>
          </div>
        ) : (
          <ol className="mt-3 grid gap-2" aria-live="polite">
            {lines.map((l) => (
              <li key={l.id} data-who={l.name} className={`rounded-lg border px-3 py-2 text-[15px] ${l.mine ? "border-laurel/40 bg-laurel-soft/40" : "border-line bg-stone"}`}>
                <span className="font-semibold text-ink">{l.name}</span>{l.mine ? <span className="text-xs text-muted"> ({copy.room.you})</span> : null}{l.sample ? <span className="text-xs text-muted"> ({ri.sampleTag})</span> : null}
                <span className="ml-2 text-xs text-muted">{new Date(l.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}{l.typed ? ` · ${copy.room.typedTag}` : ""}{l.raw ? ` · ${copy.room.tidiedTag}` : ""}</span>
                <p className="mt-0.5 text-ink">{shown(l)}</p>
              </li>
            ))}
          </ol>
        )}
      </section>
      </div>
    </div>
  );
}
