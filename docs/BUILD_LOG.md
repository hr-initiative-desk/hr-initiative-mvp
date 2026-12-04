# Build log: HR Initiative Desk

Tags: project: hrid · build_type: micro · mode: Fast
Append-only. One row per /goal run or planning session. Turns and hours are real counts, so the post-build retro and the harness packaging have evidence.

Turn cap: 150 turns or 3 hours per run; 900 turns for G0 to G6 (see `docs/PLAN.md` section 5).

| Date | Run | Branch / PR | Model | Turns | Hours | Result | NOT RUN | Walls (build-lessons ids) |
|---|---|---|---|---|---|---|---|---|
| 2026-12-04 | P0 Planning | (repo pending) | Opus 5.5 | about 15 | 0.5 | Plan, contracts, decisions D-001 to D-003 proposed | All code (Plan Mode) | Repo creation is blocked from a cloud thread; Mo creates the empty repo |
| 2026-12-04 | G0 Scaffold | claude/g0-scaffold (draft PR) | Sonnet 5.5 | 24 | 0.3 | Next.js shell, Deus Labs tokens, gates, CI, docs set; `npm run verify` green, build green | Supabase link, Vercel preview (no projects created by design); Playwright e2e (none yet); 1280 px layout not visually reviewed (390 px checked by headless Chrome screenshot) | BL-001 |

## Running totals
- Turns used: about 39 of 900
- Must-have flow green twice in a row: not yet
| 2026-12-04 | G2 Groundwork (no backend) | claude/g2-groundwork (draft PR) | Opus 5.5 | about 40 | 1.5 | Tier 1 modules tests first by a Test Author subagent (envelope, schema, grounding post-pass, sensitivity net, local data layer with sealed rules R1 to R10); extraction runner with Claude and a built-in reader; `/api/extract`; fresh-context review, 8 findings, 6 fixed with regression tests watched to fail; live desk on browser storage (paste, review, approve or reject, board lanes, sealed lane, Viewing as, share and accept, undo); 161 tests, verify and build green; headless check at 1280 and 390 px, no page errors, no horizontal scroll | Claude provider against the real API (no paid key spend without Mo); Supabase adapter and RLS tests; Vercel preview; dark mode screenshot; contrast audit | BL-002 |
| 2026-12-04 | G3 Convex, Clerk, LiveKit | claude/g3-convex (draft PR) | Opus 5.5 | about 45 | 1.5 | Tests first by a Test Author subagent (shared contract on both adapters plus C1 to C7, 55 failing then green); Convex functions with server-side sealed lane, net re-run and title and owner re-scan; Clerk sign-in; guest demo with no sign-in wall; LiveKit token gated on workspace membership; fresh-context review, 0 high, 3 medium fixed with tests first; 223 tests, verify green; build green in demo and backend mode; guest path checked in a browser at 390 px (Sam sees 1 sealed, Dana 0, no page errors) | Real Clerk, Convex cloud and LiveKit (no keys); Vercel preview; two-person signed-in check; Claude live | none new |
| 2026-12-04 | G4 Hardening | PRs 6 to 9 (merged) | Opus 5.5 (Test Author and Reviewer subagents on Opus) | about 70 | 1.5 | Merged PR 4 and 5; OpenAI reader; R11 to R15 safe retries and races, tests first (47 failing first), fresh review 0 high and 2 medium fixed; AI fallback chain and reader dropdown; room notes-only mode and send to desk; 320 tests, verify and build green; headless checks at 390 and 1280 px, no page errors | Real model calls; LiveKit; Convex cloud; Vercel; Codex review (not installed) | BL-003; BL-002 again |
| 2026-12-04 | Demo desk | claude/project-thread-1ulyfx | Opus 5.5 (Test Author subagent on Opus) | about 30 | 0.5 | convex/demo.ts contract D1 to D4, 23 tests written first by a Test Author subagent and watched to fail; demo loader with a shared suite run on the local and Convex adapters (14 tests); Load the demo desk button and ?demo=1; 372 tests, verify and build green; headless guest check at 390 and 1280 px (no horizontal scroll, Dana sees 0 sealed) | Signed-in reset against Convex cloud; Vercel preview | none new |
