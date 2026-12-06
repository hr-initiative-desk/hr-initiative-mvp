# Demo script (Loom, 2 minutes 50 seconds)

Updated Sun Dec 6, 2026, 8:30 AM ET, to match `main`. The submission Loom is 2 to 3 minutes (Hackathon Handbook, "How to submit your project"). This script follows the ranked plan in the HRID Loom plan doc: one meeting end to end, the sealed proof, Sprig with the AI help dial, then Claude over MCP. The short narrated intro video (about 80 seconds) is described in `docs/VIDEO.md`.

Window A is the guest desk, a private window at 1440 x 900 in light mode: https://hr-initiative-mvp.vercel.app/?demo=1, so every person and meeting on screen is fictional. Window B is Claude Desktop with the desk connected over MCP (see `docs/demo/MCP_DEMO_SHEET.md`). Record B separately and cut it in, or keep it on a second screen. Backup screenshots of each station are in `/mnt/project-files/hrid-build/dec5/stations/`.

## Reset before you share (2 minutes)

Pick the path that matches the window you will show.

**Guest window (recommended for recording).** Your real Granola and Tactiq meetings cannot appear here.
1. Open a private window at 1440 x 900, light mode.
2. Go to `/?demo=1`. The demo desk loads with 4 projects, cards on the board, proposals waiting and two sealed ones. Dates are set from today: two cards due within three days, nothing late.
3. If the desk looks used from an earlier take: Settings, Demo desk, Reset demo, then Load the demo desk.
4. If sample meetings were read in an earlier take: Intake, Meeting sources, Reject N proposals from meetings, Yes, reject them. Then Disconnect on Granola.
5. Set AI help to Suggest or Fill in, so the switch to Auto happens on camera. Sprig daily on, Viewing as You. Leave Sprig's top card on Today as the opening shot.

**Signed in (only if you must show the shared team desk).** Your real meetings are connected here, so clear old proposals first. New meeting titles can still appear in the pick list.
1. Intake, Meeting sources: press Reject N proposals from meetings, then Yes, reject them. Leave Granola and Tactiq live with Auto-read off: new meetings only appear under New from your sources, and nothing is read until you pick it.
2. Settings, Demo desk: Reset demo, then Archive and reset. Nothing is deleted; the old desk is archived and the fresh one loads the light demo.
3. Settings, Demo desk: Load the demo desk.
4. Check the rail says Viewing as: You.

Then close other tabs and notifications, and check your microphone.

## The script

| Time | Window, screen | Click | Say (in your own words) |
|---|---|---|---|
| 0:00 to 0:15 | A, Today | Nothing. Let Sprig's top card and the project rings show. | "HR meetings end with a dozen promises, and the sensitive ones, someone's leave or pay, are the least likely to be tracked. HR Initiative Desk turns the meeting into approved work, keeps sensitive work sealed, and lets AI do as much as you allow." |
| 0:15 to 0:35 | A, Intake | Meeting sources, Granola, Try with sample meetings. In New from your sources: Select all, Read selected. | "The desk connects to Granola and Tactiq as me. It only lists new meetings; I pick what it reads. A transcript file works too." |
| 0:35 to 1:00 | A, Intake, Needs your yes | Hover one proposal's quote. Point at a blank owner chip. Point at the sealed proposal. | "Every proposal quotes the sentence it came from. If nobody said an owner, it stays blank and flagged. Anything about one person's health, pay, leave or conduct is sealed, and a keyword net can only make it more private." |
| 1:00 to 1:35 | A, header dial, then Today | Set AI help to Auto (the red "AI can make mistakes" shows). Go to Today, press Sprig, do it. Let her approve two cards; do not press Stop. | "This is the AI help dial: Suggest, Fill in, Auto. At Auto, Sprig does the routine work herself, one card at a time, and I can stop her. The risk heat map decides what waits: sealed work, anything about one person, and anything that leaves the desk always waits for me." |
| 1:35 to 1:55 | A, People | Viewing as, switch to a colleague. Click Work, then back to People. | "Now I'm a colleague. The sealed card is gone on every page, filtered where the data is read, not hidden on screen. And the desk counts cards, never people. Nothing rates an employee." |
| 1:55 to 2:20 | B, Claude Desktop | Ask "What do I owe this week?" Then paste the three line note from `docs/demo/MCP_DEMO_SHEET.md`, followed by "Turn these into tasks on my desk." Cut to the desk's Needs your yes showing them. | "The desk is also an MCP server. Claude can read my shared work and propose tasks, but it can't approve them and never sees sealed cards. Two shared tasks come back; the third is about one person's leave, so Claude only gets a count. They wait here for a person." |
| 2:20 to 2:40 | A, montage, about 5 s each | Today, Desk box: Clear the bottlenecks. Settings, Monday brief in Slack and email. Settings, Usage and cost, then Desk insights: Estimated time saved. Live room: Play the walkthrough. | "After the meeting, the desk agent clears bottlenecks, the Monday brief posts to Slack or email from shareable work only, and Settings shows cost per card and time saved. Teams can even run the meeting in our live room." |
| 2:40 to 2:50 | A, Today | Stop on Today. | "Over 1,800 tests, zero accessibility violations, and a fallback reader if the AI fails. HR Initiative Desk. Try it with no sign in at the link below." |

