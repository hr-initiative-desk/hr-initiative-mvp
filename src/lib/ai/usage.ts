// Token usage for one request, merged per model. Shared by the server meter and the browser log, so it holds nothing
// but a model id and counts. Anything malformed is dropped, never shown.

export type Usage = { model: string; input: number; output: number; cached: number; calls: number };

const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
const MODEL = /^[a-z0-9][a-z0-9._:-]{0,63}$/i;

/** Keeps well-formed entries and merges them per model, at most 6 models. */
export function cleanUsage(raw: unknown): Usage[] {
  if (!Array.isArray(raw)) return [];
  const by = new Map<string, Usage>();
  for (const x of raw) {
    if (!x || typeof x !== "object") continue;
    const m = (x as { model?: unknown }).model;
    if (typeof m !== "string" || !MODEL.test(m)) continue;
    const r = x as Record<string, unknown>;
    const was = by.get(m) ?? { model: m, input: 0, output: 0, cached: 0, calls: 0 };
    by.set(m, { model: m, input: was.input + n(r.input), output: was.output + n(r.output), cached: was.cached + n(r.cached), calls: was.calls + Math.max(1, n(r.calls)) });
  }
  return [...by.values()].slice(0, 6);
}

/** The tokens a route reported spending (counts per model), or nothing. */
export function usageOf(out: unknown): Usage[] | undefined {
  const u = cleanUsage((out as { usage?: unknown } | null)?.usage);
  return u.length ? u : undefined;
}
