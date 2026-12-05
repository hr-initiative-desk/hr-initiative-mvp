# Submission pack

Ready-to-paste answers for the hackathon submission form, plus everything the backup submitter needs. Items in [brackets] are still to fill. Check every answer against the live app on Saturday night before freeze, and cut anything that is not true on the day.

Deadline: Sun Dec 6, 10:00 AM ET. Team target: submit by 9:30 AM ET.

## Links

| What | Link | Status |
|---|---|---|
| Live demo (open, no sign in) | https://hr-initiative-mvp.vercel.app/?demo=1 | Live |
| Code | https://github.com/hr-initiative-desk/hr-initiative-mvp | Public |
| Loom walkthrough, about 5 min | [Loom link] | Recorded Sat night |
| Deck, 8 slides | [Deck link] | Final Sat night |

Track: Task Management App.

## Project name

HR Initiative Desk

## Tagline (one line)

Meeting notes in, approved HR action items out, with sensitive items sealed.

## Short description (about 50 words)

HR meetings end with a dozen promises and nobody writing them down. HR Initiative Desk reads the meeting, drafts the action items, fills an owner or date only when someone said it, seals anything sensitive automatically, and lets a person approve every item before it reaches the team board.

## The problem

HR is the only team whose meetings mix routine work and protected information in the same breath. "Send the enrollment reminder" sits one sentence away from "Jordan needs leave paperwork." A shared task board can't tell them apart, so HR leads keep the sensitive follow ups in a notebook or in their head. Those are often the ones with legal deadlines, so the most important promise in the meeting is the one least likely to be tracked.

## What we built

One meeting moves through five stations:

1. **Capture:** paste meeting notes, or type them in the meeting room.
2. **Read:** the AI proposes action items. It fills an owner or due date only when the notes state one, and shows the sentence each item came from.
3. **Check:** anything about one person's pay, leave, health, discipline or an investigation is sealed automatically. A keyword net double checks the AI and can only make an item more private.
4. **Approve:** a person reviews every proposal, fills the blanks and approves.
5. **Board:** approved items land on the board. Every move is logged and can be undone.

Around that flow: a Today page with a Monday brief that never reads sealed work, Ask the desk for plain questions, a pressure map and top three for the week, an accountability web (counts of cards, never ratings), and a guided tour.

## What makes it different

- **Every owner and date the AI fills has a source sentence.** If nobody said it, the field stays blank and is flagged for a person.
- **Proof that sealed stays sealed.** Switch "Viewing as" to a colleague and the sealed work disappears on every page. It is filtered where the data is read, not hidden on screen.
- **Red lines built into the data model.** No field exists to score or rank an employee. Nothing reaches the board or is sent anywhere without a person saying yes.
- **Built not to break.** If the AI fails, a built-in reader takes over, and nobody loses their notes.

## How we built it

Next.js on Vercel, Convex for live data and the sealed rule in every query, Clerk for sign in with an open guest demo, Anthropic Claude for reading (OpenAI optional, with a built-in reader as the fallback), and LiveKit for the live audio room [confirm status Sat night: live, or in progress]. Safety rules were written as tests first. Every feature got a fresh code review. [Test count from the last BUILD_LOG row] tests passing, 0 accessibility violations in the axe sweep, and the demo flow runs end to end at laptop and phone width.

## How judges should test it

1. Open the live demo link. The demo desk loads with five fictional HR projects.
2. On **Intake**, load the sample notes and read them. Look for the blank owner, the source sentence and the sealed proposal.
3. Approve an item, then move a card on **Work** and undo it.
4. On **People**, switch "Viewing as" to a colleague. The sealed work is gone everywhere.

All data in the demo is fictional.

## Challenges

- Stopping the AI from guessing. Its output passes through code checks that blank any owner or date the notes don't support.
- Keeping sealed items sealed in every view, the brief and the AI summaries, not just on the board.
- Making sure two people acting at once, or a double tap, never creates duplicates or overwrites newer work.

## What's next

Imports from Otter, Fireflies and Fathom; HR playbooks and an HR calendar; voice answers from the desk; and a multi-client mode for HR consultants.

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
