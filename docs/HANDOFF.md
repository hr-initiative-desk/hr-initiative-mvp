# Handoff

Tags: project: hrid · build_type: micro
History below is append-only. Newest entry at the bottom.

## Reserved decision ids
D-004 to D-020 are reserved for the main build thread. Runs G0 and later record new decisions in `docs/DECISIONS.md` only with ids from that range, assigned by the main thread.

## Current state
- Branch: `claude/g1-mockup`, draft PR 3 against `main`, open for Mo's review. G0 (PR 2) is merged.
- Mockup: `mockup/hr-desk.html`, published as the Artifact https://claude.ai/artifact/AKiNiF5y6J5SqKbDR6HAvh (Version 3). Publish updates to that same URL with capabilities `sample` plus `mcp` (Granola: search_meetings, get_meetings; Tactiq: list_recent_meetings, get_meeting).
- Waiting on Mo: feedback on Version 3. Do not start G2 until Mo has reviewed it.
- Blocked: G2 needs the Supabase project. Mo chose HOLD on creating it (it adds spend); ask again before G2.
- Next run after review: G2 per `docs/PLAN.md` section 3.

## History

### 2026-12-04, G0 scaffold
- Done: Next.js shell, tokens, fonts, gates, CI workflow, docs set.
- Run locally: `npm install`, `npm run dev`, `npm run verify`.
- Not done on purpose: Supabase project, Vercel project and preview URL (need Mo), any schema, RLS, prompt or AI code.
- Look at first: `src/app/globals.css` (tokens), `src/app/page.tsx` (shell), `src/ui/copy.ts` (all strings).

### 2026-12-04, G1 to G1c mockup
- Done: one HTML mockup in four pages grouped by job: Today (desk agent, waiting for you, projects, bottlenecks), Intake (file drop, Granola and Tactiq import, paste, due radar, approval queue), Work (top three, board or pressure map, history with undo), People and access (accountability web, sealed work, view as a colleague proof).
- Design bar: Mo rejected the first versions as "AI slop" (colored top bars on cards, pill chips, one page per section, a decorative hero). Follow Talent Brand Studio `docs/DESIGN.md`: no one-sided colored edges anywhere, 2 px chips, 12 px cards, 8 px controls, tint plus full hairline for selection, a gliding lens for segmented controls, no gradients, no glass, no eyebrows, Lucide line icons, motion only for change. Group pages by the job, neither one mega page nor one page per section.
- Checks run: Playwright render at 1280 and 390 px, light and dark, no page errors, scrollWidth equals viewport, a script found no element with a border on fewer than four sides at 2 px or more, colleague view hides sealed items.
- NOT RUN: contrast audit, impeccable detector, a live Granola or Tactiq call from the page (the import is unverified until Mo clicks it once).
- Connector findings for the real build: Granola has a REST API (public-api.granola.ai/v1, Bearer key, Business plan or workspace key); Tactiq has no public REST API, so use its MCP over OAuth (summaries need a Team plan) or a Zapier "transcript ready" trigger into our ingest route. Each plan is spend and needs Mo's yes. Imported meetings must pass the sensitivity net before anything is stored.
- Mockup data lives in localStorage key `hrid-g1c-v1`; imported meetings live only in memory.
- Turns used: about 79 of 900.
