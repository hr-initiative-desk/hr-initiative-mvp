// List prices per million tokens, used to turn the AI log's token counts into an estimated cost.
// Source: the vendors' published API price lists, checked 2026-12-06. Update the date and the numbers together.
// These are estimates: cache writes are priced as plain input, and a model not listed here is counted in tokens but not priced.
// Haiku 5.5 is listed at its up to 100K token prompt price ($0.50 / $2.50 beyond); every prompt on this desk is far below that.
// OpenAI rows are its standard tier, for the OPENAI_MODEL reader. Ids match by prefix, so gpt-6.2-sol-2026-11-01 prices as gpt-6.2-sol.

export const PRICES_CHECKED = "2026-12-06";

export type Price = { label: string; vendor: "Anthropic" | "OpenAI"; input: number; output: number; cached: number };

export const PRICES: Record<string, Price> = {
  "claude-opus-5-5": { label: "Claude Opus 5.5", vendor: "Anthropic", input: 4, output: 20, cached: 0.2 },
  "claude-sonnet-5-5": { label: "Claude Sonnet 5.5", vendor: "Anthropic", input: 2, output: 10, cached: 0.1 },
  "claude-haiku-5-5": { label: "Claude Haiku 5.5", vendor: "Anthropic", input: 0.1, output: 0.5, cached: 0.01 },
  "claude-opus-5": { label: "Claude Opus 5", vendor: "Anthropic", input: 5, output: 25, cached: 0.5 },
  "claude-sonnet-5": { label: "Claude Sonnet 5", vendor: "Anthropic", input: 2, output: 10, cached: 0.2 },
  "claude-opus-4-8": { label: "Claude Opus 4.8", vendor: "Anthropic", input: 5, output: 25, cached: 0.5 },
  "claude-sonnet-4-6": { label: "Claude Sonnet 4.6", vendor: "Anthropic", input: 3, output: 15, cached: 0.3 },
  "claude-haiku-4-5": { label: "Claude Haiku 4.5", vendor: "Anthropic", input: 1, output: 5, cached: 0.1 },
  "gpt-6.2-sol": { label: "GPT-6.2 Sol", vendor: "OpenAI", input: 2, output: 10, cached: 0.1 },
  "gpt-6.1-terra": { label: "GPT-6.1 Terra", vendor: "OpenAI", input: 0.5, output: 2.5, cached: 0.025 },
  "gpt-6-luna": { label: "GPT-6 Luna", vendor: "OpenAI", input: 0.05, output: 0.25, cached: 0.005 },
};

/** The price row for a model id, matching a dated or suffixed id to its base (claude-sonnet-5-5-x reads as claude-sonnet-5-5). */
export function priceOf(model: string): Price | null {
  if (PRICES[model]) return PRICES[model];
  const base = Object.keys(PRICES).filter((k) => model.startsWith(`${k}-`)).sort((a, b) => b.length - a.length)[0];
  return base ? PRICES[base] : null;
}

/** A readable name for a model id: the price list's label, else the id itself. */
export const modelLabel = (model: string) => priceOf(model)?.label ?? model;

/** Estimated dollars for one usage row, or null when the model has no price. */
export function costOf(u: { model: string; input: number; output: number; cached: number }): number | null {
  const p = priceOf(u.model);
  if (!p) return null;
  return (u.input * p.input + u.output * p.output + u.cached * p.cached) / 1_000_000;
}
