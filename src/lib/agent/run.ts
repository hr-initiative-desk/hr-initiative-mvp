// Server only. The desk agent loop: the model plans with read-only tools over the shareable board, then calls `finish` with
// proposals. Claude (tool use) or OpenAI (function calling), the reader the server picked; the built-in planner if neither answers.
// Bounded: at most MAX_TURNS model calls, one timeout per call, and the output passes Finish (Zod) and checkFinish before it is shown.
import "server-only";
import { recordAnthropic, recordOpenAi } from "@/lib/ai/meter";
import { effortFor } from "@/lib/ai/models";
import { pickModel } from "@/lib/ai/modelScope";
import { readFile } from "node:fs/promises";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { Finish, TOOLS, checkFinish, clampFinish, runTool, type AgentCard } from "./tools";
import { localPlan } from "./local";
import type { Reader } from "@/lib/ai/select";
import { scanSensitivity } from "@/lib/sensitivity";

export type Step = { tool: string; args: Record<string, unknown>; count: number };
/** Only flat values the net clears go to the screen: a model that searched for a sealed word never shows it. */
export function shownArgs(a: unknown): Record<string, unknown> {
  if (!a || typeof a !== "object") return {};
  return Object.fromEntries(Object.entries(a as Record<string, unknown>).filter(([, v]) =>
    typeof v === "number" || typeof v === "boolean" || (typeof v === "string" && v.length <= 80 && scanSensitivity(v).categories.length === 0)));
}
export type AgentResult = { ok: true; by: Reader; steps: Step[]; finish: Finish; dropped: number };

/** Sonnet by default; AI_MODEL_AGENT overrides it (see @/lib/ai/models). */
export const AGENT_MODEL = () => pickModel("agent");
const MAX_TURNS = 6;
/** The whole run, every model call included. After this the built-in planner answers. */
export const RUN_BUDGET_MS = 45_000;
const left = (deadline: number) => Math.max(1_000, Math.min(25_000, deadline - Date.now()));

/** The system prompt lives in prompts/agent.md (versioned, like every prompt here). */
export async function systemPrompt(today: string): Promise<string> {
  const text = await readFile(path.join(process.cwd(), "prompts/agent.md"), "utf8");
  return text.replace(/^version:.*\n+/, "").replace("{{today}}", today);
}

/** Plain JSON Schema for a tool's arguments (no $schema key, which some vendors reject). */
const jsonSchema = (s: z.ZodType) => { const { $schema: _drop, ...rest } = z.toJSONSchema(s) as Record<string, unknown>; void _drop; return rest; };
type Env = Record<string, string | undefined>;

async function claudeLoop(goal: string, board: AgentCard[], today: string, steps: Step[], deadline: number): Promise<Finish | null> {
  const system = await systemPrompt(today);
  const client = new Anthropic();
  const tools = TOOLS.map((t) => ({ name: t.name, description: t.description, input_schema: jsonSchema(t.schema) as Anthropic.Tool.InputSchema }));
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: `Goal: ${goal}\nThe board has ${board.length} cards.` }];
  let nudged = false;
  for (let turn = 0; turn < MAX_TURNS && Date.now() < deadline; turn++) {
    // Claude Sonnet 5.5 rejects a forced tool_choice ("any" or one named tool) with a 400, so every turn is "auto" and the
    // prompt steers: on the last turn a system message (after the tool results, as the API requires) says to call finish.
    const last = turn === MAX_TURNS - 1;
    const sent: Anthropic.MessageParam[] = last ? [...messages, { role: "system", content: "This is the last step. Call finish now with what you have." } as unknown as Anthropic.MessageParam] : messages;
    const res = await client.messages.create({ model: AGENT_MODEL(), max_tokens: 8000, system, tools, tool_choice: { type: "auto" }, output_config: { effort: effortFor("agent") }, messages: sent }, { timeout: left(deadline), maxRetries: 0 });
    recordAnthropic(res.model ?? AGENT_MODEL(), res.usage);
    if (res.stop_reason === "refusal") return null;
    const uses = res.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
    if (!uses.length) {
      // Text with no tool call: ask once more for a tool, keeping the history append-only (thinking blocks stay as sent).
      // A second miss, an empty turn (it cannot be replayed) or the last turn hands over to the built-in planner.
      if (last || nudged || !res.content.length) return null;
      nudged = true;
      messages.push({ role: "assistant", content: res.content });
      messages.push({ role: "user", content: "Use the tools to look at the board, then call finish. Reply only with tool calls." });
      continue;
    }
    const done = uses.find((u) => u.name === "finish");
    if (done) { const f = Finish.safeParse(clampFinish(done.input)); return f.success ? f.data : null; }
    messages.push({ role: "assistant", content: res.content });
    messages.push({ role: "user", content: uses.map((u) => {
      const out = runTool(u.name, u.input, board, today);
      steps.push({ tool: u.name, args: shownArgs(u.input), count: Array.isArray(out) ? out.length : 0 });
      return { type: "tool_result" as const, tool_use_id: u.id, content: JSON.stringify(out) };
    }) });
  }
  return null;
}

