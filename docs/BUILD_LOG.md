# Build log: HR Initiative Desk

Tags: project: hrid · build_type: micro · mode: Fast
Append-only. One row per /goal run or planning session. Turns and hours are real counts, so the post-build retro and the harness packaging have evidence.

Turn cap: 150 turns or 3 hours per run; 900 turns for G0 to G6 (see `docs/PLAN.md` section 5).

| Date | Run | Branch / PR | Model | Turns | Hours | Result | NOT RUN | Walls (build-lessons ids) |
|---|---|---|---|---|---|---|---|---|
| 2026-12-04 | P0 Planning | (repo pending) | Opus 5.5 | about 15 | 0.5 | Plan, contracts, decisions D-001 to D-003 proposed | All code (Plan Mode) | Repo creation is blocked from a cloud thread; Mo creates the empty repo |
| 2026-12-04 | G0 Scaffold | claude/g0-scaffold (draft PR) | Sonnet 5.5 | 24 | 0.3 | Next.js shell, Deus Labs tokens, gates, CI, docs set; `npm run verify` green, build green | Supabase link, Vercel preview (no projects created by design); Playwright e2e (none yet); 1280 px layout not visually reviewed (390 px checked by headless Chrome screenshot) | BL-001 |
| 2026-12-04 | G1 Mockup (glorious pass) | claude/g1-mockup | Opus 5.5 | 12 | 0.4 | Clickable HTML mockup `mockup/hr-desk.html` published as an Artifact: intake radar, approvals with grounded quotes, initiative map, top three podium, accountability web, sealed vault with live View as colleague, board, undo ledger; localStorage persistence | Real extraction, Supabase persistence (mockup only); contrast audit; impeccable critique | none |

## Running totals
- Turns used: about 51 of 900
- Must-have flow green twice in a row: not yet
