// Server only. Counts the tokens each request spends, so the browser's AI log (and Settings > Usage and cost) can show real numbers.
// One meter per request, carried by AsyncLocalStorage, so providers record usage without new parameters. Counts and model ids only:
// never prompt text, never output. A call outside a metered request records nothing.
import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { cleanUsage, type Usage } from "./usage";

const store = new AsyncLocalStorage<Usage[]>();

/** Runs fn with a fresh meter and hands back what it recorded, merged per model. */
export async function metered<T>(fn: () => Promise<T>): Promise<{ value: T; usage: Usage[] }> {
  const list: Usage[] = [];
  const value = await store.run(list, fn);
  return { value, usage: cleanUsage(list) };
}

/** Records one model call's tokens on the current request's meter (no meter, no-op). */
export function record(model: string | undefined, input: unknown, output: unknown, cached?: unknown): void {
  const list = store.getStore();
  if (!list || !model) return;
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  list.push({ model, input: n(input), output: n(output), cached: n(cached), calls: 1 });
}

/** Anthropic SDK usage object to a meter entry. */
export function recordAnthropic(model: string, usage: { input_tokens?: number | null; output_tokens?: number | null; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null } | null | undefined): void {
  if (!usage) return;
  record(model, (usage.input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0), usage.output_tokens, usage.cache_read_input_tokens);
}

/** OpenAI chat completions usage object to a meter entry. */
export function recordOpenAi(model: string | undefined, usage: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } } | null | undefined): void {
  if (!usage) return;
  const cached = usage.prompt_tokens_details?.cached_tokens ?? 0;
  record(model, (usage.prompt_tokens ?? 0) - cached, usage.completion_tokens, cached);
}
