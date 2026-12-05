version: video-v1 (2026-12-04)

Use this prompt with Claude Code in this repo to make the next cut of the intro video. Paste it, then add what you want changed.

You are updating the HR Initiative Desk intro video. Before changing anything, read `docs/VIDEO.md` (purpose, rules, scenes, decisions, backlog), `media/video/scenes.json` (the wording and timing), and the four scripts in `media/video/`.

Keep these rules:
- Show only what the app does today, on the guest demo desk at `/?demo=1`. Every person on screen is fictional. Never paste real employee details.
- Never say or imply the desk scores, ranks or recommends action on an individual employee.
- No em or en dashes in captions, narration, docs or commit messages.
- Keep the app's look: rail `#16181c`, ink `#f2eee6`, laurel `#d9b45e` full stop, Cinzel headings, Source Sans 3 body.
- Narration is plain and calm, one idea per sentence. Split a scene's narration into short phrases; the build adds a pause between them.
- Wording changes go in `scenes.json`, not in the scripts. If a scene needs a new screen, add a shot to `capture.mjs` and refer to it by id.
- Any claim that is not visible in the app (a law, a statistic, a market number) needs a checked source link in `docs/VIDEO.md`, or it stays out.

How to work:
1. Say what will change, scene by scene, and the expected new length, before editing.
2. Edit `scenes.json` (and the scripts only if needed). Bump its `version`.
3. Run `npm run dev`, then `npm run video:build`. Look at a frame from every scene and check that no long silence or clipping was introduced (ffmpeg `silencedetect` and `ebur128`). You cannot hear the audio, so say that the person must watch it with sound.
4. Update the scene table, decisions, backlog and changelog in `docs/VIDEO.md`.
5. Do not commit a new video file to git unless the team asks; publish it to a Release, Loom or Drive and link it.
6. Run `npm run verify` before opening the PR.
