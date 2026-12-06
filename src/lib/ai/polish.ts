// Server only. Tidies dictated lines with the reader the server picked. Same keys as extraction; same rule that the output is a proposal.
import "server-only";
import { recordAnthropic, recordOpenAi } from "./meter";
import { effortFor } from "./models";
import { pickModel } from "@/lib/ai/modelScope";
import { readFile } from "node:fs/promises";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { Polished, buildPolishMessage, checkPolished, type PolishRow } from "@/lib/room/polish";

/** Haiku by default; AI_MODEL_POLISH overrides it (see @/lib/ai/models). */
export const POLISH_MODEL = () => pickModel("polish");
type Paid = "claude" | "openai";
export type PolishOutcome = { ok: true; rows: PolishRow[] } | { ok: false; code: "refused" | "invalid" | "no_answer" };

async function ask(reader: Paid, system: string, user: string, env: Record<string, string | undefined>): Promise<{ stop: "ok" | "refusal"; output: unknown }> {
  if (reader === "claude") {
    const msg = await new Anthropic().beta.messages.parse(
      {
        model: POLISH_MODEL(),
        max_tokens: 8000,
        output_config: { effort: effortFor("polish"), format: betaZodOutputFormat(Polished) },
        system,
        messages: [{ role: "user", content: user }],
      },
      { timeout: 30_000, maxRetries: 0 },
    );
    recordAnthropic(msg.model ?? POLISH_MODEL(), msg.usage);
    return msg.stop_reason === "refusal" ? { stop: "refusal", output: null } : { stop: "ok", output: msg.parsed_output };
  }
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${env.OPENAI_API_KEY}` },
    signal: AbortSignal.timeout(30_000),
    body: JSON.stringify({
      model: env.OPENAI_MODEL,
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
      response_format: { type: "json_schema", json_schema: { name: "polished", strict: false, schema: z.toJSONSchema(Polished) } },
    }),
  });
  if (!res.ok) throw new Error(`OpenAI ${res.status}`);
  const body = (await res.json()) as { choices?: { message?: { content?: string | null; refusal?: string | null } }[]; usage?: Parameters<typeof recordOpenAi>[1] };
  recordOpenAi(env.OPENAI_MODEL, body.usage);
  const msg = body.choices?.[0]?.message;
  if (msg?.refusal) return { stop: "refusal", output: null };
  let output: unknown = null;
  try { output = JSON.parse(msg?.content ?? "null"); } catch { output = null; }
  return { stop: "ok", output };
}

export async function polishLines(lines: string[], reader: Paid, env: Record<string, string | undefined> = process.env): Promise<PolishOutcome> {
  const system = await readFile(path.join(process.cwd(), "prompts/polish.md"), "utf8");
  try {
    const reply = await Promise.race([
      ask(reader, system, buildPolishMessage(lines), env),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), 35_000)),
    ]);
    if (reply.stop === "refusal") return { ok: false, code: "refused" };
    const parsed = Polished.safeParse(reply.output);
    if (!parsed.success) return { ok: false, code: "invalid" };
    return { ok: true, rows: checkPolished(lines, parsed.data.lines) };
  } catch {
    return { ok: false, code: "no_answer" };
  }
}
