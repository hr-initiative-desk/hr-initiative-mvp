# Changelog

Append-only. Newest at the bottom. Tags: project: hrid · build_type: micro

## G0 scaffold (2026-12-04)
- Next.js App Router, TypeScript, `src/` directory, ESLint, Tailwind.
- Deus Labs design tokens as CSS variables, light and dark, mapped into the Tailwind theme.
- Cinzel and Source Sans 3 through `next/font/google`.
- Shell page "HR Initiative Desk" with a light and dark toggle and three empty regions: Paste notes, Review proposals, Board (with a sealed lane).
- Gates: `npm run verify` runs typecheck, lint, the no-dash check and vitest. GitHub Actions runs it on pull requests.
- Docs set: DESIGN, CHANGELOG, HANDOFF, build-lessons, BUILD_LOG row.
- Not included, by design: database schema, RLS, prompts, AI code, Supabase or Vercel projects.

## Demo desk (2026-12-04)
- "Load the demo desk" fills the board with the fictional open enrollment kickoff: one card in each lane, a sealed card, and two proposals waiting for review. It uses a cached reading that still runs through the real post-pass and the normal Repo methods, so every rule holds. Safe to press twice.
- Guests can open `/?demo=1` to land on a filled desk (for showcase links and recordings).
- Convex `demo:currentDesk` and `demo:resetDesk` (owner only, `expected` id required): reset archives the shared desk and opens a fresh one with the same members. Nothing is deleted. Saving a meeting on an archived desk is Conflict. Signed-in desks follow the new desk within 15 seconds.
- Fresh review: 0 high; fixed M1 (expected now required), M2 (no full scan: a generation counter), M3 (archived desk refuses new meetings), L1 (concurrent loads share one run). Open: M4 `?demo=1` approves the demo cards on load (guest, fictional, hand-written cards, not AI output) needs Mo's call; L3 `myInvites` still lists old-desk invites after a reset.
