// Server only. Claude provider for extraction. Reads ANTHROPIC_API_KEY from the server environment; never sent to the browser.
import "server-only";
import { recordAnthropic } from "./meter";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { Extraction } from "@/lib/extraction/schema";
import type { Provider } from "./extract";

export const EXTRACT_MODEL = "claude-opus-5-5";

export function claudeProvider(client = new Anthropic()): Provider {
  return async (system, user) => {
    const msg = await client.beta.messages.parse({
      model: EXTRACT_MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: betaZodOutputFormat(Extraction) },
      system,
      messages: [{ role: "user", content: user }],
    });
    recordAnthropic(msg.model ?? EXTRACT_MODEL, msg.usage);
    if (msg.stop_reason === "refusal") return { stop: "refusal", output: null };
    return { stop: "ok", output: msg.parsed_output };
  };
}
