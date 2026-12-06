# Handoff

Tags: project: hrid · build_type: micro
History below is append-only. Newest entry at the bottom.

## Reserved decision ids
D-004 to D-020 are reserved for the main build thread. Runs G0 and later record new decisions in `docs/DECISIONS.md` only with ids from that range, assigned by the main thread.

## Product docs
The team brief and the PRD v2.1 live in `docs/product/` (open the HTML files in a browser).

## Current state
Updated Sat Dec 5, 2026, 9 AM ET (corrected after the PR 36 refresh).
- Live: https://hr-initiative-mvp.vercel.app/ (production deploys from `main`). Latest on `main`: PR 33, "Room: mute pauses dictation, one listener, clear state colors".
- Merged since the Dec 4 evening handoff (details in `docs/CHANGELOG.md`): five demo projects (R16), Ask the desk and Top three, accountability web, card drawer and due radar, pressure map, guided tour and welcome banner, accessibility sweep (0 violations in 36 scans), Loom demo script, room updates. Draft PR 3 (mockups) stays open on purpose.
- Tests: 483 passing on `main` (Dec 5, 9 AM ET); `npm run verify` green.
- Still NOT RUN: real Claude or OpenAI reading on live, a signed-in two person walk on live, Codex review. LiveKit is live and Mo checked the signed-in room; real Google dictation is not testable headless.
- Done by Mo: Clerk is invite-only, `CONVEX_DEPLOY_KEY` is scoped to Production, OpenAI is the live reader (`OPENAI_API_KEY`, `OPENAI_MODEL`), LiveKit keys are in Vercel. No `ANTHROPIC_API_KEY` is needed.
- Branch protection on `main`: approved by Mo Dec 5; being set up.
- Next (team PR plan, Sat Dec 5): README for judges; eval fixtures in `evals/fixtures/`; an eval runner; the real Claude check; the signed-in check; the LiveKit room with notes-only as the fallback; review leftovers (`myInvites` after a reset, M4); this update. All PRs merged by about 8 PM; freeze Saturday night; submit Sun Dec 6, 9:30 AM ET.
- Mockup: `mockup/hr-desk.html` (Version 3) and `mockup/room-preview.html` are kept in the repo for reference (PR 3). The live app is the build; the mockup is the design target and is not loaded by it.

## History

### 2026-12-04, G3 Convex, Clerk and LiveKit
- Done: `convex/` (schema, `desk.ts` with every function, `lib/access.ts` sealed-lane helpers), `src/lib/data/convex.ts` adapter, `src/lib/data/contract.ts` (R1 to R10 shared by both adapters), Clerk sign-in, `LiveDesk` (signed in: shared Convex desk; signed out: guest demo on browser storage, so judges never meet a sign-in), LiveKit token route and `/room`.
- Guest path: `/api/extract` never asks for sign-in; signed-out users get the free built-in reader, Claude runs only for signed-in users inside a rate limit.
- Review (fresh context): no high findings. Fixed with tests first: display names only from the verified Clerk claim; caps on free text, ISO due dates, owner name scanned by the net; LiveKit room picked by the server (`desk:roomAccess`), members only.
- Known gaps: the rate limit is per server instance (use a shared store or a spend cap before a key goes live); restrict Clerk sign-up or the demo workspace is open to any account; invites cannot be revoked; live masking in the room is display only.
- Keys: Convex `CONVEX_DEPLOYMENT`, `NEXT_PUBLIC_CONVEX_URL`, and `CLERK_JWT_ISSUER_DOMAIN` in the Convex dashboard; Clerk `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, JWT template named `convex` (keep the `name`, `email` and `email_verified` claims: invites need the email to bind a link to its person); LiveKit `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `NEXT_PUBLIC_LIVEKIT_URL`; Anthropic `ANTHROPIC_API_KEY` only after Mo approves spend.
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

### 2026-12-04, G4 hardening (PRs 6 to 9)
- Done: OpenAI as a second reader (signed-in only); R11 to R15 and C8 (idempotent submits by clientKey, one reading per meeting, retried approvals return the first item, no-op changes write nothing, Conflict on stale moves and undos); AI fallback chain (retry once, built-in reader, breaker retests after 60 s, refusals final, no cross-vendor reroute); reader dropdown; room notes-only mode with typed lines and "Send notes to the desk".
- Rigor: R11 to R15 tests first by a Test Author subagent (71 new, 47 failing first), fresh-context review (0 high, 2 medium fixed). 320 tests.
- Found and fixed: `GET /api/extract` was prerendered at build time under `cacheComponents`, so new keys were invisible until a rebuild.
- NOT RUN: real Claude or OpenAI calls, LiveKit, Convex cloud (functions are pushed by `npx convex dev` locally or by the Vercel build), Codex adversarial review (not installed in the cloud environment).
- Look at first: `src/lib/data/repo.ts` (R11 to R15), `src/lib/ai/chain.ts`, `src/lib/room/transcript.ts`.

### 2026-12-04, intro video (PR 29)
- Done: an 81 second narrated intro (`media/hr-initiative-desk-intro.mp4`) and everything needed to remake it: `docs/VIDEO.md` (purpose, rules, scenes, decisions, backlog), `prompts/video.md` (video-v1), `media/video/scenes.json` (all wording and timing) and the build scripts behind `npm run video:build`.
- Run: `npm run dev`, then `npm run video:build`. Output goes to `media/video/.work/intro.mp4`, which git ignores.
- NOT RUN: a teammate rebuilding it on another machine; the audio has only been checked by measurement, so a person should watch it with sound.
- Look at first: `docs/VIDEO.md`.

### 2026-12-04, G1 to G1c mockup
- Done: one HTML mockup in four pages grouped by job: Today (desk agent, waiting for you, projects, bottlenecks), Intake (file drop, Granola and Tactiq import, paste, due radar, approval queue), Work (top three, board or pressure map, history with undo), People and access (accountability web, sealed work, view as a colleague proof).
- Design bar: Mo rejected the first versions as "AI slop" (colored top bars on cards, pill chips, one page per section, a decorative hero). Follow Talent Brand Studio `docs/DESIGN.md`: no one-sided colored edges anywhere, 2 px chips, 12 px cards, 8 px controls, tint plus full hairline for selection, a gliding lens for segmented controls, no gradients, no glass, no eyebrows, Lucide line icons, motion only for change. Group pages by the job, neither one mega page nor one page per section.
- Checks run: Playwright render at 1280 and 390 px, light and dark, no page errors, scrollWidth equals viewport, a script found no element with a border on fewer than four sides at 2 px or more, colleague view hides sealed items.
- NOT RUN: contrast audit, impeccable detector, a live Granola or Tactiq call from the page (the import is unverified until Mo clicks it once).
- Connector findings for the real build: Granola has a REST API (public-api.granola.ai/v1, Bearer key, Business plan or workspace key); Tactiq has no public REST API, so use its MCP over OAuth (summaries need a Team plan) or a Zapier "transcript ready" trigger into our ingest route. Each plan is spend and needs Mo's yes. Imported meetings must pass the sensitivity net before anything is stored.
- Mockup data lives in localStorage key `hrid-g1c-v1`; imported meetings live only in memory.
- Turns used: about 79 of 900.
