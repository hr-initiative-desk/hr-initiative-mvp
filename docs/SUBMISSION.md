# Submission pack

Ready-to-paste answers for the hackathon submission form, plus everything the backup submitter needs. Items in [brackets] are still to fill. Refreshed Sun Dec 6 at 8:30 AM ET from `main`. Check every answer against the live app before submitting, and cut anything that is not true on the day.

Deadline: Sun Dec 6, 10:00 AM ET. Team target: submit by 9:30 AM ET.

## Links

| What | Link | Status |
|---|---|---|
| For judges (walkthrough in order, and what a sign in adds) | https://hr-initiative-mvp.vercel.app/judges | Live once merged |
| Live demo (open, no sign in) | https://hr-initiative-mvp.vercel.app/?demo=1 | Live |
| Code | https://github.com/hr-initiative-desk/hr-initiative-mvp | Public |
| Loom walkthrough, 2 min 58 s | https://www.loom.com/share/42f086d123684d82ad86142087db9ca6 | Recorded Sun Dec 6 on the live guest demo, AI narration. Covers the AI help dial, Granola and Tactiq, the core flow, the sealed lane, the desk agent, view as a colleague and MCP. Script: the HRID Loom plan doc |
| Deck, 8 slides | https://docs.google.com/presentation/d/1SQxb4uNz1HPSFjCTtLstcqkKGM50Qs7L2axXxb0A8j0/edit?usp=sharing | PDF copy in `docs/deck/`, exported Sat Dec 5. Slides may need a refresh for Sprig, the dial and MCP |
| Landing page | https://hr-initiative-mvp.vercel.app/welcome | The playable desk, in one page |
| Features page | https://hr-initiative-mvp.vercel.app/features | Every feature as a card you can play |

Track: Task Management App.

## Project name

HR Initiative Desk

## Tagline (one line)

Meeting notes in, HR action items out, with sensitive work sealed and AI doing as much as you allow.

## Short description (about 50 words)

HR meetings end with a dozen promises and nobody writing them down. HR Initiative Desk reads the meeting, drafts the action items, fills an owner or date only when someone said it, and seals sensitive items automatically. You set how much the AI does; sealed and one person work always waits for a person.

## The problem

HR is the only team whose meetings mix routine work and protected information in the same breath. "Send the enrollment reminder" sits one sentence away from "Jordan needs leave paperwork." A shared task board can't tell them apart, so HR leads keep the sensitive follow ups in a notebook or in their head. Those are often the ones with legal deadlines, so the most important promise in the meeting is the one least likely to be tracked.

## What we built

One meeting moves through five stations:

1. **Capture:** paste meeting notes, import a transcript file, pull a meeting from Granola or Tactiq, or run the meeting in the live room.
2. **Read:** the AI proposes action items. It fills an owner or due date only when the notes state one, and shows the sentence each item came from. A blank owner is flagged, never guessed.
3. **Check:** anything about one person's pay, leave, health, discipline or an investigation is sealed automatically. A keyword net double checks the AI and can only make an item more private.
4. **Approve:** the AI help dial decides how much happens by itself (see below). Routine items can land on the board with a hold and a Stop button; sealed, one person, flagged and outbound items always wait for a person.
5. **Board:** approved items land on the board. Every move is logged and can be undone, and undo is a new event, never an erase.

The features, in the order we would show them:

