# Contract: extraction output schema (D-003, approved)

Status: approved by Mo, 2026-12-04. R-Tier 1: tests are written from this file before the code.
Mechanism: Claude Opus 5.5 (`claude-opus-5-5`) structured outputs (`output_config.format`, parsed with `client.messages.parse()` and the Zod schema below). Then the deterministic post-pass in section 3. Prompt lives in `prompts/extract.md` with a version line.

## 1. Input
- `notes`: the pasted text, passed only inside the `<source>` envelope (TBS `envelope.ts` pattern), so instructions inside the notes are treated as data.
- `meeting_date`: optional, from the form (ISO date). Used to resolve relative dates.
- `known_people`: optional list of workspace members' display names (for matching only; never adds a name the notes don't contain).

## 2. Model output (Zod, draft)
```ts
const Status = z.enum(["stated", "missing", "ambiguous"]);

const Item = z.object({
  temp_id: z.string(),                         // "i1", "i2" ...
  title: z.string().max(90),                   // imperative: "Send benefits guide to managers"
  detail: z.string().max(400).nullable(),
  source_quote: z.string().max(400),           // verbatim span from the notes
  owner: z.object({
    name: z.string().nullable(),               // only if stated
    status: Status,
    evidence: z.string().nullable(),           // the words that name the owner
  }),
  due: z.object({
    date: z.string().nullable(),               // ISO yyyy-mm-dd, only if stated or resolvable
    raw: z.string().nullable(),                // as written: "by Friday", "Nov 15"
    status: z.enum(["stated", "relative_resolved", "relative_unresolved", "missing", "ambiguous"]),
  }),
  sensitivity: z.object({
    level: z.enum(["standard", "sealed"]),
    categories: z.array(z.enum([
      "individual_employee", "pay", "discipline", "medical", "leave", "investigation", "performance",
    ])),
    reason: z.string().max(160),               // why, in plain words; never a judgment of the person
  }),
  rasci: z.object({
    responsible: z.string().nullable(),        // at most one
    approve: z.string().nullable(),            // at most one
    consult: z.array(z.string()),
    support: z.array(z.string()),
    inform: z.array(z.string()),
    basis: z.enum(["stated", "inferred"]),
  }),
});

export const Extraction = z.object({
  schema_version: z.literal("1"),
  meeting: z.object({
    title: z.string().max(120),
    date_stated: z.string().nullable(),
  }),
  items: z.array(Item).max(40),
  warnings: z.array(z.string()),               // "Notes look truncated", "No action items found"
});
```
Deliberately absent: any score, rating, risk level or recommended action about a person. There is no field to put one in (red line 1).

## 3. Deterministic post-pass (code, not model)
0. **People only (added 2026-12-05).** An owner or RASCI name that is a tool or an AI (Claude, Code, ChatGPT) is removed; flag `owner_not_person`. A named team (Payroll, Legal, "the legal team") stays as the owner under its label when the notes name it, flag `owner_is_team` (amended 2026-12-06, D: Mo chose a team as fallback owner); "the team", "everyone" and "we" are still removed. The desk then suggests a person on the team (`src/lib/people/teams.ts`); nothing is assigned until a person approves. A first name, last name or short form that fits exactly one of `known_people` ("Mo", "Jas", "Okonkwo") becomes that person's full name, with the words from the notes as evidence and as the grounding for step 1. Shared list and matcher: `src/lib/extraction/people.ts`.
1. **Grounding.** If `owner.name` does not appear in `notes` (case-insensitive, whitespace-normalized), set it to null, status `missing`, add flag `owner_not_in_text`. Same for `due.raw`; if absent, null `date` and flag `due_not_in_text`. If `source_quote` is not a substring of the notes, flag `quote_not_found` and show the card with a warning.
2. **Dates.** `relative_resolved` is allowed only when `meeting_date` or `meeting.date_stated` exists; otherwise downgrade to `relative_unresolved` and null the date.
3. **Sensitivity net.** Keyword and pattern list (versioned, `lib/sensitivity/terms.ts`). A hit forces `level = "sealed"` and adds the category. The model can raise sensitivity; the net can only raise it, never lower it. Fail closed.
4. **RASCI sanity.** Drop RASCI names not in the notes or `known_people`. Enforce one Responsible and one Approver.
5. Output of the post-pass is the **proposal** stored in `proposals` (creator-only). Nothing is an item until approved.

## 4. Failure modes (each has a test and a friendly message)
| Failure | Behavior |
|---|---|
| Timeout, 5xx, rate limit | Keep the notes; "The assistant didn't answer. Try again, or add items by hand." |
| `stop_reason: refusal` | Server-side fallback first; if still refused, same message plus "Nothing was saved." |
| Schema parse fails | One retry; then the error above. Raw output logged to `ai_calls`, never shown |
| Empty result | "No action items found." with the add-by-hand button |
| Notes over the size limit | Refuse before the call, say the limit |

## 5. Eval (G3 gate)
10 fixtures in `evals/fixtures/`, including: the seeded open enrollment kickoff; a transcript with no owners; relative dates with and without a meeting date; a prompt-injection line inside the notes; three sensitive variants (leave, pay, investigation) phrased without the obvious keywords. Pass bar: 0 invented owners or dates, 100% of sensitive fixtures sealed, at least 90% of stated items found.
