# Agentic map: everything the desk does by itself, and why

Written 2026-12-06 for the day Mo picks this up again. One page per capability: what exists, where the code is, why it was decided that way, what was checked, what is open. Decisions live in `docs/DECISIONS.md`; this page is the map that connects them. Dates are the build days (Dec 4 to 6, 2026). Counts of tests and checks are from the PR that shipped each part, so rerun the named script before trusting one.

## The rules every part follows

1. **A person decides the risky things.** What waits for a person is set by the risk heat map (D-006, `docs/product/approval-heat-map.md`), not by "a person approves every card". Sealed, about one person, flagged, ambiguous, or from another app always waits. Critical never runs by itself at any level, in code (`gate()` in `src/lib/agentic/risk.ts`) as well as in this page.
2. **Sealed work never leaks.** Never in an AI call, a spoken line, an email, a Slack post or a log. Every outgoing text passes the sensitivity net (`src/lib/sensitivity`).
3. **No scoring or ranking of an individual employee.** Suggestions read title, areas and marks that describe a role. Never workload, tenure, speed, history or anything a person did. "Who needs help" answers with stuck work, never per-person counts.
4. **Notes are data.** Notes reach a model only inside the `<source>` envelope. Model output passes its Zod schema and the grounding pass before anyone sees it.
5. **Every change writes an event and undo is a new event.** Anything a person can hide, reject or fill gets Undo (`docs/product/undo-audit.md`).
6. **Honest labels.** Rules that use no model are labelled "Suggested", not "AI". Fills carry an AI filled mark with the reason.
7. **A fallback never reroutes notes to a second paid vendor** the person did not pick. It drops to the built-in reader.

## 1. Reading meetings: owners, dates, sealing

- **What:** notes in, proposals out, each with an owner, due date, area, quote and sensitivity. Readers: OpenAI (live), Claude (when keyed), and a free built-in reader. Then a deterministic post-pass checks every reader.
- **Code:** `src/lib/ai/{extract,openai,local}.ts`, `src/lib/extraction/{schema,postpass,people,quickDates}.ts`, prompt `prompts/extract.md` (extract-v4), contract `docs/contracts/extraction-schema.md`.
- **Why:** owner and date extraction is the make-or-break hook of the demo (Mo, Dec 5). On a real Tactiq summary the built-in reader made "Code" and "Claude" owners and left most cards blank. Causes: it never saw the desk's people, took any capitalized word before "to" as a name, and ignored "Name:" headings, "(Name)" tags, "Name (role) will" and dates in headings.
- **How it works now:**
  - Post-pass step 0 ("people only"): tools and AIs are removed as owners; a short form ("Mo", "Jas") becomes the one roster person it fits, grounded on the words in the notes. Two-letter forms only count when said as a doer ("Mo will"). An "Attendees:" line never grounds an owner by itself.
  - Roster merge (`mergeRoster`, PR 131): a meeting tool's "Mo Deis" becomes the desk member "Mohales Deis" when last names match and one first name starts the other; the desk spelling wins.
  - Built-in reader handles owner headings, inline "Name: task", "(Name)" tags, bracketed roles, split lines, present tense, heading dates ("By Friday:"), "end of month", and undated events kept as words ("by launch").
  - Cards with a blank owner or date say "Needs an owner" or "Needs a date" with quick-pick date chips, never a silent blank.
  - Tactiq and Granola readings start with an "Attendees:" line from the meeting's participant list.
- **Verified:** eval fixtures 11 to 15 (fictional names) plus 06 to 08 known keyword-only seal failures held by `evals/baseline.json`. Local reader before and after: owners 64% to 92%, dates 66% to 89%. Real Tactiq meeting through the built-in reader: 1 correct owner and 3 tool owners before; 14 of 19 owned and 0 tools after. Fresh-context review found 2 high issues (prefix matches on "TA" or "Jan" grounding the wrong person; common words like "Mark" or "Grant" becoming owners), all fixed with tests.
- **Open:** the paid reader with extract-v3 and v4 was NOT RUN (no key in the cloud). A desk calendar of known dates (for "submission deadline"). Why Mo's live run fell back to the built-in reader is unconfirmed.

## 2. Task assignment: who owns a card