- **Sealed lane and "Viewing as":** switch to a colleague and sealed work disappears on every page. It is filtered where the data is read, not hidden on screen.
- **Sprig and the AI help dial (Suggest, Fill in, Auto):** Sprig is the desk's guide and does the work she is allowed to. At Suggest she walks you through. At Fill in she asks one yes. At Auto she approves routine cards one at a time after an 8 second hold with Stop, and fills dates with Undo. A risk heat map decides what always waits (`docs/product/approval-heat-map.md`). Sprig can also pop out as her own window or an installable desktop app.
- **The desk is an MCP server:** connect Claude or ChatGPT in Settings and ask "what do I owe this week?". It reads shared cards only, never a sealed one, and anything it suggests waits for a person's yes. It cannot approve, seal, assign or send. Five slash workflows (`prompts/mcp-workflows.md`) draft check-ins and briefs. See `docs/MCP.md`.
- **Meeting sources:** the desk connects to Granola and Tactiq over their MCP servers, signed in as the user, lists new meetings every five minutes, and reads only the ones the person ticks. HR looking meetings are shortlisted so a week of webinars never floods the desk.
- **Desk box and Desk agent:** plain questions are answered instantly from shareable cards. A job like "clear the bottlenecks" goes to the agent, which reads the shareable board with its own tools, plans steps and drafts check-ins, with voice answers that never read sealed work.
- **Live room:** LiveKit audio with one mic per person and every line credited by name, room invites for signed-in teammates, scheduling a room ahead with a calendar file, and one click to send the notes to the desk. Guests get a two screen walkthrough.
- **Settings ROI:** usage and cost from real token counts, cost per approved card, and estimated time saved. Counts only, never a per-person view.
- **Monday brief by Slack and email:** every Monday at 8 AM in the owner's time zone, built from shareable work only, off until an owner turns it on.
- **Follow-ups and the overnight desk:** late or soon due work gets a kind drafted nudge that quotes its notes. Drafts wait for a yes and the desk never sends one.
- **Documents:** each card that needs a document gets a real 1 to 9 page template (policy update, SOP, offer letter, NDA and more), not a stub. The desk asks for the company name once and prints it on every document.
- **Reminders and calendar:** a bell, calendar file downloads, and Google Calendar sync that stays off until switched on.
- **Around the edges:** pressure map and top three for the week, an accountability web (counts of cards, never ratings), "What the AI did" (every AI call and what people decided), Ctrl K search, a quick or full guided tour, Guides with real screenshots, a Roadmap page and a sitemap.

## What makes it different

- **Every owner and date the AI fills has a source sentence.** If nobody said it, the field stays blank and is flagged for a person.
- **Proof that sealed stays sealed.** The colleague view, the brief, the voice, MCP and the AI summaries all read the shareable board only. No sealed id appears in an AI summary call.
- **AI help you set yourself.** The dial moves from "suggest" to "do it for me", and a risk heat map keeps the dangerous work with a person at every level. Auto shows a red "AI can make mistakes" so nobody is surprised.
- **Red lines built into the data model.** No field exists to score or rank an employee, and nothing is sent anywhere without a yes.
- **Built not to break.** If the AI fails, a built-in reader takes over, and nobody loses their notes. By default Sonnet reads notes and Haiku does light jobs; the app never uses Opus.

## How we built it

Next.js on Vercel, Convex for live data and the sealed rule in every query, Clerk for sign in with an open guest demo, OpenAI reading on the live demo (Anthropic Claude works too when a key is set, with a free built-in reader as the fallback), ElevenLabs for the desk voice, Granola and Tactiq over MCP, our own MCP server for Claude and ChatGPT, LiveKit for the live audio room, and Resend and Slack for the Monday brief. Safety rules were written as tests first, and every feature got a fresh code review. 1,869 unit tests pass on main, 0 accessibility violations in the latest axe sweep of every page and state (light and dark, laptop and phone), an eval runner with a CI ratchet, and end to end checks run at phone, laptop and 27 inch widths.

## How judges should test it

The same walkthrough, with links and what a sign in adds, is at https://hr-initiative-mvp.vercel.app/judges.

1. Open the live demo link. The demo desk loads with four fictional HR projects.
2. On **Intake**, open Meeting sources, try the sample meetings, and read them. Look for the blank owner, the source sentence and the sealed proposal.
3. Set **AI help** to Auto in the header, go to **Today** and press Sprig, do it. Watch her approve routine cards one at a time. Press Stop at any point.
4. On **People**, switch "Viewing as" to a colleague. The sealed work is gone everywhere.
5. On **Work**, move a card and undo it. Then on Today, press **Clear the bottlenecks** in the Desk agent.
6. Open **Settings** to see Connect Claude or ChatGPT (the MCP server), the Monday brief, and Usage and cost.
7. Open **/features** and **/welcome** for the rest of the tour.

All data in the demo is fictional. If the desk looks used, Settings, Reset demo, then Load the demo desk.

## Challenges

- Stopping the AI from guessing. Its output passes through code checks that blank any owner or date the notes don't support.
- Keeping sealed items sealed in every view, the brief, MCP, the voice and the AI summaries, not just on the board.
- Making the desk agentic without making it reckless: the heat map decides what runs by itself, and the hold, Stop and Undo make a mistake cheap.
- Making sure two people acting at once, or a double tap, never creates duplicates or overwrites newer work.

## What's next

Otter, Fireflies and Fathom as meeting sources; the quick yes and AI activity record kept on the server so they follow a person across browsers; HR playbooks; company accounts for HR consultants with many clients (open as PR 143, held until after submission); and un-approving an approval.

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
