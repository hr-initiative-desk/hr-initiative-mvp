// Server only. Optional second reader. Same schema, same grounding pass and same sealed rules as Claude: only the model call differs.
// Reads OPENAI_API_KEY and OPENAI_MODEL from the server environment; never sent to the browser.
import "server-only";
import { recordOpenAi } from "./meter";
import { z } from "zod";
import { Extraction } from "@/lib/extraction/schema";
import type { Provider } from "./extract";

export function openaiProvider(env: Record<string, string | undefined> = process.env): Provider {
  const key = env.OPENAI_API_KEY;
  const model = env.OPENAI_MODEL;
  return async (system, user) => {
    if (!key || !model) throw new Error("OpenAI is not configured");
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(60_000),
      body: JSON.stringify({
        model,
        messages: [{ role: "system", content: system }, { role: "user", content: user }],
        response_format: { type: "json_schema", json_schema: { name: "extraction", strict: false, schema: z.toJSONSchema(Extraction) } },
      }),
    });
    if (!res.ok) throw new Error(`OpenAI ${res.status}`);
    const body = (await res.json()) as { choices?: { message?: { content?: string | null; refusal?: string | null } }[]; usage?: Parameters<typeof recordOpenAi>[1] };
    recordOpenAi(model, body.usage);
    const msg = body.choices?.[0]?.message;
    if (msg?.refusal) return { stop: "refusal", output: null };
    let output: unknown = null;
    try { output = JSON.parse(msg?.content ?? "null"); } catch { output = null; }
    return { stop: "ok", output };
  };
}
