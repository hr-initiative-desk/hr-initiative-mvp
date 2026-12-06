// Server only. Writes follow-up drafts with the reader the server picked (one call, structured output), then holds every draft to the
// rules in ./rules (quote kept, no judging or ranking, no other names, nothing sensitive). Anything that fails, or no AI at all, gets the
// deterministic draft, so the queue is never empty because a model was down.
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
import { acceptDraft, draftNudge, type Channel, type Draft, type FollowCard, type Tone } from "./rules";

/** Haiku by default; AI_MODEL_FOLLOWUP overrides it (see @/lib/ai/models). */
export const FOLLOWUP_MODEL = () => pickModel("followup");
const TIMEOUT_MS = 30_000;
export const Written = z.object({ drafts: z.array(z.object({ id: z.string().max(40), subject: z.string().max(200), text: z.string().max(2000) })).max(20) });
type Env = Record<string, string | undefined>;

export async function followupPrompt(today: string): Promise<string> {
  const text = await readFile(path.join(process.cwd(), "prompts/followups.md"), "utf8");
  return text.replace(/^version:.*\n+/, "").replace("{{today}}", today);
}

/** The user message: facts as plain fields, the notes words only inside the source envelope. */
export function buildMessage(cards: FollowCard[], tone: Tone, channel: Channel): string {
  const parts = cards.map((c) => [
    `id: ${c.id}`, `title: ${c.title}`, `owner: ${c.owner}`, `due: ${c.due}`, `days left: ${c.days}`,
    wrapSource(c.quote, { label: c.id }),
  ].join("\n"));
  return `Tone: ${tone}\nChannel: ${channel}\n\n${parts.join("\n\n")}`;
}

async function ask(reader: Exclude<Reader, "local">, system: string, user: string, env: Env): Promise<unknown> {
  if (reader === "claude") {
    const msg = await new Anthropic().beta.messages.parse(
      { model: FOLLOWUP_MODEL(), max_tokens: 6000, output_config: { effort: effortFor("followup"), format: betaZodOutputFormat(Written) }, system, messages: [{ role: "user", content: user }] },
      { timeout: TIMEOUT_MS, maxRetries: 0 },
    );
    recordAnthropic(msg.model ?? FOLLOWUP_MODEL(), msg.usage);
    return msg.stop_reason === "refusal" ? null : msg.parsed_output;
  }
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST", signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { "content-type": "application/json", authorization: `Bearer ${env.OPENAI_API_KEY}` },
    body: JSON.stringify({
      model: env.OPENAI_MODEL,
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
      ...(env.OPENAI_MODEL && /^(o\d|gpt-5)/i.test(env.OPENAI_MODEL) ? { reasoning_effort: "minimal" } : {}),
      response_format: { type: "json_schema", json_schema: { name: "drafts", strict: false, schema: z.toJSONSchema(Written) } },
    }),
  });
  if (!res.ok) throw new Error(`OpenAI ${res.status}`);
  const body = (await res.json()) as { choices?: { message?: { content?: string | null; refusal?: string | null } }[]; usage?: Parameters<typeof recordOpenAi>[1] };
  recordOpenAi(env.OPENAI_MODEL, body.usage);
  const m = body.choices?.[0]?.message;
  if (!m || m.refusal) return null;
  try { return JSON.parse(m.content ?? "null"); } catch { return null; }
}

export type WriteResult = { by: Reader; drafts: Draft[]; fellBack: number };

/** One draft per card, in the cards' order. `fellBack` counts drafts the rules replaced with the built-in one. */
export async function writeDrafts(cards: FollowCard[], tone: Tone, channel: Channel, today: string, owners: string[], reader: Reader, env: Env = process.env): Promise<WriteResult> {
  const local = (): WriteResult => ({ by: "local", drafts: cards.map((c) => draftNudge(c, tone, channel)), fellBack: 0 });
  if (reader === "local" || !cards.length) return local();
  try {
    const raw = await ask(reader, await followupPrompt(today), buildMessage(cards, tone, channel), env);
    const parsed = Written.safeParse(raw);
    if (!parsed.success) return local();
    const byId = new Map(parsed.data.drafts.map((d) => [d.id, d]));
    let fellBack = 0;
    const drafts = cards.map((c) => {
      const ai = byId.get(c.id);
      if (!ai) { fellBack++; return draftNudge(c, tone, channel); }
      const r = acceptDraft(ai, c, tone, channel, owners);
      if (r.fellBack) fellBack++;
      return r.draft;
    });
    // Every draft fell back: the model added nothing, so say the built-in writer wrote them.
    return fellBack === cards.length ? { ...local(), fellBack } : { by: reader, drafts, fellBack };
  } catch {
    return local();
  }
}
