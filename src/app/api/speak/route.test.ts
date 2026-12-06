// R-Tier 1: the speak route refuses sealed category words before it spends anything, and never needs a key to refuse.
import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), connection: async () => {} }));
import { GET, POST } from "./route";

const post = (body: unknown) => POST(new Request("http://x/api/speak", { method: "POST", body: JSON.stringify(body), headers: { "x-forwarded-for": `1.2.3.${Math.random()}` } }));

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("/api/speak", () => {
  it("reports the browser voice without a key and the cloud voice with one", async () => {
    vi.stubEnv("ELEVENLABS_API_KEY", "");
    expect(await (await GET()).json()).toEqual({ voice: "browser" });
    vi.stubEnv("ELEVENLABS_API_KEY", "k");
    expect(await (await GET()).json()).toEqual({ voice: "cloud" });
  });
  it("refuses sealed words with 422 and never calls the vendor", async () => {
    vi.stubEnv("ELEVENLABS_API_KEY", "k");
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    const res = await post({ text: "Approve the salary change for Kim" });
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ code: "sensitive" });
    expect(f).not.toHaveBeenCalled();
  });
  it("says no_voice (503) without a key, so the browser voice takes over", async () => {
    vi.stubEnv("ELEVENLABS_API_KEY", "");
    const res = await post({ text: "Order laptops" });
    expect(res.status).toBe(503);
  });
  it("returns audio from the vendor when keyed", async () => {
    vi.stubEnv("ELEVENLABS_API_KEY", "k");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(new Uint8Array([9, 9]), { status: 200 })));
    const res = await post({ text: "Order laptops" });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("audio/mpeg");
    expect(res.headers.get("x-sprig-voice")).toMatch(/^[\w]+\/eleven_/);
  });
  it("rejects bad bodies", async () => {
    expect((await post({})).status).toBe(400);
    expect((await POST(new Request("http://x", { method: "POST", body: "x".repeat(9000) }))).status).toBe(413);
  });
});
