# Live demo files

Everything Mo needs to show the desk live, The transcript and the MCP sheet use fictional names that match the guest demo's team. The live meeting script uses the real team and their titles (Theo, Ravi Patel and Maya Chen in it are made up).

| File | Use it for |
|---|---|
| [2026-12-04 People ops weekly sync.md](2026-12-04%20People%20ops%20weekly%20sync.md) | The transcript to import on stage: Intake, **Import a file**, pick it, **Read the notes**. About seven proposals (exactly seven on the built-in reader): owners and dates on five, one with no owner, one sealed (a medical accommodation). Documents are offered on three (SOP, policy, agreement). |
| 2026-12-04 People ops weekly sync (reading copy).docx | The same transcript in Word, to read or hand round. The desk does not import Word files; use the .md. Regenerate it if the .md changes. |
| [LIVE_MEETING_SCRIPT.md](LIVE_MEETING_SCRIPT.md) | A three minute meeting for two or three people to read while Granola or Tactiq records, so Sync pulls a meeting that reads well. Title to use: "People ops sync: January onboarding". |
| [MCP_DEMO_SHEET.md](MCP_DEMO_SHEET.md) | What to type in Claude with the desk connected, the three lines for the Loom's MCP beat, and what each should show. |

`src/lib/demo/assets.test.ts` reads the transcript, the live script and the MCP sheet with the built-in reader (no model key), so a change to the reader, the sensitivity net or the MCP tools that would spoil the demo turns the tests red. The paid reader words titles a little differently; owners, dates and the sealed split should match.
