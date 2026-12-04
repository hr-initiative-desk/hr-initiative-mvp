# Handoff

Tags: project: hrid · build_type: micro
History below is append-only. Newest entry at the bottom.

## Reserved decision ids
D-004 to D-020 are reserved for the main build thread. Runs G0 and later record new decisions in `docs/DECISIONS.md` only with ids from that range, assigned by the main thread.

## Current state
- Branch: `claude/g0-scaffold` (draft PR against `main`).
- Next run: G1 Mockup (one full-flow HTML mockup Artifact, Deus Labs system) per `docs/PLAN.md` section 3.

## History

### 2026-12-04, G0 scaffold
- Done: Next.js shell, tokens, fonts, gates, CI workflow, docs set.
- Run locally: `npm install`, `npm run dev`, `npm run verify`.
- Not done on purpose: Supabase project, Vercel project and preview URL (need Mo), any schema, RLS, prompt or AI code.
- Look at first: `src/app/globals.css` (tokens), `src/app/page.tsx` (shell), `src/ui/copy.ts` (all strings).
