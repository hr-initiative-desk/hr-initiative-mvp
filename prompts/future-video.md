version: future-video-v1 (2026-12-05)

The prompt and script behind `media/hr-desk-future-vision.mp4`, a 31 second vision piece: what HR could look like when a few people run it with an AI back office, and how HR Initiative Desk grows into that. Build files live in `media/future/`; wording and timing live in `media/future/scenes.json`.

# Part 1: Original request (2026-12-05, word for word)

can you imagine how the HR activity will be in future where limited number of humans are managing company activities and there are few human hr team and the ai system with hr management system for record keeping and managing all the back office and support for HR activities and comeup with a futuristic short intro on how it will look like and also how our current product will transition into. keep it to a 30 second video with a human style audio and appropriate breaks to create impact

# Part 2: Prompt for the next cut

Use this with Claude Code in this repo. Paste it, then add what you want changed.

You are updating the HR Initiative Desk future vision video. Read this file, `media/future/scenes.json` and the scripts in `media/future/` before changing anything.

Keep these rules:
- This is a vision piece, not a demo. It opens with "A look ahead" so nobody mistakes it for shipped features. Only scenes 5 and 6 ("Today" and "Next") make claims about the product, and those must match what is on `main`.
- The story is fixed: a small human team, an AI back office that handles records, questions and follow ups, decisions about people stay human, it starts with today's desk, then the path from Today to Next to Future.
- Never say or imply the AI scores, ranks or decides about an individual employee. The human approval moment (scene 4) stays.
- Numbers on screen are illustrative (the 2,418 task counter). Do not present them as measured results.
- Fictional data only. The two app screens come from the guest demo desk.
- No em or en dashes in captions, narration, docs or commit messages.
- Brand: rail `#16181c`, ink `#f2eee6`, laurel `#d9b45e` full stop, Cinzel headings, Source Sans 3 body.
- About 30 seconds. Narration is calm and human: short phrases, with deliberate pauses before the lines that should land ("done", "stay human", "More people").

How to work:
1. Say what will change, scene by scene, and the expected length, before editing.
2. Edit `scenes.json` for words and pauses (a number in a narration list is an extra pause in seconds). Edit `frames.mjs` only for visuals. Bump the `version` in `scenes.json` and in this file.
3. Run `npm run video:future` (run `npm run video:build` once before, to set up the voice and app screens). Check a frame from every scene and the loudness (ffmpeg `ebur128`, target about -16 LUFS). You cannot hear the audio, so say that a person must watch it with sound.
4. If the team agrees, re-encode to 1280x720 (H.264 CRF 26, AAC 96k, faststart) over `media/hr-desk-future-vision.mp4`, and add a changelog line below.

# The script (future-v1)

| # | Scene | On screen | Narration |
|---|---|---|---|
| 1 | Open | "A look ahead", "HR." resolves out of a blur, gold specks | Picture HR, (pause) a few years from now. |
| 2 | Team | Three people at the centre; a network of AI nodes grows around them. "Three people. One AI back office." | A small human team. (pause) And an AI running the back office. |
| 3 | Back office | Three cards tick off: Records kept, Questions answered, Follow ups done. Counter climbs to 2,418 tasks this week | Records kept. Questions answered. Follow ups, (pause) done. |
| 4 | Human | "AI proposes." then "People decide." A proposal card; Approve glows; "Approved by a person" | But decisions about people (pause) stay human. |
| 5 | Today | "Where it starts. Today." The intake proposals screen, then the sealed lane screen. Chips: Meetings in, Approved actions, Sensitive items sealed | It starts here. Today, the desk turns meetings into approved actions, sensitive ones sealed. |
| 6 | Path | Timeline draws: Today (meetings become approved actions), Next (agent drafts, voice, live connectors), Future lights up gold (an AI back office, people make the final call) | Next, it takes on the rest. (pause) People still make the final call. |
| 7 | End | "HR Initiative Desk." Less paperwork. More people. | HR Initiative Desk. (pause) Less paperwork. More people. |

# Production settings
- Voice: Kokoro `af_heart`, speed 0.94, 0.35 s between phrases plus the extra pauses in `scenes.json`. Spelled "H R" and "A I" in the narration so the voice says the letters.
- Motion: each scene is an HTML page with CSS animations, captured at 30 fps by setting every animation's time, so frames are exact and repeatable. Visuals are timed to the spoken phrases (`.work/timing.json`).
- Timing: 0.3 s lead, 0.4 s tail, 0.6 s crossfades, 0.5 s on the first scene, a 1.6 s hold on the end card.
- Sound: voice cleaned (high pass, gentle compression) over a quiet A major pad with slow swells, mixed and normalised to -16 LUFS.

# Changelog
| Version | Date | Change |
|---|---|---|
| future-video-v1 | 2026-12-05 | First cut, 31 s, seven scenes. Published at 1280x720 |
