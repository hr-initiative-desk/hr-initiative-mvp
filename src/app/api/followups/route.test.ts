// R-Tier 1: the follow-up route checks every card again, never lets a model see a flagged card, keeps the quote in every draft,
// and always answers with the built-in writer when no AI is set up or the AI fails.
import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { POST } from "./route";

const card = (id: string, o: Record<string, unknown> = {}) => ({ id, title: `Send the reminder ${id}`, owner: "Sam Okafor", due: "2026-12-03", status: "open", quote: `Sam will send reminder ${id} by Dec 3.`, project: "Enrollment", ...o });
const post = (body: Record<string, unknown>) => POST(new Request("http://x/api/followups", { method: "POST", body: JSON.stringify({ today: "2026-12-05", tone: "warm", channel: "email", owners: ["Sam Okafor", "Dana Reyes"], ...body }), headers: { "x-forwarded-for": `8.8.8.${Math.random()}` } }));
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("/api/followups", () => {
  it("writes built-in drafts with no key, each quoting its notes, and drops a flagged card before anything else", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", ""); vi.stubEnv("OPENAI_API_KEY", "");
    const res = await post({ cards: [card("a"), card("b", { title: "Pick a buddy", quote: "Marcus is on medical leave, so Sam will pick a buddy." })] });
    expect(res.status).toBe(200);
    const j = await res.json();
    expect(j).toMatchObject({ ok: true, by: "local", held: 1 });
    expect(j.drafts).toHaveLength(1);
    expect(j.drafts[0]).toMatchObject({ id: "a", to: "Sam Okafor" });
    expect(j.drafts[0].text).toContain('"Sam will send reminder a by Dec 3."');
    expect(JSON.stringify(j)).not.toMatch(/medical|Marcus/);
  });

  it("rejects a bad body", async () => {
    expect((await post({ cards: [] })).status).toBe(400);
    expect((await post({ cards: [card("a")], tone: "angry" })).status).toBe(400);
  });

  it("sends the model only cleared cards, with the quote inside the source envelope, and keeps a good draft", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", ""); vi.stubEnv("OPENAI_API_KEY", "k"); vi.stubEnv("OPENAI_MODEL", "m");
    const f = vi.fn(async (_u: string, init: { body: string }) => {
      const sent = JSON.parse(init.body).messages[1].content as string;
      expect(sent).toContain('<source label="a">');
      expect(sent).not.toMatch(/FMLA/);
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ drafts: [{ id: "a", subject: "Reminder a", text: "Hi Sam, how is reminder a going? Glad to help if anything is stuck." }] }) } }] }), { status: 200 });
    });
    vi.stubGlobal("fetch", f);
    const j = await (await post({ cards: [card("a"), card("b", { quote: "Sam will file the FMLA forms." })] })).json();
    expect(f).toHaveBeenCalledTimes(1);
    expect(j.by).toBe("openai");
    expect(j.held).toBe(1);
    expect(j.drafts[0].text).toMatch(/^Hi Sam, how is reminder a going/);
    expect(j.drafts[0].text).toContain('"Sam will send reminder a by Dec 3."');
  });

  it("replaces a draft that judges the person, and falls back entirely when the model fails", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", ""); vi.stubEnv("OPENAI_API_KEY", "k"); vi.stubEnv("OPENAI_MODEL", "m");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ drafts: [{ id: "a", subject: "x", text: "Sam, you are falling behind again." }] }) } }] }), { status: 200 })));
    const j = await (await post({ cards: [card("a")] })).json();
    expect(j.by).toBe("local");
    expect(j.fellBack).toBe(1);
    expect(j.drafts[0].text).not.toMatch(/behind/);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("down", { status: 500 })));
    const k = await (await post({ cards: [card("a")] })).json();
    expect(k.by).toBe("local");
    expect(k.drafts).toHaveLength(1);
  });

  it("uses the built-in writer when the browser asks for it (outage switch)", async () => {
    vi.stubEnv("OPENAI_API_KEY", "k"); vi.stubEnv("OPENAI_MODEL", "m");
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    const j = await (await post({ cards: [card("a")], local: true })).json();
    expect(j.by).toBe("local");
    expect(f).not.toHaveBeenCalled();
  });
});
