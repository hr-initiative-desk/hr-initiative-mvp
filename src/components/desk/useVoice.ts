"use client";

// The desk's voice in the browser. Tries the cloud voice (ElevenLabs through /api/speak) and falls back to the browser's own
// speech when there is no key, the vendor fails, or the limit is hit. A refusal (sealed category words) is final: no fallback.
// One voice at a time across the app: starting a new one stops the last.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { speakable } from "@/lib/voice/script";
import { copy } from "@/ui/copy";

export type VoiceState = "idle" | "loading" | "speaking";
export type VoiceSource = "cloud" | "browser";

let probe: Promise<VoiceSource> | null = null;
/** Asks the server once whether it has a cloud voice. A failed probe is not cached, so the next speak tries again. */
const cloudProbe = () =>
  (probe ??= fetch("/api/speak").then((r) => r.json()).then((j: { voice?: string }) => (j.voice === "cloud" ? "cloud" : "browser") as VoiceSource)
    .catch(() => { probe = null; return "browser" as VoiceSource; }));

let stopCurrent: (() => void) | null = null;

/* Cloud audio kept per line for this visit: the guide's captions are fixed copy, so a line said twice costs one call and
   plays at once. Small, and in memory only. */
const CACHE_MAX = 40;
const clips = new Map<string, Blob>();
const loading = new Map<string, Promise<Blob | null | "refused">>();
const keep = (text: string, b: Blob) => { clips.delete(text); clips.set(text, b); while (clips.size > CACHE_MAX) clips.delete(clips.keys().next().value!); };
/** Fetches one line of cloud audio (shared by speak and preload). Null on any failure; a 422 refusal is reported as "refused". */
const rawFetch = (text: string, signal?: AbortSignal): Promise<Blob | null | "refused"> =>
  fetch("/api/speak", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }), signal })
    .then(async (res) => { if (res.status === 422) return "refused" as const; if (!res.ok) return null; const b = await res.blob(); keep(text, b); return b; })
    .catch(() => null);
/** Cache first, then a fetch in flight for the same line, then a new fetch (a speak's own, so a Stop can abort it). */
function fetchClip(text: string, signal?: AbortSignal): Promise<Blob | null | "refused"> {
  const hit = clips.get(text);
  if (hit) { keep(text, hit); return Promise.resolve(hit); }
  return loading.get(text) ?? rawFetch(text, signal);
}

/** Warms the cloud voice for a line that is about to be said (the next guide step), so it starts without a gap. */
export function preloadVoice(text: string): Promise<unknown> {
  const said = speakable(text);
  if (!said.ok || clips.has(said.text) || loading.has(said.text)) return Promise.resolve();
  // Registered at once, before the probe, so a speak of the same line waits for this fetch instead of starting a second.
  const p = cloudProbe().then((v) => (v === "cloud" ? rawFetch(said.text) : null)).finally(() => { if (loading.get(said.text) === p) loading.delete(said.text); });
  loading.set(said.text, p);
  return p;
}

/** A clear English voice if the browser has one; otherwise the default. */
function pickVoice(): SpeechSynthesisVoice | undefined {
  const all = window.speechSynthesis?.getVoices?.() ?? [];
  const en = all.filter((v) => v.lang?.toLowerCase().startsWith("en"));
  return en.find((v) => /natural|neural/i.test(v.name)) ?? en.find((v) => /google us english|samantha|aria|jenny/i.test(v.name)) ?? en[0];
}

