# Handoff: HR Initiative Desk, for a new Claude account (Dec 5, evening)

Read this first, then `CLAUDE.md`, `prompts/product.md` (Part 1), `docs/DESIGN.md` and `docs/HANDOFF.md`. Project memory from the old account does not carry over; everything a new session needs is in this file and the repo.

## Who decides
Mohales (Mo) owns the repo and decides. Submission: Sunday Dec 6, 9:30 AM ET. Live app: https://hr-initiative-mvp.vercel.app (Vercel + Convex prod + Clerk). Team: Outskill Group 40; Sprig mascot idea by David Keys (credit him).

## Standing rules
- Mo is the only author. No Co-Authored-By lines for Claude or any AI, in commits or PRs.
- Merge your own PR when `npm run verify` is green, the relevant e2e scripts pass and a code review ran. Squash Mo's own PRs (pass a commit message); use a merge commit only to keep a teammate's credit. Anything that changes the red lines or spends money waits for Mo.
- Self-test, don't hand Mo test steps: Playwright is preinstalled; scripts take a URL (`node scripts/e2e-live.mjs http://localhost:3100`). Ask Mo only for what no tool reaches (secrets, his sign-in, a real microphone). Report anything not run as NOT RUN.
- No em or en dashes in UI strings, docs or commits (`npm run check:dashes`). UI strings live in `src/ui/copy.ts` and `src/ui/copy/`.
- No vendor names on desk surfaces ("AI-drafted", not a model name); vendors only in Settings.

## Red lines (never without Mo)
- Changed by Mo on Dec 6 (D-006): approvals follow the risk heat map in `docs/product/approval-heat-map.md`, not a blanket "a person approves every card". At AI help Line up, routine low risk cards land by themselves after a short hold with Stop; sealed, one-person and outbound actions always wait for a person.
- Sealed lane: sealed items are readable only through the sealed check, never in AI summaries, never spoken, never in emails, Slack or logs.
- No field scores, ranks or recommends action on an individual employee. Counts, never ratings.
- Notes go to the model only inside the `<source>` envelope; all AI output passes its Zod schema and the grounding pass.

## Design rules (Mo's bar, from talent-brand-studio docs/DESIGN.md)
- Never a colored bar or accent edge on one side of anything (no left stripes, no underline on a selected tab). Emphasis = tinted surface with a full 1 px hairline, a focal object, or a status chip.
- Shapes: 12 px cards, 8 px controls, 2 px status chips. No gradients, no glass.
- Every toggle shows its state with color plus text (live, paused, off), never an icon alone; clear hover, pressed and focus states.
- Motion says what changed: under 1 s, ease out, tied to a state change, off under `prefers-reduced-motion`. Sprig's idle sway is a known exception Mo has seen.
- Check every change at 390, 1280 and 2560 px. A floating card never covers what it points at.

## Sprig, the Tour and Sprig daily (PR 151 and the folder redraw)
- Two separate things, one character. **Tour** (`src/components/desk/Tour.tsx`, stops in `src/lib/tour/steps.ts`): Sprig presents the app, 14 stops, presses nothing, ends on the AI help dial and Sprig daily. **Sprig daily** (`src/components/desk/Guide.tsx`, list in `src/lib/guide/day.ts`): today's list for the signed-in person, walks through it, presses only on the person's tap ("Press it for me").
- `Sprig.tsx` is the SVG mascot (option C, folder buddy: sprout on the tab, pencil, paperclip). `Presenter.tsx` is the shared card; `src/lib/presenter/place.ts` keeps it off its target.
- Checks: `e2e:tour`, `e2e:guide`, `a11y:live`.

## Voice
- `POST /api/speak` uses ElevenLabs, voice Jessica (`cgSgspJ2msm6clMCkdW9`), model `eleven_v4` (Mo picked from samples, Dec 6; samples in project files `hrid-build/dec6/voice-picks/`). v4 reads tone cues: the server adds `[whispers]` to the fixed "Shh..." sealed copy and `[warmly]` to everything else. No speed setting on v4. Responses carry `x-sprig-voice: <voice>/<model>` for live checks. Browser speech is the fallback. Spoken text passes `speakable()` in `src/lib/voice/script.ts` on the client and the server.
- Mo wants it more expressive and natural, with personality. Levers: lower stability (about 0.4), raise style (0.2 to 0.4), short fixed lines with punctuation for inflection. A hushed "shh" cue around sealed topics is welcome, but it must be fixed copy that never says the sealed item's words, title, owner or count. Check `e2e:voice` after any change. Key cap is about 22,000 credits a month; Multilingual v2 costs about double Flash per character.

## Next brief from Mo: consumer feel and a landing page
More approachable and exciting: motion, confetti and celebration on real wins (a card approved, a day cleared, a project done). Guardrails: celebrations only on the person's own action, short, off under reduced motion, and a quiet mode (or no confetti) on serious HR moments: sealed items, terminations, investigations, leave. Landing page should match Sprig and the folder look. Restyle borrowed components (21st.dev, Landingfolio) to the rules above.

## Environment (values live in Vercel and Convex, never in the repo)
Vercel: `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `OPENAI_MODEL`, `AI_PROVIDER`, `ELEVENLABS_API_KEY` (optional `ELEVENLABS_VOICE_ID`, `ELEVENLABS_MODEL`, `ELEVENLABS_SPEED`), `CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `NEXT_PUBLIC_CONVEX_URL`, `NEXT_PUBLIC_LIVEKIT_URL` plus LiveKit keys, `CONNECTOR_SECRET`, `NEXT_PUBLIC_SITE_URL`, rate limits (`GUEST_*`, `USER_SPEAK_PER_DAY`, `EXTRACT_PER_MINUTE`). Convex: `CLERK_JWT_ISSUER_DOMAIN`, `RESEND_API_KEY`, `BRIEF_FROM`, `SITE_URL`. Env changes need a redeploy.

## Checks
`npm run verify` (typecheck, lint, dash check, tests). Against a local build (`npx next build && npx next start -p 3100`; kill old servers with `fuser -k 3100/tcp`): `e2e:live`, `e2e:guide`, `e2e:tour`, `e2e:agentic`, `e2e:voice`, `e2e:agent`, `e2e:desk`, `e2e:followups`, `a11y:live`. Walls go to `docs/build-lessons.md`; each run adds a row to `docs/BUILD_LOG.md`.

## Open decisions for Mo
- Auto-approve: decided Dec 6, see the heat map (D-006).
- Resend key for the Monday brief email (dry run until set) and the Slack webhook for the brief.
- Voice: how expressive (settings above), and whether to spend on a custom voice.

## Not verified
Voice by ear, a real microphone, signed-in walks on prod, Codex review (not installed in cloud sessions).
