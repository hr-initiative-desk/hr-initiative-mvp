// List prices per million tokens, used to turn the AI log's token counts into an estimated cost.
// Source: the vendors' published API price lists, checked 2026-12-06. Update the date and the numbers together.
// These are estimates: cache writes are priced as plain input, and a model not listed here is counted in tokens but not priced.

export const PRICES_CHECKED = "2026-12-06";

export type Price = { label: string; vendor: "Anthropic" | "OpenAI"; input: number; output: number; cached: number };

export const PRICES: Record<string, Price> = {
  "claude-opus-5-5": { label: "Claude Opus 5.5", vendor: "Anthropic", input: 4, output: 20, cached: 0.2 },
  "claude-sonnet-5-5": { label: "Claude Sonnet 5.5", vendor: "Anthropic", input: 2, output: 10, cached: 0.1 },
  "claude-haiku-5-5": { label: "Claude Haiku 5.5", vendor: "Anthropic", input: 0.1, output: 0.5, cached: 0.01 },
  "claude-opus-5": { label: "Claude Opus 5", vendor: "Anthropic", input: 5, output: 25, cached: 0.5 },
  "claude-sonnet-5": { label: "Claude Sonnet 5", vendor: "Anthropic", input: 2, output: 10, cached: 0.2 },
  "claude-opus-4-8": { label: "Claude Opus 4.8", vendor: "Anthropic", input: 5, output: 25, cached: 0.5 },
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
