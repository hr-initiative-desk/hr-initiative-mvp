# Submission pack

Ready-to-paste answers for the hackathon submission form, plus everything the backup submitter needs. Items in [brackets] are still to fill. Check every answer against the live app on Saturday night before freeze, and cut anything that is not true on the day.

Deadline: Sun Dec 6, 10:00 AM ET. Team target: submit by 9:30 AM ET.

## Links

| What | Link | Status |
|---|---|---|
| Live demo (open, no sign in) | https://hr-initiative-mvp.vercel.app/?demo=1 | Live |
| Code | https://github.com/hr-initiative-desk/hr-initiative-mvp | Public |
| Loom walkthrough, 2 min 3 s | https://www.loom.com/share/a5f90f8d7ad84fafa8c90112b0fed9c1 | Recorded Sat Dec 5 on the live demo, AI narration |
| Deck, 8 slides | https://docs.google.com/presentation/d/1SQxb4uNz1HPSFjCTtLstcqkKGM50Qs7L2axXxb0A8j0/edit?usp=sharing | PDF copy in `docs/deck/`, exported Sat Dec 5 |

Track: Task Management App.

## Project name

HR Initiative Desk

## Tagline (one line)

Meeting notes in, approved HR action items out, with sensitive items sealed.

## Short description (about 50 words)

HR meetings end with a dozen promises and nobody writing them down. HR Initiative Desk reads the meeting, drafts the action items, fills an owner or date only when someone said it, seals anything sensitive automatically, and puts routine items on the team board at the AI help level you choose, while sensitive ones always wait for a person.

## The problem

HR is the only team whose meetings mix routine work and protected information in the same breath. "Send the enrollment reminder" sits one sentence away from "Jordan needs leave paperwork." A shared task board can't tell them apart, so HR leads keep the sensitive follow ups in a notebook or in their head. Those are often the ones with legal deadlines, so the most important promise in the meeting is the one least likely to be tracked.

## What we built

One meeting moves through five stations:

1. **Capture:** paste meeting notes, or type them in the meeting room.
2. **Read:** the AI proposes action items. It fills an owner or due date only when the notes state one, and shows the sentence each item came from.
3. **Check:** anything about one person's pay, leave, health, discipline or an investigation is sealed automatically. A keyword net double checks the AI and can only make an item more private.
4. **Approve:** a person reviews every proposal, fills the blanks and approves.
5. **Board:** approved items land on the board. Every move is logged and can be undone.

Around that flow:
- **Live meeting sources:** the desk connects to Granola and Tactiq over their MCP servers, signed in as the user, lists new meetings every five minutes, and reads only the ones the person ticks.
- **A desk agent:** give it a goal ("clear the bottlenecks"). It reads the shareable board with its own tools, plans next steps and drafts check-ins, and every step waits for a person's yes.
- **Earned autonomy:** after five clean approvals in an HR area, the desk offers a quick yes for that area. Sealed and personal items always stay one at a time, and two rejections switch it off.
- **Ask the desk by voice**, a Monday brief that never reads sealed work, a pressure map and top three for the week, an accountability web (counts of cards, never ratings), "What the AI did" (every AI call and what people decided), Ctrl K search, and a guided tour.

## What makes it different

- **Every owner and date the AI fills has a source sentence.** If nobody said it, the field stays blank and is flagged for a person.
- **Proof that sealed stays sealed.** Switch "Viewing as" to a colleague and the sealed work disappears on every page. It is filtered where the data is read, not hidden on screen.
- **Red lines built into the data model.** No field exists to score or rank an employee. What lands by itself is set by the AI help level and a risk heat map: routine cards after a hold with Stop, while sealed, one person, flagged and outbound work always waits for a person, and nothing is sent without a yes.
- **Built not to break.** If the AI fails, a built-in reader takes over, and nobody loses their notes.

## How we built it

Next.js on Vercel, Convex for live data and the sealed rule in every query, Clerk for sign in with an open guest demo, OpenAI reading on the live demo (Anthropic Claude works too when a key is set, with a free built-in reader as the fallback), ElevenLabs for the desk voice, Granola and Tactiq over MCP, and LiveKit for the live audio room (live for signed-in users). Safety rules were written as tests first. Every feature got a fresh code review. 1631 tests passing on Sat Dec 5 (CI on PR 186), 0 accessibility violations across 108 axe scans of every page and state, light and dark, laptop and phone, an eval runner with a CI ratchet, and the 60 check demo flow runs end to end at laptop and phone width.

## How judges should test it

1. Open the live demo link. The demo desk loads with five fictional HR projects.
2. On **Intake**, load the sample notes and read them. Look for the blank owner, the source sentence and the sealed proposal.
3. Approve an item, then move a card on **Work** and undo it.
4. On **People**, switch "Viewing as" to a colleague. The sealed work is gone everywhere.
5. Back on **Today**, switch back to You and press **Clear the bottlenecks** in the Desk agent. Approve a step or copy a check-in draft.

All data in the demo is fictional.

## Challenges

- Stopping the AI from guessing. Its output passes through code checks that blank any owner or date the notes don't support.
- Keeping sealed items sealed in every view, the brief and the AI summaries, not just on the board.
- Making sure two people acting at once, or a double tap, never creates duplicates or overwrites newer work.

## What's next

Otter, Fireflies and Fathom as meeting sources; the quick yes and AI activity record kept on the server so they follow a person across browsers; HR playbooks and an HR calendar; and a multi-client mode for HR consultants.

## Market and business model

[Amith's numbers, each with a source link. Do not submit numbers without a source.]

## Team

[Names and roles]

## Backup submitter checklist (Sat night)

- [ ] This file filled in, with no brackets left
- [ ] Live link opens with no login wall, on laptop and phone
- [ ] Loom link opens and plays with audio
- [ ] Deck link opens for anyone with the link
- [ ] Submission form fields copied from this file
- [ ] Backup submitter has the form link and confirms they can open it
