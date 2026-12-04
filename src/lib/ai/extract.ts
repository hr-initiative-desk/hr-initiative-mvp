// Extraction runner: envelope, model call through a provider, Zod gate, one retry, post-pass. Backend and provider agnostic.
import { wrapSource, MAX_NOTES_CHARS } from "@/lib/envelope";
import { Extraction, type ExtractionT } from "@/lib/extraction/schema";
import { postPass, type Proposal } from "@/lib/extraction/postpass";
import { copy } from "@/ui/copy";

export type ExtractInput = { notes: string; meetingDate?: string | null; knownPeople?: string[] };
export type ProviderReply = { stop: "ok" | "refusal"; output: unknown };
/** A provider sends the system prompt and user message to a model and returns its raw structured output. */
export type Provider = (system: string, user: string) => Promise<ProviderReply>;

export type ExtractFailure = { ok: false; code: "too_long" | "no_answer" | "refused" | "invalid" | "empty"; message: string };
export type ExtractSuccess = { ok: true; meeting: ExtractionT["meeting"]; proposals: Proposal[]; warnings: string[] };
export type ExtractResult = ExtractSuccess | ExtractFailure;

const fail = (code: ExtractFailure["code"], message: string): ExtractFailure => ({ ok: false, code, message });

export function buildUserMessage(input: ExtractInput): string {
  const lines = [
    input.meetingDate ? `Meeting date: ${input.meetingDate}` : "Meeting date: not given",
    input.knownPeople?.length ? `Workspace members (for matching names only): ${input.knownPeople.join(", ")}` : "",
    wrapSource(input.notes, { label: "meeting notes" }),
  ];
  return lines.filter(Boolean).join("\n\n");
}

export async function runExtraction(input: ExtractInput, provider: Provider, systemPrompt: string): Promise<ExtractResult> {
  if (input.notes.length > MAX_NOTES_CHARS) return fail("too_long", copy.ai.tooLong(MAX_NOTES_CHARS));
  if (!input.notes.trim()) return fail("empty", copy.ai.empty);
  const user = buildUserMessage(input);
  for (let attempt = 0; attempt < 2; attempt++) {
    let reply: ProviderReply;
    try {
      reply = await provider(systemPrompt, user);
    } catch {
      return fail("no_answer", copy.ai.noAnswer);
    }
    if (reply.stop === "refusal") return fail("refused", `${copy.ai.noAnswer} ${copy.ai.nothingSaved}`);
    const parsed = Extraction.safeParse(reply.output);
    if (!parsed.success) continue; // one retry, then give up
    const proposals = postPass(parsed.data, { notes: input.notes, meetingDate: input.meetingDate ?? null, knownPeople: input.knownPeople });
    if (!proposals.length) return fail("empty", copy.ai.empty);
    return { ok: true, meeting: parsed.data.meeting, proposals, warnings: parsed.data.warnings };
  }
  return fail("invalid", copy.ai.noAnswer);
}
