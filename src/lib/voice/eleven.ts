// ElevenLabs text to speech, server side only. The key never leaves the server; the browser gets audio bytes back.
// Defaults: a premade voice every ElevenLabs account has ("Sarah", warm and professional) and Multilingual v2, the more
// natural read (Mo chose it over Flash on Dec 5; about double the credits per character, and repeat lines are cached).
import "server-only";

export const DEFAULT_VOICE_ID = "EXAVITQu4vr4xnSDxMaL";
export const DEFAULT_MODEL = "eleven_multilingual_v2";

type Env = Record<string, string | undefined>;
export const cloudVoiceOn = (env: Env) => Boolean(env.ELEVENLABS_API_KEY?.trim());

/** A warm, unhurried read (Mo, Dec 5: the first read was too fast and flat). Lower stability and some style let the
 * voice rise and fall with the line; the speed sits under normal so each step is easy to follow. Same model and credits
 * per character. ELEVENLABS_SPEED overrides the speed (the vendor allows 0.7 to 1.2). */
export const DEFAULT_SPEED = 0.86;
export function voiceSettings(env: Env) {
  const n = Number(env.ELEVENLABS_SPEED);
  const speed = Number.isFinite(n) && n > 0 ? Math.min(1.2, Math.max(0.7, n)) : DEFAULT_SPEED;
  return { stability: 0.42, similarity_boost: 0.8, style: 0.3, use_speaker_boost: true, speed };
}

/** The request we send. Pure, so the shape is tested without calling the vendor. */
export function ttsRequest(text: string, env: Env): { url: string; init: RequestInit } {
  const voice = encodeURIComponent(env.ELEVENLABS_VOICE_ID?.trim() || DEFAULT_VOICE_ID);
  return {
    url: `https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_64`,
    init: {
      method: "POST",
      headers: { "xi-api-key": env.ELEVENLABS_API_KEY ?? "", "content-type": "application/json", accept: "audio/mpeg" },
      body: JSON.stringify({ text, model_id: env.ELEVENLABS_MODEL?.trim() || DEFAULT_MODEL, voice_settings: voiceSettings(env) }),
    },
  };
}

export type Tts = { ok: true; audio: ArrayBuffer } | { ok: false; code: "vendor" | "timeout" };

export async function synthesize(text: string, env: Env, fetcher: typeof fetch = fetch): Promise<Tts> {
  const { url, init } = ttsRequest(text, env);
  try {
    const res = await fetcher(url, { ...init, signal: AbortSignal.timeout(15_000) });
    if (!res.ok) return { ok: false, code: "vendor" };
    return { ok: true, audio: await res.arrayBuffer() };
  } catch (e) {
    return { ok: false, code: (e as Error)?.name === "TimeoutError" ? "timeout" : "vendor" };
  }
}
