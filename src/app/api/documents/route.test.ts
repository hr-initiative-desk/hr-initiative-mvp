// R-Tier 1: the documents route refuses sealed and flagged cards before any model, sends card text only inside source envelopes,
// keeps only grounded values, and falls back to the built-in filler with no key or a failing model.
import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { POST } from "./route";

const card = (o: Record<string, unknown> = {}) => ({
  id: "c1", title: "Send the offer to Nina Alvarez", detail: null, owner: "Elena Park", due: "2026-12-11", project: "Hiring", sealed: false,
  quote: "Elena will send the offer to Nina Alvarez for the Support Specialist role, starting January 12, reporting to Jordan Kim.", ...o,
});
const post = (body: Record<string, unknown>) => POST(new Request("http://x/api/documents", { method: "POST", body: JSON.stringify({ type: "offer_letter", card: card(), ...body }), headers: { "x-forwarded-for": `9.9.9.${Math.random()}` } }));
const openai = (values: unknown[]) => vi.fn(async (_u: string, init: { body: string }) => {
  const sent = JSON.parse(init.body).messages[1].content as string;
  expect(sent).toContain('<source label="quote">');
  return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ values }) } }] }), { status: 200 });
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("/api/documents", () => {
  it("fills with the built-in filler when no AI is set up", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", ""); vi.stubEnv("OPENAI_API_KEY", "");
    const j = await (await post({})).json();
    expect(j).toMatchObject({ ok: true, by: "local" });
    expect(j.fields.candidate).toEqual({ value: "Nina Alvarez", from: "quote" });
    expect(j.fields.pay).toEqual({ value: "", from: null });
  });

  it("refuses a sealed card and a flagged card before any model call", async () => {
    vi.stubEnv("OPENAI_API_KEY", "k"); vi.stubEnv("OPENAI_MODEL", "m");
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    expect((await post({ card: card({ sealed: true }) })).status).toBe(400);
    const r = await post({ card: card({ quote: "Elena will send the offer, salary 90k, to Marcus." }) });
    expect(r.status).toBe(422);
    expect(await r.json()).toEqual({ ok: false, code: "sensitive" });
    expect(f).not.toHaveBeenCalled();
  });

  it("rejects a bad body or an unknown type", async () => {
    expect((await post({ type: "termination" })).status).toBe(400);
    expect((await post({ card: { id: "x" } })).status).toBe(400);
  });

  it("keeps grounded AI values and blanks the invented ones", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", ""); vi.stubEnv("OPENAI_API_KEY", "k"); vi.stubEnv("OPENAI_MODEL", "m");
    vi.stubGlobal("fetch", openai([
      { key: "candidate", value: "Nina Alvarez", source: "quote" },
      { key: "start_date", value: "January 12, 2027", source: "quote" },
      { key: "pay", value: "$60,000", source: "quote" },
      { key: "sender", value: "Elena Park", source: "owner" },
    ]));
    const j = await (await post({})).json();
    expect(j.by).toBe("openai");
    expect(j.fields.candidate.value).toBe("Nina Alvarez");
    expect(j.fields.sender).toEqual({ value: "Elena Park", from: "owner" });
    expect(j.fields.start_date.value).toBe("");
    expect(j.fields.pay.value).toBe("");
    expect(j.dropped).toBe(2);
  });

  it("falls back to the built-in filler when the model fails", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", ""); vi.stubEnv("OPENAI_API_KEY", "k"); vi.stubEnv("OPENAI_MODEL", "m");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("nope", { status: 500 })));
    const j = await (await post({})).json();
    expect(j.by).toBe("local");
    expect(j.fields.manager.value).toBe("Jordan Kim");
  });
});
