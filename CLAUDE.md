# HR Initiative Desk

Micro build for a 48-hour hackathon (Task Management App track). Next.js on Vercel, Convex (data and live sync), Clerk (sign-in with a guest path), LiveKit, Claude or OpenAI. The plan started on Supabase; see `docs/DECISIONS.md`. Plan: `docs/PLAN.md`. Product brief: `prompts/product.md`. Contracts in `docs/contracts/` are binding once Mo approves them.
Starting fresh (new account or session)? Read `docs/handoffs/HRID_NewAccount_Handoff_261205_EVE.md` first: rules, red lines, design bar, Sprig, voice, env and checks.
Everything agentic (the AI help dial, owner and date reading, task assignment, Desk agent, follow-ups, Sprig, suggested deadlines, MCP server, brief delivery, documents), with where the code is and why each call was made: `docs/AGENTIC.md`.
Mode: Fast. Build type: Micro. Tags: project: hrid.

## Laws (gates enforce these)
- Every table: RLS on, explicit GRANTs. Sealed items readable only through `can_read_item`.
- Meeting notes and proposals are creator-only.
- Nothing reaches `items` except through the approval RPC, pressed by a person or run by the AI help level they chose, as the approval heat map allows (`docs/product/approval-heat-map.md`, D-006). Sealed and one-person work always waits for a person. Every change writes `item_events`; undo is a new event.
- AI summaries read only `board_shareable`. No sealed id may appear in `ai_calls` for a summary.
- No field anywhere scores or recommends action on an individual employee.
- Notes go to the model only inside the `<source>` envelope. All AI output passes its Zod schema and the grounding pass before it's stored or shown.
- Only server routes hold secrets. Prompts are files with a version line.
- No em or en dashes in UI strings, docs or commits. UI strings live in `src/ui/copy.ts`.

## Brand assets
Logo and Sprig (vector and high-resolution transparent PNG) live in `public/brand/`, indexed in `docs/BRAND.md`. Use them as they are for slides, decks and images; never redraw them.

## Prompts
- `prompts/product.md` is the product brief: read it before planning a feature. Part 2 is the original kickoff prompt (trimmed to the product ask); do not rewrite it.
- `prompts/README.md` lists every prompt, what kind it is and who reads it.
- Keep them current in the same PR: a change to scope, features or stack updates Part 1 of `product.md` and bumps its version; a change to extraction or dictation behaviour updates `extract.md` or `polish.md`. A new prompt gets a row in `prompts/README.md`.

## Rigor
R-Tier 1 (RLS, RPCs, envelope, schema, grounding, sensitivity net): tests first by a Test Author subagent, watched to fail, then a fresh-context Reviewer. R-Tier 2: build, preview, phone width, merge. Report anything not run as NOT RUN.

## Runs
Each `/goal` run: 150 turns or 3 hours max, one branch, one PR, a row in `docs/BUILD_LOG.md`. Walls go to `docs/build-lessons.md` in the same PR.