Say the numbers from the app on the day, not from this script. If you run long, cut the live room line first, then the desk agent. Never cut the sealed proof or the dial. Captions and the title card follow the app rule: no dashes, no vendor names on desk screens. Saying Granola, Tactiq, Slack and Claude aloud is fine.

## Extras if you have time or a judge asks

- **Landing page:** `/welcome` shows the loop on its own with a pause button. Good first screen for a judge.
- **Follow-ups:** Today, Follow-ups. Each late or soon due card gets a drafted nudge that quotes its notes. Approve one, then Copy. Nothing is sent by the desk.
- **Features and Guides:** `/features` plays every feature as a card; `/guides` has screenshots and tips; `/roadmap` shows where the build stands.
- **Tour:** the Tour button in the rail asks quick or full. Quick is 8 stops in about two minutes (the Desk, meetings in, your yes, board and pressure map, the sealed lane whispered as a secret, the AI help dial, Sprig daily). The full walkthrough (15 stops) has Pop out Sprig at stop 3, ringing the header button (Chrome or Edge); the same button also has a card on Today for first-time guests. Click it first: Sprig floats over your other windows. For the full effect open `/sprig?demo=1`: Install Sprig gives her her own app icon, Float on top puts just Sprig over every app, and Desktop app downloads the version with no window around her at all.
- **Simple and Full:** Simple hides the advanced panels for a first visit; Full shows everything.
- **Areas:** Settings, Areas. Nine built-in HR areas; desk owners can add their own, and a card's creator or an owner can move a card between areas.
- **Live room:** rail, Live room. Signed-in teammates talk over LiveKit, notes are typed or dictated, and Send notes to the desk turns them into proposals.
- **Import a file:** Intake, Import a file takes a Tactiq or Granola export, captions (.vtt, .srt), Markdown or text. The file is read in the browser; nothing goes to the AI until you press Read the notes.

## If something misbehaves

- The reader fails: untick Simulate AI outage. The built-in reader needs no key. Typed notes are kept on failure.
- Sprig, do it stalls: at Fill in press Approve on two routine proposals by hand and say "at Fill in I approve; at Auto Sprig does it."
- Claude Desktop cannot reach the desk: drop the B beat, show Settings, Connect Claude or ChatGPT for 8 seconds and say the line over it.
- The agent says it is busy: guests get 4 agent runs an hour, then the built-in planner answers (it says so). That is fine on camera.
- The voice does not speak: the answer stays on screen. Say "the voice is optional" and keep going.
- A page looks wrong: Settings, Reset demo, then Load the demo desk.
- The live link is down: use the station screenshots above and say so.