/** Reasoning models think for many seconds by default; a planning loop of small steps wants the fast setting. Other models reject the field. */
export const reasoning = (model?: string) => (model && /^(o\d|gpt-5)/i.test(model) ? { reasoning_effort: "minimal" as const } : {});

type OaMsg = { role: string; content: string | null; tool_calls?: { id: string; type: "function"; function: { name: string; arguments: string } }[]; tool_call_id?: string };
async function openaiLoop(goal: string, board: AgentCard[], today: string, steps: Step[], env: Env, deadline: number): Promise<Finish | null> {
  const system = await systemPrompt(today);
  const tools = TOOLS.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: jsonSchema(t.schema) } }));
  const messages: OaMsg[] = [{ role: "system", content: system }, { role: "user", content: `Goal: ${goal}\nThe board has ${board.length} cards.` }];
  for (let turn = 0; turn < MAX_TURNS && Date.now() < deadline; turn++) {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST", signal: AbortSignal.timeout(left(deadline)),
      headers: { "content-type": "application/json", authorization: `Bearer ${env.OPENAI_API_KEY}` },
      body: JSON.stringify({ model: env.OPENAI_MODEL, messages, tools, max_completion_tokens: 4000, ...reasoning(env.OPENAI_MODEL), tool_choice: turn === MAX_TURNS - 1 ? { type: "function", function: { name: "finish" } } : "required" }),
    });
    if (!res.ok) throw new Error(`OpenAI ${res.status}`);
    const body = (await res.json()) as { choices?: { message?: OaMsg & { refusal?: string | null } }[]; usage?: Parameters<typeof recordOpenAi>[1] };
    recordOpenAi(env.OPENAI_MODEL, body.usage);
    const msg = body.choices?.[0]?.message;
    if (!msg || msg.refusal) return null;
    const calls = msg.tool_calls ?? [];
    const parse = (s: string) => { try { return JSON.parse(s) as unknown; } catch { return null; } };
    const done = calls.find((c) => c.function.name === "finish");
    if (done) { const f = Finish.safeParse(clampFinish(parse(done.function.arguments))); return f.success ? f.data : null; }
    if (!calls.length) return null;
    messages.push({ role: "assistant", content: msg.content ?? null, tool_calls: calls });
    for (const c of calls) {
      const args = parse(c.function.arguments);
      const out = runTool(c.function.name, args, board, today);
      steps.push({ tool: c.function.name, args: shownArgs(args), count: Array.isArray(out) ? out.length : 0 });
      messages.push({ role: "tool", tool_call_id: c.id, content: JSON.stringify(out) });
    }
  }
  return null;
}

export async function runAgent(goal: string, board: AgentCard[], today: string, reader: Reader, env: Env = process.env): Promise<AgentResult> {
  if (reader !== "local") {
    const steps: Step[] = [];
    const deadline = Date.now() + RUN_BUDGET_MS;
    try {
      const f = reader === "claude" ? await claudeLoop(goal, board, today, steps, deadline) : await openaiLoop(goal, board, today, steps, env, deadline);
      if (f) { const c = checkFinish(f, board); return { ok: true, by: reader, steps, finish: c.finish, dropped: c.dropped }; }
    } catch { /* fall back to the built-in planner below; never to another paid vendor */ }
  }
  const l = localPlan(goal, board, today);
  const c = checkFinish(l.finish, board);
  return { ok: true, by: "local", steps: l.steps, finish: c.finish, dropped: c.dropped };
}
