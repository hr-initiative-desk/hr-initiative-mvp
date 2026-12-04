# HR Initiative Desk: core build handoff (Fri Dec 4, evening ET)

For the next build thread. Read this, then `CONTRIBUTING.md`, `docs/DESIGN.md` and `CLAUDE.md`. Deadline: submit by **Sun Dec 6, 9:30 AM ET** (hard close 10 AM). Mohales is away Friday, builds all Saturday, freezes and records Saturday night.

## 1. What is merged and live

Live: https://hr-initiative-mvp.vercel.app/ (production deploys from `main`).

| PR | What |
|---|---|
| 4 to 10 | Convex + Clerk + LiveKit groundwork, OpenAI second reader, safe retries and races (R11 to R15), AI fallback chain and reader dropdown, room notes-only mode with send to desk, Vercel docs |
| 11 | Time-of-day greeting by first name ("Good evening, Mohales") |
| 12 | Desk review: fill blanks, approve all, history, simulated outage, add by hand |
| 13 | Demo desk: "Load the demo desk", guest `/?demo=1`, owner-only `demo:resetDesk` (archives, never deletes) |
| 14 | App frame and component kit from the Version 3 mockup (AppShell, DeskProvider, pages Today, Intake, Work, People) |
| 15 | Monday brief from shareable items only (R6) |
| 16 | Room restyled in the kit, `npm run e2e:live` |
| 17 | Settings and admin: demo desk, team roles, AI and privacy |
| 18 | Brief: no double punctuation |

Draft PR 3 (mockups) stays open on purpose. The live e2e passed 60 of 60 at 1280 px and 390 px against production.

What a guest sees today: Today (greeting, waiting for you, board at a glance, Monday brief, needs a person), Intake (paste notes, read, review proposals, approve), Work (lanes, seal, share, history with Undo), People (who carries what as counts, sealed work, "view as a colleague"), Live room (typed notes, send to desk), Settings.

## 2. Design system and component kit

