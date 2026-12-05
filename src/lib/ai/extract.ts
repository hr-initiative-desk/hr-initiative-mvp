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

const ISO = /^\d{4}-\d{2}-\d{2}$/;
/** Names travel outside the envelope, so they are flattened to one short line each. */
// Letters, spaces and . ' - only: no commas (the list is comma separated), no quotes or markup, so a typed "name" cannot carry a sentence.
const cleanName = (n: string) => n.normalize("NFKC").replace(/[^\p{L}\p{M} .'-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60);

export function buildUserMessage(input: ExtractInput): string {
  const date = input.meetingDate && ISO.test(input.meetingDate) ? input.meetingDate : null;
  const people = (input.knownPeople ?? []).map(cleanName).filter(Boolean).slice(0, 200);
  const lines = [
    date ? `Meeting date: ${date}` : "Meeting date: not given",
    people.length ? `People on this desk (match owners to these names): ${people.join(", ")}` : "",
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
