// Server only. Asks the reader the server picked to find values for a document's blanks (one call, structured output), then holds
// every value to the grounding check in ./fill: copied word for word from the card field it cites, or the slot stays blank.
// No AI, a refusal, a timeout or a broken answer all fall back to the built-in filler, so a draft is never empty because a model was down.
import "server-only";
import { recordAnthropic, recordOpenAi } from "@/lib/ai/meter";
import { effortFor } from "@/lib/ai/models";
import { pickModel } from "@/lib/ai/modelScope";
import { readFile } from "node:fs/promises";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { wrapSource } from "@/lib/envelope";
import type { Reader } from "@/lib/ai/select";
import { acceptProposals, localFill, type Fields, type Sources } from "./fill";
import { SOURCE_KEYS, TEMPLATES, aiFields, type CardDocType } from "./templates";

/** Haiku by default; AI_MODEL_DOCUMENT overrides it (see @/lib/ai/models). */
export const DOCUMENT_MODEL = () => pickModel("document");
const TIMEOUT_MS = 30_000;
export const Found = z.object({
  values: z.array(z.object({ key: z.string().max(40), value: z.string().max(400), source: z.enum(["title", "detail", "quote", "owner", "due", "project", "none"]) })).max(30),
});
type Env = Record<string, string | undefined>;

export async function documentPrompt(type: CardDocType): Promise<string> {
  const text = await readFile(path.join(process.cwd(), "prompts/documents.md"), "utf8");
  const fields = aiFields(type).map((f) => `- ${f.key} (${f.label}): from ${f.from.join(", ")}`).join("\n");
  return text.replace(/^version:.*\n+/, "").replace("{{doc}}", TEMPLATES[type].name.toLowerCase()).replace("{{fields}}", fields);
}

/** The user message: each card field in its own envelope, so nothing in the notes can read as an instruction. */
export function buildMessage(src: Sources): string {
  return SOURCE_KEYS.map((k) => wrapSource(src[k] || "(empty)", { label: k })).join("\n\n");
}

async function ask(reader: Exclude<Reader, "local">, system: string, user: string, env: Env): Promise<unknown> {
  if (reader === "claude") {
    const msg = await new Anthropic().beta.messages.parse(
      { model: DOCUMENT_MODEL(), max_tokens: 2000, output_config: { effort: effortFor("document"), format: betaZodOutputFormat(Found) }, system, messages: [{ role: "user", content: user }] },
      { timeout: TIMEOUT_MS, maxRetries: 0 },
    );
    recordAnthropic(msg.model ?? DOCUMENT_MODEL(), msg.usage);
    return msg.stop_reason === "refusal" ? null : msg.parsed_output;
  }
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST", signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { "content-type": "application/json", authorization: `Bearer ${env.OPENAI_API_KEY}` },
    body: JSON.stringify({
      model: env.OPENAI_MODEL,
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
      ...(env.OPENAI_MODEL && /^(o\d|gpt-5)/i.test(env.OPENAI_MODEL) ? { reasoning_effort: "minimal" } : {}),
      response_format: { type: "json_schema", json_schema: { name: "values", strict: false, schema: z.toJSONSchema(Found) } },
    }),
  });
  if (!res.ok) throw new Error(`OpenAI ${res.status}`);
  const body = (await res.json()) as { choices?: { message?: { content?: string | null; refusal?: string | null } }[]; usage?: Parameters<typeof recordOpenAi>[1] };
  recordOpenAi(env.OPENAI_MODEL, body.usage);
  const m = body.choices?.[0]?.message;
  if (!m || m.refusal) return null;
  try { return JSON.parse(m.content ?? "null"); } catch { return null; }
}

export type FillResult = { by: Reader; fields: Fields; dropped: number };

export async function fillDocument(type: CardDocType, src: Sources, reader: Reader, env: Env = process.env): Promise<FillResult> {
  const local = (): FillResult => ({ by: "local", fields: localFill(type, src), dropped: 0 });
  if (reader === "local") return local();
  try {
    const parsed = Found.safeParse(await ask(reader, await documentPrompt(type), buildMessage(src), env));
    if (!parsed.success) return local();
    const { fields, dropped } = acceptProposals(type, parsed.data.values, src);
    return { by: reader, fields, dropped };
  } catch {
    return local();
  }
}
