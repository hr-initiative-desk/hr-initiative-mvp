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
