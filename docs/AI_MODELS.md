# AI models per feature

Which model each AI feature uses, why, and what it costs. Code: `src/lib/ai/models.ts` (defaults and overrides), `src/lib/ai/pricing.ts` (price list). Checked 2026-12-06.

## Audit (what the code did before this change)

| Feature | File | Model before | Effort before | Guard after the model |
|---|---|---|---|---|
| Read notes, meeting sync (extract) | `src/lib/ai/claude.ts` | Opus 5.5 | medium | Zod schema, grounding pass, sensitivity net, eval safety bar |
| Ask the desk agent | `src/lib/agent/run.ts` | Sonnet 5.5 | low | Finish schema, checkFinish, built-in planner |
| Follow-up drafts | `src/lib/followups/ai.ts` | Sonnet 5.5 | not set (Sonnet default is high) | rules.ts per draft, built-in draft |
| Documents | `src/lib/documents/ai.ts` | Sonnet 5.5 | not set (high) | Zod schema, built-in filler |
| Tidy with AI (room dictation) | `src/lib/ai/polish.ts` | Sonnet 5.5 | not set (high) | checkPolished word for word, raw lines kept |
| Sprig voice | `src/lib/voice/eleven.ts` | ElevenLabs, no LLM | | |

Before 2026-12-06 Opus was used in one place only: reading notes. That is also the biggest route by volume, so it was most of the bill. When `OPENAI_MODEL` is the reader (D-004), none of these Claude models run.

The Usage and cost screen labelled "Sample data" is the guest demo month (`sampleLog`), not real spend. It now uses these defaults, so the sample matches what the app really calls.

## Defaults now

| Feature | Model | Effort | Why |
|---|---|---|---|
| extract | Sonnet 5.5 | medium | Mo's call (2026-12-06): no Opus for reading. The sensitivity net, grounding pass and sealed-lane rules run in code after the model. Paid eval still to run. |
| agent | Sonnet 5.5 | low | Multi-step tool use; tool_choice stays auto (Sonnet 5.5 and Opus 5.5 reject forced tool choice). |
| followup | Haiku 5.5 | low | Short, rule-checked drafts with a built-in fallback. |
| document | Haiku 5.5 | low | Fills a few fields from one card; schema-checked. |
| polish | Haiku 5.5 | low | Punctuation only, checked word for word. |

Override any one on the server without a code change: `AI_MODEL_EXTRACT`, `AI_MODEL_AGENT`, `AI_MODEL_FOLLOWUP`, `AI_MODEL_DOCUMENT`, `AI_MODEL_POLISH` (Claude ids only; anything else is ignored). Needs a redeploy like any env change. Haiku has no server-side refusal fallback, so the fallback beta is sent only to Opus, Sonnet and Fable.

## Rough cost per call (list prices, typical token sizes from the sample)

| Feature | Tokens in / out | Opus 5.5 | Sonnet 5.5 | Haiku 5.5 |
|---|---|---|---|---|
| Read notes | 7.5K / 2.5K | $0.080 | $0.040 | $0.002 |
| Agent run (about 3 calls) | 15K / 1.6K | $0.092 | $0.046 | $0.002 |
| Follow-up batch | 3.7K / 1.3K | $0.041 | $0.020 | $0.001 |
| Document | 2.5K / 0.6K | $0.022 | $0.011 | $0.0005 |

Thinking tokens bill as output, so setting effort to low on the three small features saves more than the table shows. For one busy desk (about 55 reads, 15 agent runs, 11 follow-up batches, 7 documents a month), reading notes is about 85% of the spend: roughly $4.40 a month on Opus, $2.20 on Sonnet, $0.11 on Haiku.

## Reading notes: paid eval still to run (Sonnet is the default now)

Mo chose Sonnet for reading, so extract is on Sonnet and Opus is not offered anywhere in the picker. Nothing has run the paid eval on it yet (no API key in cloud threads). Run it before relying on it, and try Haiku the same way:

```
EVAL_READER=claude npm run eval
EVAL_READER=claude AI_MODEL_EXTRACT=claude-haiku-5-5 npm run eval
```

A paid reader passes only with 0 safety failures. Haiku is the likeliest to miss a sealed item with no keyword (fixtures 06 to 08).

## Model picker

Settings, AI and rules, "AI models": one dropdown per job (Haiku 5.5 or Sonnet 5.5, with an estimated cost per call). Picks are stored in this browser (`src/lib/ai/modelPrefs.ts`) and sent in the `x-ai-models` header. The server (`src/lib/ai/modelScope.ts`) cleans them against the pickable list, ignores them for guests, and applies them for that request only. Per desk or per account storage is not built; it would need a Convex field.

## OpenAI as an option (no code change needed)

The OpenAI reader already exists (`OPENAI_MODEL`). Standard prices per million tokens, from developers.openai.com/api/docs/pricing on 2026-12-06: GPT-6.2 Sol $2 / $10 (same as Sonnet 5.5), GPT-6.1 Terra $0.50 / $2.50 (five times Haiku 5.5), GPT-6 Luna $0.05 / $0.25 (half of Haiku 5.5). The Terra and Luna rows sat in a table without a tier label. Mo's guess was right: Luna ($0.05 / $0.25) is half of Haiku 5.5 ($0.10 / $0.50), the like-for-like comparison. Terra is the closer match to Sonnet-lite work, not to Haiku. Luna is not wired in as a per-job pick: `OPENAI_MODEL` is one global OpenAI model for every job and the picker is Claude only. Adding Luna per job is a small change but sends HR notes to a second vendor, so it needs Mo's call and a paid eval first. Run `EVAL_READER=openai OPENAI_MODEL=gpt-6-luna npm run eval` first.
