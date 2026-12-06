// Which Claude model each AI feature uses, in one place, so cost and quality can be tuned per feature.
// Defaults are the cheapest model each feature's checks have room for (see docs/AI_MODELS.md for the evidence and the cost table).
// Override one feature without a deploy of code: set AI_MODEL_<FEATURE> on the server (for example AI_MODEL_EXTRACT=claude-sonnet-5-5).
// Only Claude model ids are accepted; anything else is ignored and the default stays. OpenAI keeps its own OPENAI_MODEL switch.

export type Feature = "extract" | "polish" | "agent" | "followup" | "document";

/** How hard each feature thinks. Thinking tokens bill as output, so the default is the lowest level the checks hold at. */
export type Effort = "low" | "medium" | "high";

export const MODEL_DEFAULTS: Record<Feature, { model: string; effort: Effort; why: string }> = {
  // Reads notes into cards and decides the sealed lane. Mo's call (2026-12-06): Sonnet, never Opus, to keep spend down. The grounding pass,
  // the sensitivity net and the sealed-lane rules run in code after the model, so a miss is caught there. Paid eval still to run.
  extract: { model: "claude-sonnet-5-5", effort: "medium", why: "Mo's call: no Opus for reading; code-side net and grounding catch misses" },
  // Plans over the shareable board with tools; output passes Finish (Zod) and checkFinish, and the built-in planner backs it up.
  agent: { model: "claude-sonnet-5-5", effort: "low", why: "multi-step tool use; cheaper models miss tool calls more often" },
  // Short rewrites with a deterministic fallback, each held to rules (quote kept, no other names, nothing sensitive).
  followup: { model: "claude-haiku-5-5", effort: "low", why: "short drafts, rule-checked, built-in draft on any failure" },
  // Fills a few template fields from one card; schema-checked, falls back to the built-in filler.
  document: { model: "claude-haiku-5-5", effort: "low", why: "field fill from one card, schema-checked, built-in filler on failure" },
  // Tidies dictated lines; checkPolished keeps each line tied to what was said, and failure keeps the raw lines.
  polish: { model: "claude-haiku-5-5", effort: "low", why: "line tidy, checked line by line, raw lines kept on failure" },
};

type Env = Record<string, string | undefined>;
const CLAUDE_ID = /^claude-[a-z0-9]+(-[a-z0-9]+)*$/;

/** The model id for a feature: the server override when it is a Claude id, else the default. */
export function modelFor(feature: Feature, env: Env = process.env): string {
  const v = env[`AI_MODEL_${feature.toUpperCase()}`]?.trim();
  return v && CLAUDE_ID.test(v) ? v : MODEL_DEFAULTS[feature].model;
}

export const effortFor = (feature: Feature): Effort => MODEL_DEFAULTS[feature].effort;

/**
 * Server-side refusal fallback ("default" routing) is offered on Opus, Sonnet and Fable models, not on Haiku. Sending it to a
 * model without it is an error, so callers spread this into the request.
 */
export function fallbackFor(model: string): { betas: string[]; fallbacks: "default" } | Record<string, never> {
  return /^claude-(opus|sonnet|fable|mythos)-/.test(model) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" } : {};
}

/** The models a person may pick for a feature in Settings. Never anything pricier than Sonnet unless the server env says so. */
export const PICKABLE = ["claude-haiku-5-5", "claude-sonnet-5-5"] as const;
export const FEATURES: Feature[] = ["extract", "agent", "followup", "document", "polish"];

/** A header or stored value to a clean per-feature map: known features, pickable models only, nothing else survives. */
export function cleanPrefs(v: unknown): Partial<Record<Feature, string>> {
  const out: Partial<Record<Feature, string>> = {};
  if (!v || typeof v !== "object") return out;
  for (const f of FEATURES) {
    const m = (v as Record<string, unknown>)[f];
    if (typeof m === "string" && (PICKABLE as readonly string[]).includes(m)) out[f] = m;
  }
  return out;
}
