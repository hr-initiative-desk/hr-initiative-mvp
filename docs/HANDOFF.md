# Handoff

Tags: project: hrid · build_type: micro
History below is append-only. Newest entry at the bottom.

## Reserved decision ids
D-004 to D-020 are reserved for the main build thread. Runs G0 and later record new decisions in `docs/DECISIONS.md` only with ids from that range, assigned by the main thread.

## Current state
- Branches: `claude/g1-mockup` (mockups, draft PR 3), `claude/g2-groundwork` (PR 4), `claude/g3-convex` (Convex, Clerk, LiveKit; stacked on PR 4).
- Next: Mo creates the Convex, Clerk and LiveKit projects and sets the keys (list in the G3 entry), then a Vercel preview and a signed-in two-person check.

## History

### 2026-12-04, G3 Convex, Clerk and LiveKit
- Done: `convex/` (schema, `desk.ts` with every function, `lib/access.ts` sealed-lane helpers), `src/lib/data/convex.ts` adapter, `src/lib/data/contract.ts` (R1 to R10 shared by both adapters), Clerk sign-in, `LiveDesk` (signed in: shared Convex desk; signed out: guest demo on browser storage, so judges never meet a sign-in), LiveKit token route and `/room`.
- Guest path: `/api/extract` never asks for sign-in; signed-out users get the free built-in reader, Claude runs only for signed-in users inside a rate limit.
- Review (fresh context): no high findings. Fixed with tests first: display names only from the verified Clerk claim; caps on free text, ISO due dates, owner name scanned by the net; LiveKit room picked by the server (`desk:roomAccess`), members only.
- Known gaps: the rate limit is per server instance (use a shared store or a spend cap before a key goes live); restrict Clerk sign-up or the demo workspace is open to any account; invites cannot be revoked; live masking in the room is display only.
- Keys: Convex `CONVEX_DEPLOYMENT`, `NEXT_PUBLIC_CONVEX_URL`, and `CLERK_JWT_ISSUER_DOMAIN` in the Convex dashboard; Clerk `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, JWT template named `convex` (keep the `name` claim); LiveKit `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `NEXT_PUBLIC_LIVEKIT_URL`; Anthropic `ANTHROPIC_API_KEY` only after Mo approves spend.
- NOT RUN: anything against real Clerk, Convex cloud or LiveKit (no keys yet); Vercel preview; Claude against the real API.
- Look at first: `convex/desk.ts` header (C1 to C7), `convex/desk.test.ts`.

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
