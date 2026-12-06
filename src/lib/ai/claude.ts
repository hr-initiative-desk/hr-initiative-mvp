// Server only. Claude provider for extraction. Reads ANTHROPIC_API_KEY from the server environment; never sent to the browser.
import "server-only";
import { recordAnthropic } from "./meter";
import { effortFor, fallbackFor } from "./models";
import { pickModel } from "@/lib/ai/modelScope";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { Extraction } from "@/lib/extraction/schema";
import type { Provider } from "./extract";

/** The extraction model: Opus by default; AI_MODEL_EXTRACT overrides it (see ./models). */
export const extractModel = () => pickModel("extract");

export function claudeProvider(client = new Anthropic()): Provider {
  return async (system, user) => {
    const model = extractModel();
    const msg = await client.beta.messages.parse({
      model,
      max_tokens: 16000,
      ...fallbackFor(model),
      output_config: { effort: effortFor("extract"), format: betaZodOutputFormat(Extraction) },
      system,
      messages: [{ role: "user", content: user }],
    });
    recordAnthropic(msg.model ?? model, msg.usage);
    if (msg.stop_reason === "refusal") return { stop: "refusal", output: null };
    return { stop: "ok", output: msg.parsed_output };
  };
}
