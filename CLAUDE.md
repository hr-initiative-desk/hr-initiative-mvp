# HR Initiative Desk

Micro build for a 48-hour hackathon (Task Management App track). Next.js on Vercel, Supabase (RLS, anonymous auth), Anthropic API. Plan: `docs/PLAN.md`. Contracts in `docs/contracts/` are binding once Mo approves them.
Mode: Fast. Build type: Micro. Tags: project: hrid.

## Laws (gates enforce these)
- Every table: RLS on, explicit GRANTs. Sealed items readable only through `can_read_item`.
- Meeting notes and proposals are creator-only.
- Nothing reaches `items` without a human approval RPC. Every change writes `item_events`; undo is a new event.
- AI summaries read only `board_shareable`. No sealed id may appear in `ai_calls` for a summary.
- No field anywhere scores or recommends action on an individual employee.
- Notes go to the model only inside the `<source>` envelope. All AI output passes its Zod schema and the grounding pass before it's stored or shown.
- Only server routes hold secrets. Prompts are files with a version line.
- No em or en dashes in UI strings, docs or commits. UI strings live in `src/ui/copy.ts`.

## Rigor
R-Tier 1 (RLS, RPCs, envelope, schema, grounding, sensitivity net): tests first by a Test Author subagent, watched to fail, then a fresh-context Reviewer. R-Tier 2: build, preview, phone width, merge. Report anything not run as NOT RUN.

## Runs
Each `/goal` run: 150 turns or 3 hours max, one branch, one PR, a row in `docs/BUILD_LOG.md`. Walls go to `docs/build-lessons.md` in the same PR.