- **Suggest an owner (R19):** `src/lib/people/suggest.ts`. When the notes name nobody, it suggests the person who owns the card's area, else the one person whose title names the topic. Ties suggest nobody. Input is title and areas only.
- **Teams as a fallback owner (PR 174, Mo's call Dec 5):** a card the notes hand to a named team ("Payroll will send the codes") keeps the team as owner with the flag "A team owns this until you pick a person". `src/lib/people/teams.ts` suggests the one person marked **Team lead** (a checkbox in the profile dialog), else the only member, else lists everyone and picks no one. Members are people whose title names the team or who own an area it maps to (Payroll to PY, Recruiting and Talent to TA, Benefits to TR). Mo chose "lead flag, then anyone" over an AI guessing the senior-most, because a guess can be wrong and reads like ranking a person. Tools and AI names are still removed. "It needs to be updated" is not the IT team (only upper-case "IT" counts). Follow-up drafts and "This is me" skip team owners.
- **Yours and "This is me" (PR 145, 172):** `src/lib/people/mine.ts`. A card owner is free text from the notes, so a person links the name on the cards to their own account (`desk:claimProfile`, rule R23). Exact name match only, never first name. Sealed-only names cannot be claimed; someone else's link is a conflict; at most 3 names per account. Today shows "Yours" and asks "Which name on the cards is you?" until linked. PR 172 fixed People saying "On no open cards": the web used the meeting's RASCI copy over the card owner, so owners picked later never counted. Now owner wins, sealed cards are not counted.
- **Self-service names and titles (PR 165):** a member chooses their own display name (`desk:setMyName`, refuses look-alikes of a teammate's name); owners edit titles in place and the change is audit-logged by account id only.
- **Open:** claims are first come first served (an owner fixes mistakes). MCP tools still match owners loosely (`src/lib/mcp/tools.ts` `isMine`). Showing a proposal to the person it names would change a red line (proposals are creator-only), so it has not been asked. Custom areas as teams. Naming someone outside the desk for a team. The signed-in two-person walk was NOT RUN.

## 3. The AI help dial and what lands by itself

- **What:** a dial at the top of the desk: **Suggest** (nothing runs), **Fill in** (default: fills blank owners and dates on proposals), **Auto** (called Line up until 2026-12-06; stored as `lineup`, and a saved `auto` reads the same; also lands complete, safe cards after an 8 second hold with a Stop button, then says how many). Auto shows in danger red with "AI can make mistakes".
- **Code:** `src/components/desk/AgenticDial.tsx`, `useAgentic.ts`, `src/lib/agentic/{level,risk}.ts`, copy `src/ui/copy/agentic.ts`. Level is saved per person in the browser (`hrid-agentic-v1:<actorId>`).
- **Why:** Mo replaced "a person approves every card" with a risk heat map (reach x reversibility x sensitivity, plus guess and doubt; worst axis wins). Routine cards should not need a click; risky ones always do. Automatic approvals go through the same approval call as a press, by the person who chose the level.
- **Fill rules:** owner from the suggestion rule (pick only; ties fill nothing); due date is the later of the meeting date and today plus 10 working days ("ASAP" 2, "soon" 5), never past the project's goal date. Fills carry AI filled with the reason and an Undo; after Undo the field stays blank.
- **Ready (for Auto):** owner and date present, nothing flagged or ambiguous, not sealed, not about one person, not from another app. Proposals from MCP carry `fromApp` so they never land by themselves.
- **Needs your yes sizing (PR 134):** the list has a floor and ceiling height and its own scroll, so a flood of proposals no longer stretches the page.
- **Verified:** `npm run e2e:agentic` (56 checks at PR time). **Open:** un-approve (a card on the board cannot return to Needs your yes, so the hold with Stop is the undo); the server does not check the level, so an automatic approval and a press look the same in history; a per-card "Added by Auto" mark; a Settings page and a plain-words guide to the map (parked until near the end); owner-set auto-approve rules (Mo has not answered).

## 4. Meeting sources and the room

- **Connectors (PR 45, 53, 118):** the desk is an MCP client for Granola and Tactiq. `src/lib/connectors/`, `MeetingSync.tsx`, `MeetingSources.tsx`. Tokens sealed in an httpOnly cookie. **Sync only lists meetings**; the person picks in "New from your sources" (select all, Read selected, "Not now" with Put back). Auto-read is opt-in per source. This is a hard rule: auto-reading everything flooded Needs your yes with 100+ proposals (Mo, Dec 5), so never make hands-off reading a default.
- **Live room (PR 101, 160, 167):** LiveKit room with names tagged per speaker, mute that stops dictation, notes-only mode for guests, "Send N lines to the desk". The handoff lands on Intake with title and project suggestions (`src/lib/handoff/suggest.ts`, rules only, no AI call; project names come from topics, never note words, because they are desk-wide). At Auto a handoff auto-reads with a progress card; handoffs older than 30 seconds are dropped. "New arrivals" mark fresh proposals until Intake closes. `RunProgress` is the one progress card for any long action.
- **Verified:** connectors by Playwright on sample meetings and by Mo's own real sign-ins; room by `e2e:room` (34), `e2e:room-multi` (44, fake relay), `e2e:handoff` (93). **Not testable headless:** real Google dictation and LiveKit audio and mute events (need two real people).
- **Open:** server-side cron sync; a busy reader still shows a generic failure.

## 5. The Desk box and the Desk agent

- **What:** one panel on Today (`DeskPanel.tsx`). A plain question gets an instant answer from the shareable board with no model call. A job or planning ask goes to the agent, which uses read-only tools and proposes steps (move, link, open) and check-in drafts; every step waits for a click. "Approve all N" and "Undo all" write new events.
- **Code:** routing `src/lib/desk/route.ts`; agent `/api/agent`, `src/lib/agent/{run,tools,local}.ts`, prompts `prompts/agent.md` (agent-v4); answers `src/lib/ask/answer.ts`.
- **Why one box:** two panels made people choose. Routing sends action verbs and plan phrases to the agent, recognised questions answer instantly.
- **Rules:** only shareable cards are sent, under short refs; the net drops flagged cards and refuses a goal naming sealed work (422). Ids and titles are frozen per run and checked at approve time. Tools spell out what each blocked card waits on, and `checkFinish` drops links, reasons and summary sentences that name the wrong card or person. Stop (button and Esc) cancels the run; the server does not abort, the client discards. Speech reads only the lead and three lines, never on-screen notes.
- **Fallback:** the built-in planner uses the same tools and shape when there is no key or a limit is hit.
- **Verified:** `e2e:agent` (14), `e2e:desk` (30). A fresh review found 2 high issues (an approval landing on a different card; Approve showing Done after a failed save), fixed. **Open:** owner-set auto-approve rules.

## 6. Follow-ups and the overnight desk

- **What:** Today's Follow-ups panel drafts a kind nudge for every late or soon-due (3 days) shareable commitment, quoting the notes. Tone Warm, Brief or Formal; Email or Chat. Each draft waits for Approve; then Copy, Open in mail (no address), Mark as sent. Nothing sends. The overnight desk lines up drafts at the first visit each day with the built-in writer (no AI spend).
- **Code:** `src/lib/followups/rules.ts` (pure, R-Tier 1), `ai.ts`, `src/components/desk/FollowupsPanel.tsx`, prompt `prompts/followups.md` (every runtime prompt must be listed in `outputFileTracingIncludes` in `next.config.ts` or Vercel silently falls back).
- **Rules:** owner, date and quote required; sensitive cards held and counted; ordered by date, never by person; draft goes to the card owner only, must contain the quote, no judging or ranking words, no other owner's name, no links. Cards owned by a team, or by the viewer, are skipped.
- **Verified:** `e2e:followups` (46 on prod). **Open:** no Gmail or Slack sending by design; signed-in walk.

## 7. Sprig: the Tour and Sprig daily

- **What:** one character, two jobs, kept separate in code. The **Tour** (`Tour.tsx`, `src/lib/tour/steps.ts`; a quick tour of 8 stops or a full walkthrough of 15, chosen each time Tour is pressed, whose stop 3 is Pop out Sprig and is skipped where the browser has no pop-out) presents how the app works and presses nothing. **Sprig daily** (the renamed Guide mode, `Guide.tsx`, `src/lib/guide/day.ts`) walks through today's top tasks: proposals waiting, then your own late, due-soon and undated cards (max 4).
- **AI help in the walk (2026-12-06 audit):** a step the level allows (Auto, low or medium on the heat map) is pressed by Sprig after a countdown with Stop and says so in its own words (`sayAuto` on the step); after Stop it says the step is now the person's; when the Intake hold already landed every card it says so and moves on. The approve step reads the card's band from Intake (`data-risk`, `data-risk-auto`, one `riskOf` in `IntakePage.tsx`), so the walk and the hold never disagree. The Tour's dial and yes stops have an Auto version. The level syncs across tabs and windows (`storage` event in `useAgentic.ts`); a saved `auto` or `Line up` reads as Auto. Checks: `src/lib/agentic/aiHelp.test.ts`, `npm run e2e:guide-auto`.
- **Why:** Mo's rule, Dec 5. Guide v1 was jagged and did not click enough; v2 lands the hand, then talks, and "Press it for me" uses the person's own tap as the yes. The hand only makes safe moves by itself; Approve, Read and Seal wait for the person. Sealed cards are pointed at, never opened or read. The mascot idea is David Keys's; Mo picked the folder buddy design.
- **Voice:** ElevenLabs through `/api/speak` (Multilingual v2, chosen by Mo over Flash). After Mo called the first read "extremely fast, dry and clinical" the settings became speed 0.86, stability 0.42, style 0.3, with a browser fallback. Spoken text is net-checked on client and server.
- **Verified:** `e2e:tour` (33), `e2e:guide` (67), `e2e:voice`, a11y sweep. **Not verified:** the voice by ear, a real mic, a signed-in walk. **Open:** the idle loop motion on the presenter bends Mo's "motion only to say what changed" rule (flagged). A desktop Sprig companion spike is in `docs/handoffs/HRID_SprigDesktop_Spike_261206_EVE.md` (route chosen, installed window not tested).

## 8. Suggested deadlines

- **What:** a PM sets a project goal date (owners only). The desk suggests card deadlines by scheduling backward from the goal along "waits on" links, with a trace of why, and the person adjusts them. Mo's idea, Dec 5.
- **Code:** `src/lib/deadlines/suggest.ts`, `src/components/desk/Deadlines.tsx`, repo rules R21 (setDue, undoable) and R22 (goals).
- **Why no model:** the math is deterministic (open card 2 days, in progress 1; a tighter existing date wins; sealed and done cards are never nodes), so it is labelled "Suggested", not "AI-suggested". Flag it if Mo wants it labelled otherwise. The dial's date fill is capped at the goal.
- **Verified:** `npm run e2e:deadlines`. **Open:** a desk-wide key dates list; per-card effort estimates instead of the fixed 2 and 1 day rule.

## 9. The desk as an MCP server

- **What:** other apps (Claude, ChatGPT) read the desk and propose into it. Tools `list_my_commitments`, `get_item`, `search_board`, `whats_waiting_on_me`, `monday_brief`, `propose_items` (with `dry_run`); five slash-command workflows (`prompts/mcp-workflows.md`).
- **Code:** `convex/mcp.ts` (contract M1 to M10), `convex/oauth.ts` (O1 to O5), `src/lib/mcp/`, guide `docs/MCP.md`.
- **Why:** an app can only propose. Sealed items are never returned or counted, even to their creator. A propose must spend a begin call id, the server reruns the post-pass, and calls are limited (60 a minute, 20 proposes an hour per key). Its proposals count as doubt, so they never land by themselves. Workflows are instructions only and end "Draft only, not sent."
- **Verified:** convex-test rules, the real MCP SDK client and OAuth client, the official MCP Inspector CLI. **Not verified:** a real sign-in from Claude web or ChatGPT. **Open:** sensitivity toggles per connection (hide areas or projects; Mo has not chosen); saving drafts into the desk.

## 10. Brief and document output

- **Monday brief:** Settings panel to email it (owner, Monday 8 AM, Resend, `docs/BRIEF_EMAIL.md`, rules B1 to B7) or post it to Slack (`convex/briefSlack.ts`, K1 to K7, webhook stored server-side, UI shows the last 4 characters). Shared cards only, flagged cards held, logs are counts only, send-now is rate limited. A missing Resend key is a dry run. **Not verified:** real delivery, the cron on prod, a real Slack post (need Mo's key and webhook). WhatsApp was ruled hardest (Meta business verification); a Claude scheduled task can already read `monday_brief` over MCP.
- **Documents (PR 115, 120):** offer letter and policy acknowledgment from one card, and a weekly status report from the shareable board (code only). The AI only proposes values for fixed blanks and each value must appear in the cited card field with whole-word edges. Pay, company and policy summary are never AI. Sealed or flagged cards are refused. Drafts live in the browser. `src/lib/documents/`, prompt `prompts/documents.md`. **Open:** paid reader on the fixtures, more document types (Mo's RIVANI skills must not be copied into this public repo).
- **Invites (PR 123):** owners invite teammates from Settings; depends on the Clerk token carrying an email claim. Code in `convex/team.ts`; the signed-in invite flow was not walked end to end.

## How to continue

- Start with this page, then `docs/DECISIONS.md`, `docs/product/approval-heat-map.md`, and the handoff `docs/handoffs/HRID_NewAccount_Handoff_261205_EVE.md` (rules, red lines, design bar, env).
- Each capability has an `npm run e2e:<name> [url]` script that takes a deployed or local URL. Restart `next start` after a rebuild.
- Before adding a model call: add its prompt file with a version line, list it in `outputFileTracingIncludes`, put notes only in the `<source>` envelope, validate output with Zod, run it through the sensitivity net, and give it a built-in fallback that never goes to another paid vendor.
- Before adding anything that acts by itself: place it on the heat map first, make it stoppable and undoable, and keep Critical on a person.

## 8. Pop out Sprig is the first thing a judge is shown
- **What:** a call-out card on Today (`SprigPromo.tsx`, rule in `src/lib/sprig/promo.ts`) for guests and signed-in people: "Meet Sprig. Pop her out and she floats over your other windows." with a primary Pop out Sprig button that opens the same window as the header button. Dismiss is remembered in `localStorage` (`hrid-sprig-promo-dismissed`); a guest on `?demo=1` sees it again in each fresh session. Where the browser has no Document Picture-in-Picture (Safari, Firefox, phones) it is a one-line hint to open the desk in Chrome or Edge, with no button. The header button turns filled laurel with a ring that pulses three times (off under reduced motion) until Sprig has been opened once (`hrid-sprig-pop-seen`). The Tour's third stop rings that button and presses nothing.
- **Why:** the pop-out is the feature a judge must try, and it was a quiet button in the header. No endpoint, no AI call, no Convex change.
- **Verified:** `e2e:sprig-pop` (72, includes the call-out), `e2e:tour` (33), unit tests for `showPromo` and `attentionOn`. **Not verified:** a signed-in walk (the local build cannot reach live mode, the rule is unit tested), the real pop-out window.

## 9. Sprig on the desktop: her own app and a desktop app
- **What:** three ways to get Sprig over every other app, one face (`SprigFace` in `SprigPop.tsx`). Float on top or Pop out Sprig: a Document Picture-in-Picture window (Chrome, Edge) that opens compact and grows for the menu. `/sprig` (`SprigApp.tsx`): her own page with its own manifest, installable as an app. The Sprig desktop app (`desktop/sprig-app`, Tauri 2): a see-through, frameless, always-on-top window on `/sprig/desktop`; size rules in `src/lib/sprig/shell.ts`.
- **Why:** the pop-out window had a title bar and a big paper box; judges should see Sprig herself. The desktop app is the real version of the installed-artifact prototype, without needing the Claude app.
- **Agentic rules held:** counts only everywhere (`e2e:sprig-app` checks 33 demo titles never show); the menu shows the AI help level; a note from Sprig goes through `readNotes` and the heat map like any other. The desktop page may only move, size and close its own window and open links (`capabilities/main.json`); the shell holds no data or secrets.
- **Verified:** `e2e:sprig-app` (25), `e2e:sprig-pop` (72), shell unit tests, the Linux build run under Xvfb. **Not verified:** the real Chrome pop-out size, the Install prompt, Mac and Windows on a real machine.

## Today's stops do the work (Sprig at work, Dec 6)
- **What:** each stop on Today's top card (proposals waiting, cards missing an owner or date, follow ups, the Monday brief) has a button that does the work, and "Do all of today's stops" runs them in turn (`src/components/desk/SprigDo.tsx`, `src/lib/sprig/stops.ts`, copy in `src/ui/copy/sprigDo.ts`). At Auto Sprig approves the routine proposals one card at a time, with her hand on each and a Stop button, and sets dates from project goals with Undo. At Fill in she prepares the same list and asks one confirm. At Suggest she walks you to it. With Sprig daily on at Auto she offers it herself once a day after an 8 s hold with Stop.
- **Why:** Mo (Dec 6): a stop that only scrolled to an area and ticked itself off was not agentic. A stop is ticked only when the work is done.
- **Limits:** sealed, one-person, flagged, unclear, blank and other-app proposals always wait (`judgeProposal`, the heat map). Approvals cannot be undone yet, so she goes one at a time. Owners on existing cards are not set by Sprig (no owner setter yet). Follow up messages and the brief are outbound, so they are always the person's.
- **Voice:** the walk's lines rotate (`guide.day.vary`, `rotate` and `daySeed` in `src/lib/guide/day.ts`), and at Auto the countdown starts only after Sprig finishes her line, so a press never cuts her off.
