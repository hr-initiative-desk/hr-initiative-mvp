# Demo script (screen share or Loom, about 5 minutes)

Updated Sat Dec 5, 2026, to match `main` after PR 113 (labels checked on the live guest demo). The short narrated intro video (about 80 seconds) is described in `docs/VIDEO.md`.

Use this when you share your screen or record the Loom. It follows the guest path on the live link, https://hr-initiative-mvp.vercel.app/?demo=1, so every person and meeting on screen is fictional. Backup screenshots of each station are in `/mnt/project-files/hrid-build/dec5/stations/`.

## Reset before you share (2 minutes)

Pick the path that matches the window you will show.

**Guest window (recommended for recording).** Your real Granola and Tactiq meetings cannot appear here.
1. Open a private window at 1440 x 900, light mode.
2. Go to `/?demo=1`. The demo desk loads: 4 projects, 13 cards on the board, 4 proposals waiting, 2 sealed. Dates are set from today: two cards due within three days, nothing late.
3. If the desk looks used from an earlier take: Settings, Demo desk, Reset demo, then Load the demo desk.
4. If sample meetings were read in an earlier take: Intake, Meeting sources, Clear N from sources, Yes, reject them. Then Disconnect on Granola.
5. Leave the welcome banner showing on Today. It is the opening shot.

**Signed in (only if you must show the shared team desk).** Your real meetings are connected here, so clear old proposals first. New meeting titles can still appear in the pick list.
1. Intake, Meeting sources: press Clear N from sources, then Yes, reject them. Leave Granola and Tactiq live with Auto-read off: new meetings only appear under New from your sources, and nothing is read until you pick it.
2. Settings, Demo desk: Reset demo, then Archive and reset. Nothing is deleted; the old desk is archived and the fresh one loads the light demo.
3. Settings, Demo desk: Load the demo desk.
4. Check the rail says Viewing as: You.

Then close other tabs and notifications, and check your microphone.

## The script

| Time | Screen | Click | Say (in your own words) |
|---|---|---|---|
| 0:00 | Today | Hover the welcome banner. | "HR teams leave every meeting with action items buried in notes. Half never get an owner, and the sensitive ones land in the same shared tracker as everything else. HR Initiative Desk turns meeting notes into approved work, and keeps sensitive work sealed." |
| 0:20 | Today | Point at Projects (the progress per project), Waiting for you, Needs a person. | "Today is the morning view: five projects, what needs my yes, and gaps in the work. Gaps, never judgments of anyone." |
| 0:35 | Intake | Meeting sources, Granola, Try with sample meetings. In New from your sources press Select all, then Read 2 selected. | "The desk connects to Granola and Tactiq as me, over their MCP servers. It only lists new meetings. I pick which ones it reads, so a busy week never floods the desk." |
| 1:05 | Intake | Point at one proposal's quote, a blank owner chip, and a Sealed proposal. | "Every proposal quotes the exact sentence it came from. Owners and dates stay blank unless the notes say so. Anything about one person's pay, leave, health or discipline is sealed, and a keyword net double checks the AI. It can only make an item more private, never less." |
| 1:35 | Intake | Approve two standard proposals one at a time. Optional: Load sample notes, Read the notes, to show pasted notes too. | "At this AI help level, nothing reaches the board without a human yes; at Auto, routine cards land after a hold you can stop. After five clean yeses in one HR area, the desk offers a quick yes for that area. It is opt in, sealed work is never included, and two rejections switch it off." |
| 2:00 | Work | Move one card forward, then Undo on the toast or in History. Switch Board, Cards, Pressure map. | "Every move is logged, and undo adds a new event instead of erasing the old one. Cards is the calmer view; the pressure map plots urgency against how many people the work names." |
| 2:30 | Work | Open a card. Point at the source quote, the Area, and Waits on. | "Each card keeps its source sentence, its HR area and what it waits on." |
| 2:45 | Today | In the Desk panel, under Have it do, press Clear the bottlenecks. Press Approve on one step, then Copy draft on the check-in. | "This is the agentic part. The agent reads the shareable board with its own tools, plans next moves and drafts check-ins. It never changes a card or sends a message by itself. Each step waits for my yes." |
| 3:20 | Today | In the Desk panel, turn Speak answers on. Ask by voice, say "What's stuck?" (or press that chip). Let it read the answer aloud. | "I can ask out loud. The answer comes from shareable cards only, and the desk voice never reads sealed work." |
| 3:40 | People | Tap a person on the accountability web. Then Prove it: view as a colleague. | "Who carries what, by role. The number is a count of cards, never a rating. Now I am a colleague: sealed work is gone on every page, filtered where the data is read, not hidden on screen." |
| 4:10 | Settings | Scroll to What the AI did. Then switch Viewing as back to You. | "Every AI call is logged with what it caught and what people decided. Counts only, never the notes." |
| 4:25 | Today | Press Ctrl K (Cmd K on a Mac), type "laptops", press Enter to open that card, then Esc. Scroll to Monday brief, Copy brief. | "Everything is a keystroke away. The Monday brief is built from shareable work only. Nothing is sent; I copy it and send it myself." |
| 4:45 | Today | Stop on Today. | "Built on Next.js, Convex and Clerk, deployed on Vercel. The red lines are in the code and in the tests: risky work waits for a person, sealed stays sealed, and nobody is scored. Thanks for watching." |

## Extras if you have time or a judge asks

- **Landing page:** `/welcome` shows the loop on its own with a pause button. Good first screen for a judge.
- **Follow-ups:** Today, Follow-ups. Each late or soon due card gets a drafted nudge that quotes its notes. Approve one, then Copy. Nothing is sent by the desk.
- **Tour:** the Tour button in the rail asks quick or full. Quick is 8 stops in about two minutes (the Desk, meetings in, your yes, board and pressure map, the sealed lane whispered as a secret, the AI help dial, Sprig daily). The full walkthrough (15 stops) has Pop out Sprig at stop 3, ringing the header button (Chrome or Edge); the same button also has a card on Today for first-time guests. Click it first: Sprig floats over your other windows. For the full effect open `/sprig?demo=1`: Install Sprig gives her her own app icon, Float on top puts just Sprig over every app, and Desktop app downloads the version with no window around her at all.
- **Simple and Full:** Simple hides the advanced panels for a first visit; Full shows everything.
- **Areas:** Settings, Areas. Nine built-in HR areas; desk owners can add their own, and a card's creator or an owner can move a card between areas.
- **Live room:** rail, Live room. Signed-in teammates talk over LiveKit, notes are typed or dictated, and Send notes to the desk turns them into proposals.
- **Import a file:** Intake, Import a file takes a Tactiq or Granola export, captions (.vtt, .srt), Markdown or text. The file is read in the browser; nothing goes to the AI until you press Read the notes.

## If something misbehaves

- The reader fails: untick Simulate AI outage. The built-in reader needs no key. Typed notes are kept on failure.
- The agent says it is busy: guests get 4 agent runs an hour, then the built-in planner answers (it says so). That is fine on camera.
- The voice does not speak: the answer stays on screen. Say "the voice is optional" and keep going.
- A page looks wrong: Settings, Reset demo, then Load the demo desk.
- The live link is down: use the station screenshots above and say so.
