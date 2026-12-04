# Handoff

Tags: project: hrid · build_type: micro
History below is append-only. Newest entry at the bottom.

## Reserved decision ids
D-004 to D-020 are reserved for the main build thread. Runs G0 and later record new decisions in `docs/DECISIONS.md` only with ids from that range, assigned by the main thread.

## Current state
- Branches: `claude/g1-mockup` (mockups, draft PR 3) and `claude/g2-groundwork` (app groundwork, draft PR).
- Next: Mo picks the backend, then a Supabase (or Convex) adapter that passes the same Repo tests, plus RLS tests.

## History

### 2026-12-04, G2 groundwork (no backend)
- Done: everything that does not need a database. `src/lib/envelope.ts`, `src/lib/extraction/*`, `src/lib/sensitivity/*` (terms-v2), `src/lib/data/*` (Repo interface with rules R1 to R10 and a local adapter), `src/lib/ai/*` (runner, Claude provider, built-in reader), `src/app/api/extract/route.ts`, `prompts/extract.md` (extract-v1), and the live desk in `src/components/Desk.tsx`.
- Run: `npm run dev`, open the page, Load sample notes, Read notes. With no `ANTHROPIC_API_KEY` the built-in reader runs. Set the key (and leave `AI_PROVIDER` unset) to use Claude; server-side fallbacks are enabled in the Claude provider.
- Proposed amendment to D-003 (needs an id from the main thread): each item carries `hr_function` (TA, ON, TR, PY, PD, ER, EX, OPS, OFF) so the board and map can group by workstream.
- Backend must carry these review findings (not fixable in the local adapter): the Supabase approval RPC must re-run the sensitivity net and grounding on the server, since `saveProposals` stores what the client sends and `acceptProposal` trusts its sealed flag; accept edits to the title must be re-scanned; `/api/extract` needs auth and a rate limit before a key is set, or anyone can spend it.
- Fixed from the review: whole-word grounding for owners, dates and RASCI names; a date needs grounded raw text and ISO form; meeting date and names outside the envelope are validated and flattened; plural and other word forms in the net; a paraphrased quote seals; zero-width and fullwidth look-alike tags are escaped; request body cap.
- Look at first: `src/lib/data/repo.ts` (the rules every adapter must keep), `src/lib/review-fixes.test.ts`.

### 2026-12-04, G0 scaffold
- Done: Next.js shell, tokens, fonts, gates, CI workflow, docs set.
- Run locally: `npm install`, `npm run dev`, `npm run verify`.
- Not done on purpose: Supabase project, Vercel project and preview URL (need Mo), any schema, RLS, prompt or AI code.
- Look at first: `src/app/globals.css` (tokens), `src/app/page.tsx` (shell), `src/ui/copy.ts` (all strings).
