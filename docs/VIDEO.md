# Intro video

Tags: project: hrid · build_type: micro
Current cut: `intro-v3`, 81 seconds, `media/hr-initiative-desk-intro.mp4` (PR 29). Companion to the 5 minute Loom in `docs/DEMO_SCRIPT.md`: the Loom shows the product working, this video sells it in under a minute and a half.

## What it is for
- Audience: hackathon judges first, then anyone who opens the repo or the live link.
- Job: in about 80 seconds, say the problem, who it is for, and the five stations, and prove the trust story (sealed lane, human approval, no scoring of people).
- Tone: calm, professional, plain words. One idea per sentence, with room to breathe.

## Rules
- Fictional data only. Every person on screen comes from the guest demo desk.
- Show only what the app does today. Planned features go in the backlog below, not in the narration.
- No em or en dashes in captions, narration or this file (the dash check covers `docs/`).
- Brand: rail `#16181c` background, ink `#f2eee6`, laurel `#d9b45e` full stop, Cinzel headings, Source Sans 3 body, as in the app.
- Never say the desk scores, ranks or judges a person, even as a joke.

## The scenes
The single source of truth is `media/video/scenes.json`. Change wording there; this table is the why.

| # | Scene | Screen | Caption | Why it is there |
|---|---|---|---|---|
| 1 | Title | Card | Meeting notes in. Approved HR work out. | Name and one line |
| 2 | Problem | Card | The most sensitive promises are the least tracked | The pain judges should remember |
| 3 | Today | `/` | For HR leads at 50 to 500 person companies | Who it is for |
| 4 | Live room | `/room` with two typed lines | Type, dictate or paste the meeting | Station 1, capture |
| 5 | Intake | `/intake` after Read the notes | Source quoted, blanks flagged, roles suggested | Stations 2 and RASCI |
| 6 | Sealed lane | Sealed proposal on `/intake` | Pay, leave, health and discipline stay private | Station 3, check |
| 7 | Work | `/work` board and history | Human approval first, every change undoable | Stations 4 and 5 |
| 8 | Colleague view | `/people` as a colleague | Zero sealed rows. No employee scoring, ever | The 0 rows proof and the red line |
| 9 | Monday brief | Brief on `/` | Written from shareable work only | AI that never reads sealed work |
| 10 | Built not to break | Two phone screens, one with the AI outage | Works on a phone, notes kept if AI fails | Phone and fallback requirements |
| 11 | End | Card | Clear work, private where it matters. | Sign off |

## Decisions so far (and why)
- Voice: Kokoro `af_heart`, a free neural voice that runs on the laptop, at speed 0.93. The built in macOS voices sounded robotic. Paid voices (ElevenLabs, OpenAI) are an option if the team wants one; the key would stay in an environment variable.
- Pacing: 0.5 s between sentences, about 1.2 s between scenes, a 0.7 s lead so each screen shows before the voice. This took the cut from 51 s to 81 s on purpose.
- Live room: the narration says type, dictate or paste. Speaker credited audio needs LiveKit keys and is not shown until it works on the live link.
- Not claimed: the FMLA notice deadline from the team brief. Add it only with a checked source link.
- Video file in `media/`, not `docs/`: the dash check reads `docs/` as text and a binary file could trip it.
- Only one cut lives in git. Each committed render adds about 26 MB to every clone forever, so later cuts go to a GitHub Release, Loom or Drive and are linked here.

## Backlog (ideas for the next cut)
- Speaker credited live room, once LiveKit is wired on the live link.
- A short burst of the pressure map and the accountability web on `/people`.
- A subtle music bed under the voice, at least 20 dB below it.
- A 30 second cut for social posts: problem, intake, sealed lane, colleague view, end.
- Captions burned in for viewers with sound off.
- Our own voice, recorded by a teammate, swapped in for the generated one.

## How to rebuild
1. Start the app: `npm run dev`.
2. In another terminal: `npm run video:build`. The first run installs Playwright and downloads the Kokoro voice (about 340 MB) into `media/video/.work/`, which git ignores.
3. Watch `media/video/.work/intro.mp4` from start to finish with sound.
4. If the team agrees it is better, publish it (Release, Loom or Drive) and update the link and version here.

The four steps inside `npm run video:build` are `capture.mjs` (screenshots), `compose.mjs` (frames), `tts.py` (narration) and `render.py` (ffmpeg). Each can run on its own; see the comment at the top of each file.

## How to contribute
- Wording, scene order, captions, voice or timing: edit `media/video/scenes.json` in a small PR. You can do this in the GitHub web editor; no code needed.
- Bigger changes to how the video is made: update `prompts/video.md` too, and bump its version line.
- Ideas without a PR: add a line to the backlog above, or comment on the scene table in a PR.
- One person renders after merge, so there are never two competing cuts. Mo merges.

## Changelog
| Version | Date | Change |
|---|---|---|
| intro-v1 | 2026-12-04 | 30 s, macOS voice, six screens |
| intro-v2 | 2026-12-04 | 51 s, added the problem, who it is for, live room, roles, no scoring, Monday brief, phone and fallback from the team brief |
| intro-v3 | 2026-12-04 | 81 s, Kokoro neural voice, slower pacing with pauses, crossfades, loudness normalised. Committed in PR 29 |
| intro-v3 (compressed) | 2026-12-05 | Same cut re-encoded at 1280x720, H.264 CRF 26, AAC 96k, faststart: 26 MB to 7.4 MB. SSIM 0.986 against the original, same length and audio. The original stays in git history from PR 29 |

## Future vision video
A second, separate cut: `media/hr-desk-future-vision.mp4`, 31 seconds. A look ahead at HR run by a few people with an AI back office, and how the desk grows into it (Today, Next, Future). It is a vision piece, so the "show only what the app does today" rule above applies only to its Today and Next scenes. Request, script, rules and settings: `prompts/future-video.md`. Rebuild with `npm run video:future`.
