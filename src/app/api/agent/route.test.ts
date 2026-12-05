// R-Tier 1: the agent route drops flagged cards, refuses sealed goals, and always answers (built-in planner without a key).
import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { POST } from "./route";

const card = (ref: string, o: Record<string, unknown> = {}) => ({ ref, title: `Card ${ref}`, status: "open", owner: "Dana Lee", due: "2026-12-01", project: "Handbook", fn: "OPS", waitsOn: null, people: 1, ...o });
const post = (body: unknown) => POST(new Request("http://x/api/agent", { method: "POST", body: JSON.stringify(body), headers: { "x-forwarded-for": `9.9.9.${Math.random()}` } }));
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("/api/agent", () => {
  it("runs the built-in planner with no key and never returns a flagged card", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", ""); vi.stubEnv("OPENAI_API_KEY", "");
    const res = await post({ goal: "Clear the bottlenecks", today: "2026-12-07", board: [card("c1"), card("c2", { title: "Schedule the harassment investigation interview" })] });
    expect(res.status).toBe(200);
    const j = await res.json();
    expect(j.by).toBe("local");
    expect(JSON.stringify(j)).not.toContain("harassment");
    expect(j.finish.actions.every((a: { ref: string }) => a.ref === "c1")).toBe(true);
  });
  it("refuses a goal that names sealed work", async () => {
    expect((await post({ goal: "Summarize the FMLA cases", today: "2026-12-07", board: [card("c1")] })).status).toBe(422);
  });
  it("falls back to the built-in planner when the model call fails, never to another vendor", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", ""); vi.stubEnv("OPENAI_API_KEY", "k"); vi.stubEnv("OPENAI_MODEL", "m");
    const f = vi.fn(async () => new Response("down", { status: 500 })); vi.stubGlobal("fetch", f);
    const j = await (await post({ goal: "Prep my Monday", today: "2026-12-07", board: [card("c1")] })).json();
    expect(j.by).toBe("local");
    expect(f).toHaveBeenCalledTimes(1);
    expect(String((f.mock.calls[0] as unknown[])[0])).toContain("api.openai.com");
  });
  it("runs the OpenAI tool loop and keeps only valid proposals", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", ""); vi.stubEnv("OPENAI_API_KEY", "k"); vi.stubEnv("OPENAI_MODEL", "m");
    const replies = [
      { tool_calls: [{ id: "t1", type: "function", function: { name: "list_cards", arguments: JSON.stringify({ overdue: true }) } }] },
      { tool_calls: [{ id: "t2", type: "function", function: { name: "finish", arguments: JSON.stringify({ summary: "One card is late.", actions: [{ kind: "move", ref: "c1", to: "in_progress", why: "Late" }, { kind: "move", ref: "zz", to: "done", why: "made up" }], drafts: [] }) } }] },
    ];
    const f = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { role: "assistant", content: null, ...replies.shift() } }] }), { status: 200 }));
    vi.stubGlobal("fetch", f);
    const j = await (await post({ goal: "Clear the bottlenecks", today: "2026-12-07", board: [card("c1")] })).json();
    expect(j.by).toBe("openai");
    expect(j.steps).toEqual([{ tool: "list_cards", args: { overdue: true }, count: 1 }]);
    expect(j.finish.actions).toHaveLength(1);
    expect(j.dropped).toBe(1);
  });
  it("rejects a bad body", async () => {
    expect((await post({ goal: "x" })).status).toBe(400);
  });
});

describe("shownArgs", () => {
  it("hides sealed words and nested values from the step list", async () => {
    const { shownArgs } = await import("@/lib/agent/run");
    expect(shownArgs({ text: "FMLA", overdue: true, nested: { a: 1 }, dueWithinDays: 7 })).toEqual({ overdue: true, dueWithinDays: 7 });
  });
});
