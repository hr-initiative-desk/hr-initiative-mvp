import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { DEFAULT_MODEL, DEFAULT_VOICE_ID, cloudVoiceOn, synthesize, ttsRequest } from "./eleven";

describe("ElevenLabs request", () => {
  it("is on only with a non-blank key", () => {
    expect(cloudVoiceOn({})).toBe(false);
    expect(cloudVoiceOn({ ELEVENLABS_API_KEY: "  " })).toBe(false);
    expect(cloudVoiceOn({ ELEVENLABS_API_KEY: "k" })).toBe(true);
  });
  it("sends the key in a header (never the URL) with the default voice and model", () => {
    const { url, init } = ttsRequest("Hello", { ELEVENLABS_API_KEY: "secret" });
    expect(url).toBe(`https://api.elevenlabs.io/v1/text-to-speech/${DEFAULT_VOICE_ID}?output_format=mp3_44100_64`);
    expect(url).not.toContain("secret");
    expect((init.headers as Record<string, string>)["xi-api-key"]).toBe("secret");
    expect(JSON.parse(init.body as string)).toMatchObject({ text: "[warmly] Hello", model_id: DEFAULT_MODEL });
  });
  it("honours voice and model overrides", () => {
    const { url, init } = ttsRequest("Hi", { ELEVENLABS_API_KEY: "k", ELEVENLABS_VOICE_ID: "abc/../x", ELEVENLABS_MODEL: "eleven_multilingual_v2" });
    expect(url).toContain("/text-to-speech/abc%2F..%2Fx?");
    expect(JSON.parse(init.body as string).model_id).toBe("eleven_multilingual_v2");
  });
  it("maps vendor failures to a code, never throws", async () => {
    const bad = vi.fn(async () => new Response("no", { status: 401 }));
    expect(await synthesize("Hi", { ELEVENLABS_API_KEY: "k" }, bad as unknown as typeof fetch)).toEqual({ ok: false, code: "vendor" });
    const boom = vi.fn(async () => { throw new Error("net"); });
    expect(await synthesize("Hi", { ELEVENLABS_API_KEY: "k" }, boom as unknown as typeof fetch)).toEqual({ ok: false, code: "vendor" });
    const good = vi.fn(async () => new Response(new Uint8Array([1, 2, 3]), { status: 200 }));
    const out = await synthesize("Hi", { ELEVENLABS_API_KEY: "k" }, good as unknown as typeof fetch);
    expect(out.ok && out.audio.byteLength).toBe(3);
  });
});

describe("expressive default (Jessica on v4, Mo's pick Dec 6)", () => {
  it("defaults to Jessica on Eleven v4", () => {
    expect(DEFAULT_VOICE_ID).toBe("cgSgspJ2msm6clMCkdW9");
    expect(DEFAULT_MODEL).toBe("eleven_v4");
  });
  it("whispers the fixed Shh copy and warms everything else", async () => {
    const { directed } = await import("./eleven");
    expect(directed("Shh... it's sealed.", "eleven_v4")).toBe("[whispers] Shh... it's sealed.");
    expect(directed("Hi there!", "eleven_v3")).toBe("[warmly] Hi there!");
    expect(directed("Shh... it's sealed.", "eleven_multilingual_v2")).toBe("Shh... it's sealed.");
  });
  it("sends only the settings v4 accepts (no speed, stability on a valid step)", async () => {
    const { voiceSettings } = await import("./eleven");
    const v = voiceSettings({}) as Record<string, unknown>;
    expect(v.speed).toBeUndefined();
    expect([0, 0.5, 1]).toContain(v.stability);
  });
});

const V2 = { ELEVENLABS_MODEL: "eleven_multilingual_v2" };
describe("voice settings on Multilingual v2", () => {
  it("reads slower than normal, with room to rise and fall, by default", async () => {
    const { voiceSettings, DEFAULT_SPEED } = await import("./eleven");
    const v = voiceSettings(V2) as { speed: number; stability: number; style: number };
    expect(v.speed).toBe(DEFAULT_SPEED);
    expect(v.speed).toBeLessThan(1);
    expect(v.speed).toBeLessThanOrEqual(0.9);
    expect(v.stability).toBeGreaterThanOrEqual(0.35);
    expect(v.stability).toBeLessThan(0.5);
    expect(v.style).toBeGreaterThan(0);
    expect(v.style).toBeLessThanOrEqual(0.4);
  });
  it("lets ELEVENLABS_SPEED override, clamped to the vendor's range", async () => {
    const { voiceSettings } = await import("./eleven");
    const sp = (s: string) => (voiceSettings({ ...V2, ELEVENLABS_SPEED: s }) as { speed: number }).speed;
    expect(sp("0.85")).toBe(0.85);
    expect(sp("3")).toBe(1.2);
    expect(sp("0.1")).toBe(0.7);
    expect(sp("fast")).toBe(0.86);
  });
  it("sends the settings in the request body", async () => {
    const { ttsRequest } = await import("./eleven");
    const body = JSON.parse(String(ttsRequest("Hello", { ELEVENLABS_API_KEY: "k", ...V2 }).init.body));
    expect(body.voice_settings.speed).toBe(0.86);
    expect(body.text).toBe("Hello");
  });
});
