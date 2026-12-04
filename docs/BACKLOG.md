# Backlog

Ideas Mo has asked to keep, not yet scheduled. Nothing here is built until it moves into a run in `docs/PLAN.md`. Added 2026-12-04.

| # | Item | What it means | MoSCoW for Sunday | Notes |
|---|---|---|---|---|
| B-1 | Dictation with automatic polish | Speak notes into Intake. The raw transcript is kept; the polished version is a proposal that needs a yes, like any other | Should | Mo will share repos with existing dictation code to borrow |
| B-2 | Meeting room | A shared capture session people join by magic link or sign in. Each signed-in participant's own mic is credited to them; mute or stop at any time. Later: live highlighting of sensitive phrases and owner-only masking | Could | See feasibility below. Needs multi-user auth first |
| B-3 | Desk voice (ElevenLabs) | The desk agent answers out loud: what is left, what is on my day | Could | Same read-only tools as the text agent, so it never reads sealed items. Key stays server side |
| B-4 | More meeting imports | Otter, Fireflies, Fathom, shown as coming soon | Won't (roadmap card only) | Shown on the Intake page as Coming soon |
| B-6 | Live room on LiveKit | Remote teammates join a real audio call inside the app. Each person's mic is its own track, so speech to text credits every line to the signed-in speaker. Consent banner, mute, pause transcript, host-only view of sensitive phrases | Should (demo centerpiece) | LiveKit Cloud Build plan is free: 5,000 participant minutes a month, 100 at once, $2.50 model credit, and it stops rather than bills at the limit (livekit.com/pricing, checked 2026-12-04). About 2 days to wire. Keep a recorded fallback for demo day |
| B-7 | Topic channels (async dictation) | Slack-like channels per topic. People drop voice notes any time; raw words kept, polished version is a proposal | Should (fallback if the live room misbehaves) | Builds on B-1 |
| B-5 | Stack review | Clerk for sign-in and OAuth with role-based access; Convex instead of Supabase | Decide before G2 | Not decided. D-001 stands until Mo changes it. Convex has no row level security, so the sealed lane rule (D-002) would move into every query function and needs its own tests |

## Feasibility notes for B-2, the meeting room

- **Attribution by sign-in works.** Each browser captures only its own mic, transcribes it, and sends segments tagged with the signed-in user and a timestamp to a shared room. The server orders segments by time. No speaker detection model is needed.
- **Remote versus same room.** If everyone is on their own device in different places, attribution is clean. If people share a physical room, every laptop hears every voice, so the same sentence arrives from several mics. Mo's "pass the ball" idea fits here as a fallback: a talk token or push to talk so only one mic is live.
- **It is not a call.** The room carries text, not audio between people. Remote teams would still talk on Zoom or Meet and run the room beside it. Worth deciding how the demo shows that.
- **Real time.** Convex is a natural fit for the live transcript, since its queries push updates to every open browser. Supabase Realtime can do the same.
- **Sealing.** Room transcripts are meeting notes, so they are creator only by law, and the room raises a new question: is a room transcript owned by the host, or shared with everyone who joined? Needs a decision before build.
- **Size.** Two browsers, two signed-in people, one merged live transcript: about a day once auth exists. Sensitive phrase masking is a separate, later piece.

## Mockups

- `mockup/room-preview.html`: live room, topic channels, desk voice and how it works. Private preview for Mo; not on here.now until Mo briefs the team.
