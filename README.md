# HR Initiative Desk

**Meeting notes in, approved HR action items out.** Owners and dates are filled only when someone actually said them. Sensitive items go to a sealed lane. You set how much the AI does for you (Suggest, Fill in or Auto); sealed and one person work always waits for a person, and every change can be undone.

**Live demo (no sign in, all fictional data):** https://hr-initiative-mvp.vercel.app/?demo=1

**Judges, start here:** [/judges](https://hr-initiative-mvp.vercel.app/judges), a short walkthrough in order, with what a sign in adds and how to get access.

**Tour the features:** [/features](https://hr-initiative-mvp.vercel.app/features) (every feature as a playable card) and [/welcome](https://hr-initiative-mvp.vercel.app/welcome) (the landing page).

**Watch the 80 second intro:** [media/hr-initiative-desk-intro.mp4](https://github.com/hr-initiative-desk/hr-initiative-mvp/blob/main/media/hr-initiative-desk-intro.mp4) (plays in the browser, narrated, fictional data only).

Built for the Outskill hackathon, Task Management App track. Originated by Mohales Deis of CrackedHR (credit in [Team](#team)).

## The problem

HR is the only team whose meetings mix routine work and protected information in the same breath. "Send the enrollment reminder" sits one sentence away from "Jordan needs leave paperwork." A shared task board can't tell them apart, so HR leads keep the sensitive follow ups in a notebook or in their head. Those are often the ones with legal clocks. For example, under the FMLA an employer generally owes a leave eligibility notice within five business days of learning an employee may need leave ([29 CFR 825.300](https://www.ecfr.gov/current/title-29/subtitle-B/chapter-V/subchapter-C/part-825/subpart-C/section-825.300)).

The most important promise in the meeting is the one least likely to be tracked.

## Who it's for

- **The HR lead or generalist** at a 50 to 500 person company who runs open enrollment, onboarding and policy rollouts with a small team.
- **Their teammates** (benefits, payroll, recruiting) who need to see what's theirs without seeing what's confidential.

It is **not** for scoring or evaluating employees. Ever.

## How it works: one meeting, five stations

| Station | What happens |
|---|---|
| 1. Capture | Paste meeting notes, or type them in the meeting room and send them to the desk. |
| 2. Read | The AI proposes action items. It fills an owner or a due date only when the notes state one, and shows the exact sentence each item came from. |
| 3. Check | Anything about one person's pay, leave, health, discipline or an investigation is sealed automatically. A keyword net double checks the AI. It can only make an item more private, never less. |
| 4. Approve | The AI help level decides what happens by itself. At Suggest and Fill in a person approves; at Auto routine cards land after a hold with Stop, and sealed, one person, flagged and outbound work still waits. Suggested roles (Responsible, Approve, Support, Consult, Inform) show on each card. |
| 5. Board | Approved items land on the board. Every move is logged, and undo adds a new event instead of erasing history. |

## What's on the desk today

- **Sprig and the AI help dial:** Sprig is the desk's guide. Suggest walks you through, Fill in asks one yes, Auto does routine work one card at a time with Stop and Undo, decided by a risk heat map. She can pop out as her own window or desktop app.
- **Today:** a ring per project that draws its progress, what is waiting for your approval, gaps that need a person, and a Monday brief built from shareable work only. You can copy it, or turn on the Monday 8 AM brief by Slack or email (owner only, off until switched on, shareable work only).
- **The Desk:** one box on Today for questions and jobs, typed or by voice. Plain questions ("what is due this week") are answered instantly from shareable cards, with no model. Jobs ("clear the bottlenecks") go to the agent, which reads the board with its own tools, plans steps and drafts check-ins; every step waits for your yes, or Approve all with Undo all. Stop or Esc cancels anything mid-run, and the voice reads only the answer.
- **Follow-ups and the overnight desk:** late or soon due work on the shareable board gets a kind nudge to its owner, quoting the notes it came from. Each draft waits for your Approve, and you send it yourself. Once a day the overnight desk lines up the drafts and lists what changed since your last visit.
- **Connect Claude or ChatGPT:** the desk is a remote MCP server (`/api/mcp`). Make a revocable key in Settings and ask Claude "what do I owe this week?". It reads shared cards only (never sealed ones), and anything it suggests waits for your yes. See [docs/MCP.md](docs/MCP.md).
- **Usage, cost and time saved:** Settings shows real token counts, cost per approved card and estimated time saved. Counts only, never a per-person view.
- **Documents, reminders and calendar:** cards that need a document get a real 1 to 9 page template with your company name on it; a bell lists reminders, with calendar file downloads and optional Google Calendar sync.
- **Guides, Roadmap, sitemap:** `/guides` has real screenshots and tips, `/roadmap` shows where the build stands, `/map` lists every page.
- **Meeting sources:** connect Granola or Tactiq once (over their MCP servers, signed in as you). The desk lists new meetings every five minutes; you tick the ones worth reading. Nothing is read without your pick unless you turn auto-read on.
- **Intake:** paste notes or import a file (Tactiq, Granola, captions, Markdown), review proposals, and a due radar of open work. After five clean approvals in an HR area, the desk offers a quick yes for that area; sealed and personal items always stay one at a time.
- **Work:** the board, a calmer card view, a pressure map (how soon work is due against how many people it names) and the top three this week. Every card keeps its source sentence, its HR area and what it waits on.
- **People:** an accountability web showing who carries what by role. The number is a count of cards, never a rating.
- **View as a colleague:** switch viewers and the sealed work disappears on every page. It is filtered where the data is read, not hidden on screen.
- **Settings:** HR areas (nine built in, add your own), team roles, and "What the AI did": every AI call with what it caught and what people decided, counts only.
- **Everywhere:** Ctrl K (Cmd K on a Mac) to search and jump, Simple and Full views, a two minute guided tour, and a landing page at `/welcome`.
- **Meeting room:** signed in, live audio with one mic per person and every line tagged by name, room invites and scheduling ahead; guests get the notes-only room with browser dictation. Send the notes to the desk in one click.

## Red lines (enforced in the code and the tests)

1. **No judging people.** The AI never scores, ranks or recommends action on an individual employee. The data model has no field to hold one.
2. **Sealed stays sealed.** Sealed items are visible only to their creator and the people they invite. AI summaries never read them.
3. **Approval by risk.** The AI help level and the approval heat map decide what runs by itself (D-006, `docs/product/approval-heat-map.md`). At Auto, routine low and medium risk cards land after an 8 second hold with Stop. Sealed, one person, flagged and outbound work always waits for a person, and nothing is sent anywhere without a yes.
4. **Fictional data only.** Every name in this repo and the demo is made up.

## Try it in 3 minutes

1. Open https://hr-initiative-mvp.vercel.app/?demo=1. The demo desk loads with four fictional HR projects.
2. Go to **Intake**, load the sample notes and read them. Look for a blank owner, the source sentence and the sealed proposal.
3. Approve two items, then go to **Work** and move a card. Undo it from the toast or from History.
4. Go to **People** and switch **Viewing as** to a colleague. The sealed work is gone everywhere.
5. Set **AI help** to Auto, go to **Today** and press Sprig, do it. Press Stop any time. Then open the Monday brief and copy it.

If something looks off, open Settings, reset the demo, then load the demo desk again.

## How it's built

| Piece | Choice | Why |
|---|---|---|
| App | Next.js on Vercel | One deploy. Server routes keep API keys off the browser. |
| Data | Convex | Live updates to every open browser. The sealed rule is enforced in every query from the signed-in identity. |
| Sign in | Clerk | Real identities, so sealing has an owner. Guests never hit a sign-in wall. |
| AI | OpenAI reads on the live demo; Anthropic Claude works too when a key is set (by default Sonnet reads notes and Haiku does light jobs, never Opus) | Structured output, then code checks that blank any owner or date the notes don't support. If the AI fails, a built-in reader takes over, and your notes are never lost. Notes are never rerouted to a vendor you didn't pick. |
| MCP | Our own server at `/api/mcp` | Claude and ChatGPT read shared cards and suggest work; they cannot approve, seal or send. |
| Live audio | LiveKit | One mic track per person, so every line is credited to the right speaker. Live for signed-in users; the notes-only room is the guest fallback. |

**Quality checks:** safety rules are written as tests first, then the code is made to pass. Every feature gets a fresh code review. The suite has 1,869 passing tests on main (Dec 6), the latest accessibility sweep found 0 violations on every page and state (light and dark, laptop and phone), the end-to-end demo flow and the Sprig, settings, polish and deadline checks run at phone, laptop and 27 inch widths, and an eval runner (`npm run eval`) scores the reader against fixtures with a CI ratchet.

## Run it locally

You need Node.js.

```
npm install
npm run dev
```

Open http://localhost:3000. With no keys set, the app runs as a guest demo in your browser with the built-in reader. To connect Convex, Clerk, Claude or LiveKit, follow `docs/VERCEL_SETUP.md`. Never commit keys.

To run everything on your computer (database, sign-in, voice and AI) or switch to a cloud database, use `npm run dev:local` or `npm run dev:cloud`: see `docs/LOCAL_DEV.md`.

Before opening a pull request, run:

```
npm run verify
```

It runs the typecheck, lint, the no-long-dash check, the assignments check and the tests. CI runs the same check.

## Project docs

- `docs/product/`: the team brief and the PRD (standalone HTML)
- `docs/PLAN.md`: the plan and the three founding decisions
- `docs/contracts/`: the sealed lane and extraction rules
- `docs/CHANGELOG.md`: what shipped, in order
- `docs/DEMO_SCRIPT.md`: the demo script (about 5 minutes), with reset steps
- `docs/BRAND.md`: the logo and Sprig files (`public/brand/`), vector and 4096 px transparent PNG
- `docs/GOOGLE_CALENDAR.md`: switching on Google Calendar sync
- `CONTRIBUTING.md`: how to add to the project

## Team

[Group 40 Cohort EST]

HR Initiative Desk was originated, designed and built by **Mohales Deis** (CrackedHR, Deus Labs). Teammates in the cohort contributed ideas and feedback. MIT License: if you reuse or fork it, please keep this credit and the copyright notice.
