// Which reader may handle a request. Pure, so spend rules can be tested. Guests get the default paid reader only (Claude when its key is set,
// otherwise OpenAI), under the guest limits in /api/extract. Signed-in users may switch between the readers that are set up.
export type Reader = "claude" | "openai" | "local";
export type Env = Record<string, string | undefined> & { ANTHROPIC_API_KEY?: string; OPENAI_API_KEY?: string; OPENAI_MODEL?: string; AI_PROVIDER?: string };

/** Readers that are set up on this server. Empty when the built-in reader is forced. */
export function availableReaders(env: Env): Exclude<Reader, "local">[] {
  if (env.AI_PROVIDER === "local") return [];
  const out: Exclude<Reader, "local">[] = [];
  if (env.ANTHROPIC_API_KEY) out.push("claude");
  if (env.OPENAI_API_KEY && env.OPENAI_MODEL) out.push("openai");
  return out;
}

export function pickReader(o: { signedIn: boolean; requested?: Reader; env: Env }): Reader {
  if (o.requested === "local") return "local";
  const have = availableReaders(o.env);
  if (!have.length) return "local";
  if (!o.signedIn) return have[0];
  if (o.requested && have.includes(o.requested)) return o.requested;
  return have.includes("claude") ? "claude" : have[0];
}