- Design target for every PR: Mockup Version 3 (https://astral-monsoon-e6sc.here.now/, source `mockup/hr-desk.html` on branch `claude/g1-mockup`).
- Tokens: `src/app/globals.css` (light and dark; surface, raised, stone, ink, laurel, porphyry, warn, ok, danger, workstream tints `w-*`, two shadow steps). Cinzel headings, Source Sans 3 body.
- Kit: `src/ui/kit/index.tsx`: PageHeader, Panel (`tone="sealed"`), Chip, FunctionChip, Button (primary, quiet, icon, ghost), Field, Rows/Row, Quote, Stat, Empty, Progress. Formatting helpers in `src/ui/format.ts`.
- Shell: `src/components/shell/AppShell.tsx` (ink side rail, top bar under 1024 px). State: `src/components/desk/DeskProvider.tsx` (`useDesk()`), live provider in `Providers.tsx`.
- Ownership split: the core thread owned the shell, DeskProvider and kit; the demo-data thread owned demo data and `/settings`.
- Mohales's design rules (hard): no one-sided colored bars or underlines; selection is a soft fill inside a full hairline; focus is a 2 px ring; 12 px cards, 8 px controls, 2 px status chips (no pills); Lucide icons at 18 px, never emoji; no gradients, glass, eyebrow labels or decorative heroes; motion under 1 s and off under reduced motion; group pages by the job. Check 390 px, 1280 px and a 27 inch screen.
- All UI strings live in `src/ui/copy.ts`. No em or en dashes anywhere (`npm run check:dashes` enforces it).

## 3. Backend state (public values only)

- Convex production deployment: `brazen-malamute-98`. Functions in `convex/` (`desk.ts`, `admin.ts`, `demo.ts`, `schema.ts`). The sealed lane is enforced in every query from the Clerk identity (Convex has no RLS). Cloud threads cannot push Convex functions (no deploy key in the container); the Vercel production build pushes them, or `npx convex dev` on Mohales's machine.
- Clerk: development instance. Sign-in works for Mohales (verified by him Dec 4).
- Vercel project `hr-initiative-mvp` on Mohales's account. Env names in use: `NEXT_PUBLIC_CONVEX_URL`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `CLERK_JWT_ISSUER_DOMAIN`, `CONVEX_DEPLOY_KEY`, optional `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `OPENAI_MODEL`, `AI_PROVIDER`, `NEXT_PUBLIC_LIVEKIT_URL` (+ LiveKit key and secret), rate limits `EXTRACT_PER_MINUTE`, `GUEST_EXTRACT_PER_HOUR`, `GUEST_EXTRACT_PER_DAY`. Never request, print or commit values.
- AI: `src/lib/ai/` chain (Claude default, OpenAI as a switch, built-in local reader as the fallback). Fallback never reroutes notes to a paid vendor the user did not pick; refusals are final. Prompt file: `prompts/extract.md` (bump its version line on change). Route: `src/app/api/extract`, supports `simulate: "outage"` for the demo.

## 4. Known issues and open flags (all wait on Mohales)

1. **CONVEX_DEPLOY_KEY scope**: it is exposed to Preview builds, so every PR's Vercel preview fails. Fix: scope it to Production only. Production is fine; the GitHub Action `verify` is the real gate.
2. **Clerk open sign-up** is still on. Turn it off (or restrict) before the link goes to judges.
3. **ANTHROPIC_API_KEY** not in Vercel yet, so the readers list only shows the built-in reader. Spend is approved; Mohales adds the key himself.
4. **LiveKit keys** arrive Saturday. Until then the room runs notes-only.
5. **Branch protection** ("only Mo merges") awaits his yes.
6. NOT RUN so far: a signed-in walk of the new frame on live; owner flows in Settings live; Codex adversarial review (Codex CLI is not installed in cloud containers).

## 5. How to check work

```
npm ci
npm run verify            # typecheck, lint, dash check, vitest (CI runs the same)
npm run build
npm run e2e:live          # Playwright, must-have flow at 1280 and 390 px against production
npm run e2e:live -- <url> # same against another URL
```

Playwright and Chromium are preinstalled in cloud containers; do not run `playwright install`. After a merge, wait for the production deploy and rerun `npm run e2e:live`. Vercel preview failures are expected until flag 1 is fixed.

## 6. Merge rules

- Standing permission (Mohales, Dec 4 6:33 PM ET): threads merge their own PRs without waiting once `verify` is green and review is done (a fresh-context reviewer subagent; adversarial review where it matters, Codex NOT RUN in cloud). Be cautious with anything touching the sealed lane, auth or AI envelope.
- Small PRs off `main`, one goal each, a row in `docs/BUILD_LOG.md`, walls in `docs/build-lessons.md`.
- **No Claude co-author**: no `Co-Authored-By` lines and no "Generated with Claude Code" footers in commits or PR bodies. Mohales is the only author. Squash merge with an explicit commit message.
- Still needs Mohales: spending, secrets, deleting data, scope changes, force-push, the first public share.
- Do not merge another thread's PR whose merge was held for Mohales.
- Fictional data only. Never score or rank an individual employee.

## 7. Next phase, in priority order (through Sun 9:30 AM ET)

1. **Real Claude reading** (once the key lands): run the extract evals against the real provider, check grounding and the sensitivity net on 5 to 8 fictional notes, confirm the reader dropdown and outage fallback on live. Record results in the build log.
2. **Demo path hardening**: one guest run from `/?demo=1` through paste, read, approve, seal, share, undo, brief with zero dead ends. Add any missing empty states. Rerun `e2e:live`.
3. **Room and LiveKit** (Saturday, keys): token route `src/app/api/livekit/token` exists; wire join, mute, consent banner, per-person attribution, send to desk. Keep notes-only as the fallback.
4. **Monday brief polish**: grouping and counts that match the mockup, copy pass, copy-to-clipboard check on mobile.
5. **Mobile and accessibility**: 390 px pass on every page, keyboard path, focus rings, contrast in dark mode, reduced motion. Run `impeccable` or `design:accessibility-review` style checks; report NOT RUN where tools are missing.
6. **Mockup parity extras** (only if time): due radar, accountability web (counts only, never scores), top three this week, Ask the desk (needs the AI key; never reads sealed items).
7. **Evals**: a small fixed set in the repo, runnable on demand, plus the sealed-lane proof (colleague view sees no sealed ids).
8. **Demo script and Loom support**: a 5 minute script that follows the guest path; a reset step before recording (`demo:resetDesk`).
9. **Backup fallbacks**: built-in reader if AI fails, typed notes if the room fails, a pinned known-good deploy to roll back to in Vercel, screenshots of each station in `/mnt/project-files/hrid-build/` in case the live link misbehaves during judging.
10. **Freeze**: Saturday night, nothing but fixes after; submit Sunday by 9:30 AM ET with the open-access live link.

## 8. Where things are

- Plan and contracts: `docs/PLAN.md`, `docs/contracts/`, decisions in `docs/DECISIONS.md`.
- Earlier handoff: `docs/handoffs/HRID_G2Groundwork_ChatHandoff_Summary_261204_MED.md`.
- Vercel steps: `docs/VERCEL_SETUP.md`.
- Team brief, PRD and judging scorecard are private artifacts listed in project memory (`hrid-hackathon-plan`).
- Screenshots of live pages: `/mnt/project-files/hrid-build/`.
