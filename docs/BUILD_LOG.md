# Build log: HR Initiative Desk

Tags: project: hrid · build_type: micro · mode: Fast
Append-only. One row per /goal run or planning session. Turns and hours are real counts, so the post-build retro and the harness packaging have evidence.

Turn cap: 150 turns or 3 hours per run; 900 turns for G0 to G6 (see `docs/PLAN.md` section 5).

| Date | Run | Branch / PR | Model | Turns | Hours | Result | NOT RUN | Walls (build-lessons ids) |
|---|---|---|---|---|---|---|---|---|
| 2026-12-04 | P0 Planning | (repo pending) | Opus 5.5 | about 15 | 0.5 | Plan, contracts, decisions D-001 to D-003 proposed | All code (Plan Mode) | Repo creation is blocked from a cloud thread; Mo creates the empty repo |
| 2026-12-04 | G0 Scaffold | claude/g0-scaffold (draft PR) | Sonnet 5.5 | 24 | 0.3 | Next.js shell, Deus Labs tokens, gates, CI, docs set; `npm run verify` green, build green | Supabase link, Vercel preview (no projects created by design); Playwright e2e (none yet); 1280 px layout not visually reviewed (390 px checked by headless Chrome screenshot) | BL-001 |
| 2026-12-04 | G1 Mockup (glorious pass) | claude/g1-mockup | Opus 5.5 | 12 | 0.4 | Clickable HTML mockup `mockup/hr-desk.html` published as an Artifact: intake radar, approvals with grounded quotes, initiative map, top three podium, accountability web, sealed vault with live View as colleague, board, undo ledger; localStorage persistence | Real extraction, Supabase persistence (mockup only); contrast audit; impeccable critique | none |
| 2026-12-04 | G1b Pages and color | claude/g1-mockup | Opus 5.5 | 6 | 0.2 | Mockup split into six hash-routed pages (Intake, Review, Map, People, Vault, Board and ledger) with counts in the tabs; five workstream colors across radar, map, cards, board and web; distinct RASCI role colors | Contrast audit of the new hues; impeccable critique | none |
| 2026-12-04 | G1c Grouped pages, house design | claude/g1-mockup | Opus | 22 | 0.6 | Regrouped into four pages by job (Today, Intake, Work, People and access); Talent Brand Studio design rules applied (no one-sided edges, 2 px chips, tint plus hairline selection, gliding lens, no gradients); desk agent with read-only tools that skip sealed items; file drop for txt, md, vtt, srt, csv; Granola and Tactiq import through the viewer's connectors; render check at 1280 and 390 px, light and dark, no page errors, no one-sided edges; colleague view hides sealed items | Contrast audit; impeccable detector; live Granola and Tactiq calls from the page | none |
| 2026-12-04 | G1d Help layer and HR functions | claude/g1-mockup | Opus | 30 | 0.5 | Tags switched from task types to nine HR functions with a new hiring and onboarding sample project; pressure map gets named axes, tick labels, quadrant meanings and a legend; hover, focus and tap tooltips on chips and controls; help buttons on every panel; a twelve step guided tour with a first visit prompt; published to the Claude link and here.now | Contrast audit of the four new hues; impeccable detector | none |
| 2026-12-04 | G1e Backlog and roadmap card | claude/g1-mockup | Opus | 8 | 0.2 | `docs/BACKLOG.md` with dictation, meeting room, desk voice, more imports and the stack review; Coming soon panel on Intake; render check at 390 and 1280 px, no page errors | Contrast audit | none |

## Running totals
- Turns used: about 117 of 900
- Must-have flow green twice in a row: not yet