export function useVoice() {
  const [state, setState] = useState<VoiceState>("idle");
  const [source, setSource] = useState<VoiceSource | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const mine = useRef<(() => void) | null>(null);
  const run = useRef(0);

  const stop = useCallback(() => { mine.current?.(); }, []);
  useEffect(() => () => { mine.current?.(); }, []);

  /** Forget a finished run's halt, so a later unmount or Stop never cancels someone else's speech. */
  const release = useCallback((halt: () => void) => {
    if (mine.current === halt) mine.current = null;
    if (stopCurrent === halt) stopCurrent = null;
  }, []);

  const browserSay = useCallback((text: string, id: number) => {
    if (run.current !== id) return;
    const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
    if (!synth || typeof SpeechSynthesisUtterance === "undefined") { setState("idle"); setNote(copy.voice.noVoice); return; }
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoice(); if (v) u.voice = v;
    u.rate = 0.88; u.pitch = 1.05; // a touch slower than normal, so each line is easy to follow
    // A halt that already finished is released, so it can never cancel speech that started after it.
    const halt = () => { const live = mine.current === halt || stopCurrent === halt; release(halt); if (live) synth.cancel(); if (run.current === id) setState("idle"); };
    u.onend = u.onerror = () => { release(halt); if (run.current === id) setState("idle"); };
    mine.current = halt; stopCurrent = halt;
    setSource("browser"); setState("speaking");
    synth.cancel(); synth.speak(u);
  }, [release]);

  const speak = useCallback(async (text: string) => {
    stopCurrent?.();
    const id = ++run.current;
    setNote(null);
    const said = speakable(text);
    if (!said.ok) { setState("idle"); if (said.reason === "sensitive") setNote(copy.voice.refused); return; }
    setState("loading");
    let aborted = false;
    const ctl = new AbortController();
    const halt = () => { aborted = true; ctl.abort(); release(halt); if (run.current === id) setState("idle"); };
    mine.current = halt; stopCurrent = halt;
    if ((await cloudProbe()) === "cloud") {
      try {
        // A line being preloaded is awaited rather than fetched twice.
        const clip = await fetchClip(said.text, ctl.signal);
        if (aborted || run.current !== id) return;
        if (clip === "refused") { setState("idle"); setNote(copy.voice.refused); return; }
        if (clip) {
          const url = URL.createObjectURL(clip);
          if (aborted || run.current !== id) { URL.revokeObjectURL(url); return; }
          const audio = new Audio(url);
          let stopped = false;
          const done = () => { URL.revokeObjectURL(url); release(halt2); if (run.current === id) setState("idle"); };
          const halt2 = () => { stopped = true; audio.pause(); done(); };
          audio.onended = done; audio.onerror = done;
          release(halt); mine.current = halt2; stopCurrent = halt2;
          setSource("cloud"); setState("speaking");
          // Only an unplayable file falls back to the browser voice; a Stop or a newer answer never does.
          await audio.play().catch((e: Error) => { if (stopped || run.current !== id || e?.name === "AbortError") return; done(); browserSay(said.text, id); });
          return;
        }
      } catch { /* fall through to the browser voice */ }
      if (aborted || run.current !== id) return;
    }
    browserSay(said.text, id);
  }, [browserSay, release]);

  // One stable object per state change, so callers can list it in effect dependencies without re-running every render.
  return useMemo(() => ({ state, source, note, speak, stop }), [state, source, note, speak, stop]);
}

/* ---------- Asking by voice: one question, browser speech recognition ---------- */
type Rec = { continuous: boolean; interimResults: boolean; lang: string; start(): void; stop(): void; abort?(): void; onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null; onend: (() => void) | null; onerror: ((e: { error?: string }) => void) | null };
const recCtor = (): (new () => Rec) | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

/** True where the browser has speech recognition (the same check useListen makes before it starts). */
export const canListen = (): boolean => recCtor() !== null;

export function useListen(onFinal: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const rec = useRef<Rec | null>(null);
  const finalRef = useRef(onFinal);
  useEffect(() => { finalRef.current = onFinal; }, [onFinal]);
  useEffect(() => () => { const r = rec.current; if (r) { r.onresult = r.onend = r.onerror = null; r.abort?.(); } }, []);

  const heardRef = useRef("");
  useEffect(() => { heardRef.current = heard; }, [heard]);
  const stop = useCallback(() => { rec.current?.stop(); }, []);
  /** Stops listening without asking anything, and hands back what was heard so far (so a half-said question can be finished by hand). */
  const cancel = useCallback((): string => {
    const r = rec.current;
    const said = heardRef.current;
    if (!r) return "";
    r.onresult = r.onend = r.onerror = null;
    if (r.abort) r.abort(); else r.stop();
    rec.current = null; setListening(false); setHeard("");
    return said;
  }, []);
  const start = useCallback(() => {
    if (rec.current) return; // already listening: a double click never starts a second recognizer
    const Ctor = recCtor();
    setNote(null); setHeard("");
    if (!Ctor) { setNote(copy.voice.noMic); return; }
    stopCurrent?.(); // the desk stops talking when you start
    const r = new Ctor();
    r.continuous = false; r.interimResults = true; r.lang = "en-US";
    let final = "";
    let got = false;
    r.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) final += t; else interim += t;
      }
      got = true;
      setHeard((final + interim).trim());
    };
    r.onerror = (e) => { setNote(e.error === "not-allowed" || e.error === "service-not-allowed" ? copy.voice.micBlocked : e.error === "no-speech" ? copy.voice.micNothing : null); };
    r.onend = () => {
      if (rec.current !== r) return;
      setListening(false); rec.current = null;
      const t = final.trim();
      if (t) finalRef.current(t); else if (!got) setNote((n) => n ?? copy.voice.micNothing);
    };
    rec.current = r;
    try { r.start(); setListening(true); } catch { rec.current = null; setNote(copy.voice.noMic); }
  }, []);

  return { listening, heard, note, start, stop, cancel };
}
