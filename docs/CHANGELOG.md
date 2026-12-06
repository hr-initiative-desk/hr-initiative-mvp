# Changelog

Append-only. Newest at the bottom. Tags: project: hrid · build_type: micro

## G0 scaffold (2026-12-04)
- Next.js App Router, TypeScript, `src/` directory, ESLint, Tailwind.
- Deus Labs design tokens as CSS variables, light and dark, mapped into the Tailwind theme.
- Cinzel and Source Sans 3 through `next/font/google`.
- Shell page "HR Initiative Desk" with a light and dark toggle and three empty regions: Paste notes, Review proposals, Board (with a sealed lane).
- Gates: `npm run verify` runs typecheck, lint, the no-dash check and vitest. GitHub Actions runs it on pull requests.
- Docs set: DESIGN, CHANGELOG, HANDOFF, build-lessons, BUILD_LOG row.
- Not included, by design: database schema, RLS, prompts, AI code, Supabase or Vercel projects.

## Demo desk (2026-12-04)
- "Load the demo desk" fills the board with the fictional open enrollment kickoff: one card in each lane, a sealed card, and two proposals waiting for review. It uses a cached reading that still runs through the real post-pass and the normal Repo methods, so every rule holds. Safe to press twice.
- Guests can open `/?demo=1` to land on a filled desk (for showcase links and recordings).
- Convex `demo:currentDesk` and `demo:resetDesk` (owner only, `expected` id required): reset archives the shared desk and opens a fresh one with the same members. Nothing is deleted. Saving a meeting on an archived desk is Conflict. Signed-in desks follow the new desk within 15 seconds.
- Fresh review: 0 high; fixed M1 (expected now required), M2 (no full scan: a generation counter), M3 (archived desk refuses new meetings), L1 (concurrent loads share one run). Open: M4 `?demo=1` approves the demo cards on load (guest, fictional, hand-written cards, not AI output) needs Mo's call; L3 `myInvites` still lists old-desk invites after a reset.

## Settings and admin (2026-12-04)
- New Settings page (`/settings`, a link in the rail and a gear on phones), grouped by job: Demo desk (load, guest reset, owner-only "Start a fresh desk" with an inline confirm), Team (desk name, people and roles), AI and privacy (readers on this server, the desk's AI rules, how many visible cards may go into a summary), This session.
- Convex `admin:setRole`, `admin:renameDesk` (owners of the current desk only; a desk always keeps an owner) and `admin:deskPeople` (names and roles only, no counts or scores). Contract A1 to A4 in `convex/admin.ts`, 24 tests written first by a Test Author subagent.

## Projects (2026-12-05)
- The demo desk now holds five fictional HR projects, each read from its own meeting through the real post-pass: 15 cards, 2 sealed, 6 proposals waiting. Desks loaded before keep their first meeting and gain the four new ones.
- Meetings and items carry an optional `project` (R16). Items also keep the RASCI names from their proposal as `roles`. A blank project stays null (shown as "Other work"); it never borrows the creator-only meeting title, and a name the sensitivity net flags is dropped.
- Projects in the rail with open counts, a Projects panel on Today (progress and gaps per project), and a project picker on Today, Intake, Work and People. Picking a project focuses every page on it. Colors come from the project name, so every viewer sees the same color.
- Fresh review: 1 high fixed (meeting title could leak as a project name, now null plus a contract test), 1 medium fixed (a vanished project was still applied to new readings), lows fixed except old demo desks keeping their first meeting without a project (start a fresh desk to fix).

## Ask the desk and top three (2026-12-05)
- Today: "Ask the desk" answers plain questions (what is waiting, bottlenecks, project summary, due this week, open cards by owner, title search) from the shareable board and your own waiting proposals. No model call, nothing leaves the browser. It drops anything not explicitly unsealed before it reads, so a sealed card never appears, even as a search hit. It follows the picked project.
- Work: "Top three this week": open cards due within 7 days (or up to 2 weeks late), soonest first, then the most people involved. Never sealed.
- Fresh review (Sonnet): 0 high, 0 medium; 8 lows fixed (whole-word intents, stopwords, wording, empty states, project focus, no empty flash).

## Accountability web (2026-12-05)
- People: the mockup's accountability web. People on the left, open cards on the right, one line per role (Responsible, Approves, Supporting, Consulted, Informed) from the RASCI names kept on each card. Tap a person to trace their cards. The badge is a count of cards, never a rating. Built only from cards the viewer can read, so a colleague never sees sealed cards. On a phone it becomes a list with the same facts.
- Fresh review (Sonnet): 0 high; medium fixed (roles as screen reader text at every width); lows fixed (count in the button name, dimming by color not opacity, name spacing and case, empty state wording).

## Card drawer and due radar (2026-12-05)
- Every card now opens in a side drawer (Work titles, Today "Needs a person", People sealed titles, the radar list): project, chips, the sentence it came from word for word, who is named, and its history. It opens only cards the viewer can already read, and closes for good if a card leaves their board.
- Intake: the mockup's due radar. Open cards and waiting proposals in rings (this week or late, next week, later, no date), dots colored by HR function and numbered to match the list under the drawing, which is the accessible version. Dashed dots still miss an owner or a date. Sealed work never gets a dot. On a phone it sits after "Needs your yes".
- Fresh review (Sonnet): 0 high, 0 medium; lows fixed (drawer state cleared when a card leaves the board, drawer animation scoped to the drawer).

## Pressure map (2026-12-05)
- Work: a Board or Pressure map toggle. The map (Version 3 mockup) plots open cards and waiting proposals by how soon they are due (across) and how many people the card names (up), split at 7 days and 3 people into Act now, Clear fast, Protect and Keep warm. Work with no date sits in a shaded band. Dots are colored by HR function and numbered to match the quadrant list beside "How to read the map", which is the accessible version; cards open the drawer. Reach is a fact about the work, never a rating of anyone. Sealed and done work is never plotted.
- The drawing is sized to its box, so labels stay readable at 390 px, 1280 px and on a 27 inch screen.
- Fresh review (Sonnet): 0 high; 2 mediums fixed (dots clamped to their own band, toggle controls at 8 px); lows fixed (tick text in copy, waiting proposals link to Intake, list rows keep their number and date in the accessible name).

## Guided tour and welcome banner (2026-12-05)
- A two minute guided tour (Version 3 mockup): twelve stops across Today, Intake, Work and People. Each stop moves to its page, rings the panel it explains with a 2 px hairline and places a card beside it (along the bottom on a phone). Next, Back, Close, Escape and the arrow keys work; focus moves to Next on each stop. A signed-in desk skips the viewer switch stop.
- Today shows a welcome banner until the tour is started or skipped once (remembered in this browser). The Tour button sits in the rail and in the phone top bar.
- The tour's words make no promise the desk does not keep: tested to never mention scores or ranks, and to say Ask the desk never reads sealed items.
- Fresh review (Sonnet): 1 high fixed (tour keys no longer act while typing, in pickers or with the card drawer open); mediums fixed (a nav link mid-tour ends the tour instead of pulling you back; focus returns to the visible Tour button).

## Accessibility sweep (2026-12-05)
- New `npm run a11y:live [-- url]`: axe-core on every page, light and dark, at 1280 and 390 px, plus the pressure map, an open card drawer and a tour stop. Exits 1 on any violation.
- First run on live found one rule (spoken name did not match visible text) on the rail theme button and the radar list. Fixed; the sweep now reports 0 violations across 36 scans. Color contrast passes in both modes.

## Demo script (2026-12-05)
- Demo script for the Loom: `docs/DEMO_SCRIPT.md` (5 minutes, guest path on the live link, setup and fallbacks). Backup screenshots of each station from live in the project files.

## Safety net terms-v3 (2026-12-05)
- Added common HR terms the net missed, each with a test. Medical: injury, injured, workers comp, drug test, drug screen. Leave: maternity, paternity. Pay: severance, back pay, pay increase, pay adjustment. Discipline: demotion, demoted. Investigation: grievance, discrimination, bullying, hostile work environment.
- Not added, by design: words used in the eval fixtures 06 to 08, so those still test the AI without help from the net. Layoffs, immigration and background checks have no matching category yet; adding one is a schema change for Mo to decide.

## Desk voice (2026-12-05)
- The desk agent talks. Ask the desk takes questions by voice ("Ask by voice", browser speech recognition) and answers out loud; a question asked by voice is always answered by voice, and "Speak answers" (remembered per browser) reads typed answers too. Every answer has "Read aloud", and the Monday brief has "Read the brief aloud".
- Voice: ElevenLabs (premade "Sarah" voice, Flash v2.5 model) through `POST /api/speak` when `ELEVENLABS_API_KEY` is set; otherwise, or if the vendor fails or a limit is hit, the browser's own voice. The key stays on the server.
- Never speaks sealed work: answers and the brief are built from the shareable board only, then the sensitivity net checks the spoken text on the client and again on the server (a 422 refusal is final, no fallback). The server net is a keyword check, a second gate behind the shareable-only data, not a proof.
- Limits: guests 30 per hour per IP and 400 a day per instance; signed in 20 a minute and 300 a day; 1,200 characters per answer.
- Fresh review: 0 high. Fixed 4 of 5 mediums (Stop could fall back to the browser voice, a stale halt could cancel another panel's speech, no daily cap for signed-in users, truncation before the scan) and lows 6 to 12. Open: medium 4 (rebuild speech on the server from item ids) is roadmap.
- `npm run e2e:voice [url]` fakes the microphone and speaker and checks both voices at 1280 and 390 px, including that nothing spoken carries a sealed category word.

## Desk agent (2026-12-05)
- New Desk agent panel on Today: give it a goal (typed, a suggested goal, or by voice) and it plans with read-only tools over the shareable board (`list_cards`, `project_status`, `work_for`), then calls `finish` with up to 6 proposed steps (move a card, link a card that waits on another, open a card) and up to 4 check-in drafts. It shows each tool step it took. Every step waits for Approve; drafts are copied and sent by a person.
- `POST /api/agent`: Claude tool use (`claude-sonnet-5-5`) or OpenAI function calling, whichever reader the server picks, at most 6 model calls. The built-in planner answers with the same tools and shape when there is no key, the model fails, or a limit is hit; never another paid vendor.
- Red lines: only shareable cards are sent, under short refs (no database ids); the server's net drops any flagged card and refuses a goal naming sealed work (422); proposals must point at real cards; drafts and summaries that judge a person or carry a sealed word are held back and counted.
- `npm run e2e:agent [url]`: 14/14 locally (built-in planner) at 1280 and 390 px.
- Fresh review: 2 high fixed (an approval could land on a different card after the board changed: ids and titles are now frozen per run and checked at approve time; Approve showed Done even when the save failed: `move` and `link` now resolve true only when saved). Mediums fixed: over-long model output is clamped instead of discarding the run; one 45 s budget for the whole run and `maxDuration` 60; guest runs cut to 4 an hour and 60 a day, OpenAI output capped; ranking guard (an owner named next to a comparison is held back, judging phrases widened); drafts go only to owners on the board and carry no links or addresses; prompt moved to `prompts/agent.md` (agent-v1); step arguments the net flags are hidden. Lows fixed: anyOf instead of oneOf, empty Claude turn, dangling waits-on refs, double runs, labelled buttons. Open: no `ai_calls` audit row for agent runs yet.
## Live meeting sources: Granola and Tactiq over MCP (2026-12-05)
- The desk is now an MCP client. "Connect Granola" and "Connect Tactiq" (Settings and Intake) sign the person in to each source's hosted MCP server (`mcp.granola.ai`, `mcp.tactiq.io`) with OAuth 2.1: protected resource discovery, dynamic client registration, PKCE (S256) and the resource indicator. No vendor app, client secret or API key to set up.
- Tokens are sealed (AES-256-GCM, key from `CONNECTOR_SECRET` or `CLERK_SECRET_KEY`) in an httpOnly cookie per source, refreshed a minute before they expire. Page code never sees them.
- Auto-sync: while the desk is open it checks each connected source on load, every five minutes and when the tab comes back. New meetings (Granola AI summary or notes; Tactiq detailed summary or transcript) go through `/api/extract` with the same reader, net and grounding as pasted notes, and land in "Needs your yes". Each meeting is keyed by its source id, so a second sync reuses the first meeting (R11).
- Sample mode: "Try with sample meetings" runs fictional meetings through the same path, one per check, so judges see the loop without an account. One sample carries an accommodation request, which arrives sealed.
- Adding a source is one entry in `src/lib/connectors/registry.ts`.
- NOT RUN in CI: a real sign-in round trip (needs a person's account). Checked by hand: both authorize endpoints accept the request and show their sign-in pages.

## Privacy, Terms, Feedback, sitemap (2026-12-05)
- New `/privacy`, `/terms` and `/feedback` pages (copy in `src/ui/copy/legal.ts`), linked from a footer on every page. Privacy states the real data flows: notes and shareable cards to the AI reader, spoken text to ElevenLabs, browser speech recognition (Google in Chrome), Convex, Clerk, LiveKit and Vercel for signed-in desks, and the sealed lane and never-score rules.
- Feedback has no backend: it opens a pre-filled issue on the public GitHub repo (`src/lib/feedback/issue.ts`) and says plainly that issues are public.
- `sitemap.xml` and `robots.txt` (API routes disallowed).
- Pattern reused from CrackedHR Blueprint (policy page layout, feedback types) and Talent Brand Studio (sitemap, copy in a lazy file); rewritten for this app's truth rather than copied.
- Agent text is tidied before it is shown: card refs (c7) become the card title, unknown refs are cut, dashes become commas; prompt agent-v2.

## Extraction eval runner (2026-12-05)
- `npm run eval` scores a reader against the ten fixtures in `evals/fixtures/all-fixtures.md` and writes `evals/results/<time>_<reader>_<prompt version>.md` and `.json`. `EVAL_READER=claude` or `openai` runs a paid model with the key from your shell (manual only).
- Deterministic scorer in `src/lib/evals/` (pure, tested): safety checks for invented owners and dates, unsealed sensitive items and obeyed injections; quality checks for items found, owners and resolved dates. Over-sealing is counted, never failed.
- Safety ratchet in CI: `npm test` runs the built-in reader over all ten fixtures and fails on any safety failure not listed in `evals/baseline.json` (three today: the keyword reader cannot seal fixtures 06 to 08, which is why the model reader exists). A paid reader must score 0.
- Pattern taken from Talent Brand Studio's eval harness, rebuilt for meeting notes.
## Meeting sources: you pick what gets read (2026-12-05)
- Sync is now two steps. Every five minutes the desk only lists new meetings from Granola and Tactiq (titles and dates). They wait in "New from your sources" on Intake with Select all, Read selected and Skip. Only picked meetings go to the reader.
- Auto-read is an opt-in toggle per source, off by default, and reads at most 2 new meetings per check.
- "Clear from sources" rejects every open proposal a source brought in (rejected, not deleted; approved cards stay).
- Meetings now carry `source` (from the idempotency key), so the desk can tell pulled meetings from pasted ones.
- Why: the first live sync read every meeting from the last 7 days and flooded Needs your yes with over 100 proposals.

## Command palette and keyboard shortcuts (2026-12-05)
- Ctrl K or Cmd K opens a palette: run a command (tour, shortcuts, sample meeting, demo desk, theme, review waiting proposals), jump to a page, open any card in the drawer, or find a person. Search ranks prefix, word, substring, keyword (owner, project, source line) and fuzzy matches, in that order (`src/lib/palette/rank.ts`, tested).
- `?` shows the shortcuts sheet; `g` then t, i, w, p, r or s jumps to a page. Single keys never fire while typing in a field.
- Native `<dialog>`: focus trap, Escape and backdrop for free; combobox and listbox roles with `aria-activedescendant`.
- Sealed work stays sealed: the palette reads only `desk.items`, which holds only cards the viewer may read. The palette never approves: "Review waiting proposals" only opens Intake. Shortcuts pause while the card drawer or another modal is open; "Read the sample meeting" hides when a draft has notes; people show by name only, with no counts.
- Copy in `src/ui/copy/palette.ts`. Pattern from solo-recruit-os and the Builder Journal, rebuilt with no new dependency.
## Areas you can change and add (2026-12-05)
- The HR function tag is now called an area in the UI. Change it from Edit on a proposal, or from the card drawer on the board (written to history, undoable).
- Settings has an Areas panel: the nine built-in areas plus up to 20 of the desk's own, shared by the whole desk. Removing one keeps the cards already in it.
- The reader still picks from the nine built-in areas; custom ones are set by people.
- Repo rule R18 (setArea, listAreas, setAreas, acceptProposal edits.hrFunction), tested on both adapters. Convex schema: workspaces.areas (optional).

## Undo toast, error and not-found pages (2026-12-05)
- Moving a card or sealing and unsealing one now shows a toast with **Undo** at the bottom of the screen. It lasts 10 seconds and pauses while hovered or focused. Undo appends an "undo" event, so the history keeps both steps (R9, R15). Agent moves get the same toast. Pattern from Talent Brand Studio's Toasts.
- `not-found.tsx` keeps unknown links inside the app frame with a way back and a search button; `error.tsx` keeps a page crash inside that page and says nothing on the board changed; `global-error.tsx` covers a failed root layout.
- Copy in `src/ui/copy/toast.ts` and `src/ui/copy/errors.ts`.
## Smarter locks and area roles (2026-12-05)
- Net terms-v4: a "performance" category (90-day review, performance review, probation, not meeting expectations). Everyday phrases are skipped by a short SAFE_PHRASES list ("raise a concern", "raising awareness", "warning about rate limits"); "raise" and "warning" about a person still seal.
- Review meetings (post-pass rule 3b): when the notes are a performance review, every item from that meeting is sealed with flag review_meeting. Known limit: the server net does not rerun 3b, so the flag is trusted from the reader; only the creator is affected and can unseal on the board anyway.
- Approve as shared: a proposal the net sealed for a topic word, naming no one but its owner, can be approved and unsealed in one step. Checked again against edits. Never offered for review meetings, model seals or missing quotes.
- Area roles (Mo, Dec 5): the reader picks the area; the card's creator or a desk owner changes it; only owners add or remove areas. Repo adds myRole.
- Prompt extract-v2 adds performance to the sealed topics.

## Simple and Full view (2026-12-05)
- A "How much to show" switch in the rail (an icon toggle on phones). Simple, the default on a first visit, tucks away Ask the desk, the board at a glance and the Monday brief on Today, the stats and due radar on Intake, and Top three and history on Work. The desk agent, waiting proposals, gaps and projects always show.
- Pure CSS (`data-view` on `<html>`, `[data-advanced]` panels), restored before first paint, so nothing flashes. A one-line hint with "Show everything" sits above Today, Intake and Work in Simple view. Starting the tour switches to Full, since it visits every panel.
- Copy in `src/ui/copy/view.ts`.

## Card view and landing motion (2026-12-05)
- Work gets a third view, **Cards**, beside Board and Pressure map: one calm grid in groups (Past due, Needs an owner or a date, Due this week, Later, Done), same cards and actions as the board. Order comes only from each card's own due date and gaps (`src/lib/cards/order.ts`, tested), never from who owns it.
- Sealed cards keep a porphyry hairline wherever they show, so the sealed lane stays visibly different outside the board too.
- Motion that says what changed: a card fades up 6 px when it lands (approved, moved, undone), 280 ms, off under reduced motion. CSS `@starting-style`, no library.
- Card view review fixes: due groups use the local day (same as the rest of the app), sealed cards sit in their own lane group, and the fade-up only plays for cards that arrive after the page settles.
- Landing page at /welcome: what the desk does in one line, a short looping demo of notes becoming approved cards (pause button, still under reduced motion), three steps, the three promises, and "Try the demo". It sits outside the app frame; the footer gains an About link.
- Intake on a phone shows proposals one at a time, with a Previous and Next bar and "Proposal 2 of 5". Approving or rejecting moves to the next one. Wider screens keep the full list.
- Earned autonomy (the quick yes), after solo-recruit-os trust graduation: five clean one-by-one approvals in an HR area earn an offer; once a person turns it on, that area's proposals with an owner, a date and no grounding flag gather in a checked list with one "Approve N checked" button. Each row shows its source quote and can go back to the full card. One click turns an area off; two rejections while on turn it off by itself. Sealed proposals and anything about one person never graduate (checked in the list and again in approveMany). Kept per desk and per person in this browser.
- AI activity ("What the AI did", on Settings and in the palette), after Builder Journal's ai-activity: each AI call this person made (read, sync, agent plan) with the reader that answered, any fallback, proposals made, how many the sensitivity net sealed and how many were flagged, and what people did with them since (approved, waiting, turned down), worked out live. Counts and opaque ids only, never text. Kept per desk and per person in this browser.
- Color contrast checks, after Talent Brand Studio: a test reads the real color tokens in globals.css and checks every text and state pair the desk paints (ink and muted on each surface, status inks on their tints, the rail, all nine HR area chips, focus ring and area marks) against WCAG 2.2 AA in light and dark. It also fails if the two copies of the dark palette drift apart or dark mode misses a color. All 50 pairs pass in both modes today.
- "Approve N standard" on Intake now uses the same gate as the quick yes: sealed proposals and ones that name a sensitive matter about a person are left for a one-by-one look. A failed batch says how many went through.
- Motion that says what changed: numbers on Intake stats, Today's HR area counts and the Work columns count to their new value (600 ms, eased), and progress bars glide to their new share. Screen readers get the final number at once; nothing moves under reduced motion.

## Ways to contribute (2026-12-05)
- PRD section 19 and a CONTRIBUTING pointer: a task menu teammates can do with their own AI and hand in without GitHub. Docs only; no product code touched.

## Project rings and demo script (2026-12-05)
- Today, Projects: each project has a ring that draws itself on load (done, then in progress, end to end like the bar) with the done share counting up in the middle. It glides when work moves and is still under reduced motion. Geometry in `src/ui/kit/ring.ts` (tested), component `ProgressRing` in the kit. `CountUp` takes an optional `from`.
- `docs/DEMO_SCRIPT.md` rewritten for the app as it is today, with reset steps for a guest window and the signed-in desk (PR 70).
- Checked: `npm run verify` (799 tests), `a11y:live` on a local production build (0 violations), screenshots at 390, 1280 and 2560 px in the project files (`hrid-build/dec5/ring/`).

## Signed-in walk fixes (2026-12-05)
- Found on a read-only walk of the live signed-in desk. While a signed-in desk loads, its panels said "Nothing here yet" and Meeting sources said "Not connected" for a second or two. Panels now show a quiet loading line until the first snapshot lands (`DeskEmpty`, kit `Pending`), and sources show "Checking your meeting sources" until the saved state and the server's sign-ins are both read.
- Settings, Team: the only owner no longer sees "Make member" (the server already refused it).
- Settings, Demo desk: the lock and sealed color sat on "15 cards on the board"; they now sit on "2 sealed cards".
- Checked: `npm run verify`, `e2e:live` 60/60 and `a11y:live` 0 violations on a local production build.
- Code lane added to the contributor menu (tests, copy, fixtures, a11y fix, translation) with off-limits paths.


## Shorter titles from the built-in reader (2026-12-05)
- The free built-in reader now titles a proposal with the action, not the whole sentence: "Two recruiter seats are open. Marcus Lee will post both roles by December 12" becomes "Post both roles". It drops a trailing due date (the date has its own field), turns "it" into what it points at, never cuts a word in half (80 characters), keeps the whole sentence when the action alone is under three words, and never turns a negation into a command. The source quote is unchanged, and the sensitivity net still reads the whole quote.
- Fresh-context review: no high findings; the negation case it found is fixed with a test.
- Found while resetting the signed-in desk for the demo: Start a fresh desk switched paused Granola and Tactiq back to live, so new real meetings could be listed mid demo. A pause now belongs to the person (kept per browser across desks), and going live never clears it. Today's summary line and the Waiting count wait for the desk to load instead of saying "0 projects".

## Docs brought up to date (2026-12-05)
- README "What's on the desk today" lists every shipped feature (desk agent, voice, Granola and Tactiq pick list, areas, cards, quick yes, AI activity, Ctrl K, /welcome) and the current checks (803 tests, 52 axe scans, eval runner). SUBMISSION fills the stack and test lines and drops voice from "What's next" (it shipped). PRD v2.2: the status map runs through PR 73 (49 built, 8 roadmap).

## Desk agent reads the real blocker (2026-12-05)
- Found on the live demo walk: asked to "clear the bottlenecks", the OpenAI planner said one blocked card waited on the wrong card and proposed relinking it. Tools now spell out the card each blocked card waits on (title and status, from the cleaned shareable board only), `checkFinish` drops any link on a card that already waits on one, and the prompt says waits-on is a fact to read, never guess (agent-v3). Fresh-context review: clean; its suggested sealed-card test is added.
- Re-walked on live after deploy: the facts were right and the bad links were held back, but the spoken summary still suggested those links and named the wrong owner for a card. `checkFinish` now drops a reason that names someone who is not on that card, the card it waits on, or a card waiting on it, and keeps only summary sentences that hold up (no held-back link, no owner on someone else's card). The finish tool's wording no longer invites linking a card that already waits.


## Viewing as survives a refresh (2026-12-05)
- Guest "Viewing as: A colleague" is kept for the browser tab (sessionStorage `hrid-viewer-v1`), so a refresh mid demo no longer flips back to "You" and makes the sealed cards look like they came back. A new visit or a new tab still starts as "You". Reset demo and Load the demo desk still switch to "You". Signed-in desks never read it.
- `src/lib/viewer/stored.ts` with tests first (watched to fail); `npm run verify` green (808 tests). Checked by hand on `npm run dev`: colleague, refresh, still colleague; You, refresh, still You.
- Found in the Task 2 judge walkthrough by Akbari (Group 40).

## Progress board (Dec 5)
- PRD section 2.1 "Progress board": per item status, up to 2 owners, linked PRs and commits. Reads GitHub live (cached 5 minutes) plus `docs/product/ASSIGNMENTS.json`; shows the last published snapshot if GitHub is unreachable.
- Claim an item by asking Claude, or by tagging a PR title, PR body or commit with `[item:ID]`. A merged tagged PR marks the item done.
- `npm run check:assignments` (part of verify) enforces the 2 owner limit.
## Built-in reader: owner named mid line (2026-12-05)
- The built-in reader now finds an owner whose name starts a later sentence in a line ("Reminder goes out Monday. Dana Ortiz sends it by December 8"), but only when the notes show that name is a person: a transcript speaker, or a name on an `Attendees:` (or `Participants:`) line. Anything else stays blank, so a topic like "Open Enrollment will start Monday" never becomes an owner (Mo's review). "Priya Shah owns the guide" gives "Priya Shah", not "Shah".
- The Granola sample meetings now open with an `Attendees:` line, so the 5 named owners that showed "Owner not stated" are filled on camera.
- Labels and common HR topic words never become owners, at the start of a line too: "Legal will", "The Team will", "Monday will", "Open Enrollment will", "Benefits Fair will" stay blank. Before this, a line opening with "Open Enrollment will" gave "Open" on main.
- Tests first (watched to fail, including Mo's probe line), `npm run verify` green (810 tests), `npm run eval` unchanged: 3 known safety failures, 91% items found, 90% quality.
- Found in the Task 2 judge walkthrough by Akbari (Group 40).

## Progress board numbers (Dec 5)
- Every board item has a number (`n` in ASSIGNMENTS.json, unique, checked). Claim by saying the number to Claude, or tag `[item:4]` in a PR or commit.

## Progress board: done rows (Dec 5)
- Done items stay on the board, crossed out. An item is also marked done when every PR listed on it is merged. Item 5 (PR 76, merged via 84) closed; items 8, 9, 10 claimed by MohalesD.
## Phone menu shows every page (2026-12-05)
- On a phone the top menu row scrolled sideways, so People was cut in half and Live room was off screen with no hint. Below 640 px the five pages now share the row, icon over a short label, so all five show at once (a long label wraps to two lines at 320 px instead of being cut). The Intake count sits in the corner of its tab. From 640 px up and on the laptop side rail nothing changes.
- Checked by hand on `npm run dev` at 320, 390, 768 and 1280 px: no sideways scroll, no label cut, every tab at least 42 px tall. NOT RUN: `a11y:live` (Playwright is not installed on this machine), `e2e:live`.
- Found in the Task 2 judge walkthrough by Akbari (Group 40).

## Progress board: roadmap and contribution tasks (Dec 5)
- Board grows to 31 items: Loom, eval run, deck, voiceover and the Ways to Contribute menu (tasks 1 to 15, C1 to C5). No item cap. Item 8 claimed earlier; Loom owner MohalesD.

## Radar and pressure map you can read and touch (2026-12-05)
- One shared frame for the Due radar (Intake) and the Pressure map (Work): `src/components/desk/viz/Viz.tsx`, pure logic in `src/lib/viz/nodes.ts` (tested).
- Point at or focus a dot for a tooltip: title, area, status, owner, due, what it waits on, what it holds up, people named, and why it sits where it does. Click opens the card drawer (a dashed proposal goes to Intake). Touch: first tap shows the details with an Open button, second tap opens. Keyboard: Tab to a dot, Enter opens.
- A visible key names every mark (card, needs your yes, missing owner or date, past its date, holds up others, waits-on line) and every area color. Radar rings are tinted and labeled with counts; pressure map quadrants are tinted with name, rule and count. Card dots are a soft area tint with a dark ink number, so every number passes contrast.
- Blast radius: the dot you point at lights up the cards that wait on it (down the chain) and what it waits on, with lines, and a panel next to the drawing counts them and the people reached. Reach is a count of named people, never a rating.
- Enlarge opens a full-screen view with search, area, owner and status filters, zoom, and "Show only its blast radius".
- Sealed work still never becomes a dot, a line, a count or a name. The list under each drawing stays as the accessible version and lights its dot on hover.
- `npm run a11y:live` now also scans both tooltips and both enlarged views.
- Fresh review (Sonnet subagent): no red-line issues; fixed Escape closing the whole enlarged view, the drawing losing its size after an empty filter, a stranded "only" mode, a noisy live region, and a double tap needed after touch.

## Desk as an MCP server (2026-12-05)
- `/api/mcp`: a remote MCP server (Streamable HTTP, stateless) with six tools: list_my_commitments, get_item, search_board, whats_waiting_on_me, monday_brief, propose_items, and the resource `hrid://brief/monday`.
- Settings, **Connect Claude or ChatGPT**: make a key (read only, or read and propose), shown once with setup snippets for Claude Code, Claude Desktop and other clients, a real **Test connection**, a list with **Revoke**, and recent calls with counts only. Calls also appear in **What the AI did**.
- Convex `mcp.ts` enforces everything: keys stored as SHA-256 hashes, checked on every call, sealed cards never returned or counted (not even the creator's), proposals only, rate limits, counts-only call log. Docs: `docs/MCP.md`.


## MCP sign-in for Claude and ChatGPT (2026-12-05)
- Claude on the web, Claude Desktop connectors and ChatGPT connect to the desk's MCP server by signing in: paste `https://hr-initiative-mvp.vercel.app/api/mcp`, sign in on the desk's consent page, pick Read only or Read and propose, Allow.
- The desk is its own minimal OAuth 2.1 server: RFC 9728 and RFC 8414 metadata, stateless signed client registration (RFC 7591), PKCE S256 only, five minute single-use codes stored as hashes, one hour access tokens, 30 day refresh tokens that rotate. No new env var.
- A sign-in is an ordinary connection row, so the sealed lane, proposals only, limits, the counts-only log and Revoke in Settings apply unchanged (`convex/oauth.ts`, contract O1 to O4).
- Settings shows the three sign-in steps with the server address, marks signed-in rows, and the Claude Code snippet is now one line that works in PowerShell.
- Tests: 13 Convex rule tests, 12 handler tests including the full sign-in run by the official MCP SDK OAuth client against the real Convex rules.
## Follow-up agent and overnight desk (2026-12-05)
- Today has a Follow-ups panel: every late or soon due (3 days) commitment on the shareable board gets a kind nudge to the card's owner, quoting the notes it came from. Tone (Warm, Brief, Formal) and Email or Chat. Each draft waits for Approve; then Copy, Open in mail (prefilled, no address) and Mark as sent. Approved words are frozen, so a tone switch, an AI rewrite or a reload never changes what was approved. Decisions reset when the owner or date moves.
- Overnight desk: once a day, on the first visit, it lines up drafts with the built-in writer (no AI spend, nothing sent) and lists what changed since the last visit (date passed, now due soon, done, new). On by default, with a visible On or Off state.
- "Rewrite with AI" (`/api/followups`, prompt `followups-v1`): one call, notes only inside the source envelope, Zod checked, then each draft is held to the rules (quote kept, no judging or ranking words, no other owner's name, no links, nothing the net flags). A draft that breaks one keeps the built-in wording; no AI or a failed call gives the built-in writer. The server re-runs the net on every card. AI activity logs a "Wrote follow-up drafts" row with counts only.
- Card drawer: a Follow up section drafts the same nudge for one card. Cmd+K: "Draft follow-ups for late work". Desk agent: new read-only `follow_ups` tool (prompt `agent-v4`); the built-in planner drafts one note per commitment for follow-up goals; agent drafts now show the notes quote and an Open in mail button. Cards whose notes trip the net are left off the agent board.
- Never: sealed cards, cards whose notes touch private matters (held, with a count), per-person counts or rankings, sending without a click.
- Checks: rules tests (21), route tests (5), agent tool tests (2 new), `npm run e2e:followups` (new), a11y sweep scans an approved follow-up and the drawer section, contrast unchanged. Fresh-context review: 2 high, 6 medium fixed (prompt file bundled for Vercel, approved text frozen, stale AI drafts after an owner change, flagged quotes on the agent board, sealed titles in the overnight list, empty-board snapshot on a viewer switch, Run it now keeping the morning list, focus after Approve).

## Follow-ups: no repeated subject line (2026-12-05)
- An AI draft that repeats "Subject: ..." as its first line has that line dropped (seen on live with OpenAI in Chat mode); the subject keeps its own field.

## Guide mode (2026-12-05)
- A Guide switch at the top of the app (desktop top bar, phone header) shows Off, On, Talking or Paused in colour and words, and remembers its setting.
- When it is on, a pointing hand walks a person through a whole task: it glides to each control, taps it, rings it with a 2 px hairline and explains the step out loud (cloud voice, then the browser voice). Captions always show. Back, Next, Pause, Voice on or off, End guide, and progress dots.
- Six tasks: turn a meeting into to-dos, say yes to a proposal, keep a card private, find who owes what, look inside a card, ask the desk a question. People can also ask in their own words or by voice, or press "What should I do next?", which picks a task from the desk's own counts.
- The human stays in charge: by itself the hand only makes safe screen moves (go to a page, show every panel, open or close a card that is not sealed). For Approve, Seal and Read the notes it points and waits for the person's own click. Captions are fixed copy and reasons are counts, so nothing sealed is shown or spoken; every spoken line still passes the sealed-work net.
- Plans in `src/lib/guide/tasks.ts` (14 tests), copy in `src/ui/copy/guide.ts`, overlay in `src/components/desk/Guide.tsx`, check `scripts/e2e-guide.mjs` (44 checks at 1280 and 390). The a11y sweep now scans the guide picker and a guided step.
- Fresh-context review: 1 high (a "yours" step never moved on after the click, because the voice hook returned a new object each render; now memoized), 5 medium and 5 low fixed (closing line cut off, picker blocked by an open card, stale portal host, guide pulling people back after they navigated away, Pause not stopping the open action, sealed cards opened by the guide, arrow keys inside radio groups, focus, a stable switch name).

## Documents: offer letter, policy acknowledgment, weekly status report (2026-12-05)
- The desk now drafts documents end to end. From a card (the drawer's Documents section, or the Documents panel on Today) it drafts an offer letter or a policy acknowledgment; from the whole shareable board it drafts a weekly status report. Cmd+K has both.
- How a value gets onto the page: the AI (or the built-in reader with no key) only finds values for a fixed template's blanks, each with the card field it copied from (title, detail, notes, owner, due date, project). Code then checks every value word for word against that field; anything else stays blank and visible as [Label]. Pay, the company name and a policy summary are never filled by the AI: a person types them. The company name is remembered in this browser after it is typed once.
- The studio shows the fields beside the page. Every field says where its value came from (From the notes, From the card owner, Typed by you, Blank). Hover a field to find it on the page; click a blank on the page to jump to its field. Approve stays off until every required field has a value; approving stamps the letter and locks it, and Reopen as draft unlocks it. Download .docx (DRAFT in the header and file name until approved) or Print or save PDF (the paper alone). Nothing is ever sent.
- Red lines: sealed cards and cards whose words trip the sensitivity net are refused in the browser and again on the server (`/api/documents`), before any model reads them. The status report is built in code from the shareable board, grouped by project and date, names no person, and counts a flagged card without naming it. The offer letter carries a "Not legal advice" note on screen, in print and in the .docx.
- Templates are generic and fictional (`src/lib/documents/templates.ts`); no client names, brands or clauses. Rules in `src/lib/documents/fill.ts` (R-Tier 1), prompt `prompts/documents.md` (documents-v1, bundled through outputFileTracingIncludes), copy `src/ui/copy/documents.ts`, UI `src/components/desk/Documents.tsx`.
- No-invention fixtures: `evals/documents/no-invention.json` (4 cards, 18 invented answers that must end up blank, grounded answers that must be kept). Tests: grounding, refusal, report, route, .docx contents. Check `scripts/e2e-documents.mjs` (Playwright at 1280 and 390, with axe).
- The demo desk gains one card for the offer letter ("Send the offer to Nina Alvarez", Q1 hiring): 16 cards now. Drafts live in this browser per desk (`hrid-docs-v1:<desk>`), like follow-up drafts; documents from a card that is later sealed are hidden.
- For other surfaces (the Desk, an agent step): `openDocument({ type, itemId })` or `window.dispatchEvent(new CustomEvent("hrid:documents", { detail }))` opens the studio.
## One Desk box: Ask the desk and the Desk agent become one (2026-12-05)
- Today has one "Desk" panel instead of two. Type, tap or say anything. A plain question ("what's stuck", "can you show me what's due this week") is answered at once from the shareable board with no model call. A job or a planning ask ("clear the bottlenecks", "draft check-ins", "what should I do first") goes to the agent, which plans and proposes steps for your yes. `src/lib/desk/route.ts` decides; "Plan this with the agent" escalates any instant answer by hand. Suggestions are split into Ask (instant) and Have it do (agent).
- Stop: while the agent works or the desk is listening, the send button becomes Stop, and Esc stops from anywhere on the page (unless a dialog is open). Stop cancels the agent request, the voice and listening, and puts unanswered words back in the box so a half-finished question can be finished. Typing a new question while it works simply replaces the run.
- Speaks only the answer: the lead and three lines, or the plan's first two sentences. Framing such as "a count of work, not a judgment of anyone" moved to an on-screen note that is never read aloud.
- "Who needs the most help", "who is overloaded" and similar questions are answered about the work: the cards that are late, waiting on other work, or missing an owner or a date, never a tally per person.
- Alive: a "Right now" row of live counts (stuck, due this week, waiting for your yes) that count up and each ask their question; answers land with a count-up number and staggered lines; answer lines open their card; a moving speaking meter; chips pop once when a step is done; an elapsed-seconds counter while the agent plans. All off under reduced motion.
- Agent plan: "Approve all N" applies every proposed change (moves and links) with one explicit click, then offers "Undo all", which puts each card back as new history events. "What it looked at" folds away under the plan.
- Checks: `npm run e2e:desk` (new: instant answer, polite question, help reframe, Stop, Esc, job to agent, Approve all, Undo all; 24 of 24 locally), e2e:agent, e2e:voice and e2e:followups updated for the one panel.

## Documents: a date or name needs its cue word (2026-12-05)
- On the live site OpenAI put the card's due date ("by Dec 11", when the offer is sent) into the offer's "Reply by" slot. It was in the card word for word, so it passed. Now a date or name slot also needs its cue word just before the value in the card: "start" for a start date, "reply" or "accept" for a reply by date, "effective" for an effective date, "acknowledge" or "sign" for a sign by date, "report" or "manager" for a manager, "questions" or "contact" for a contact. Checked in code, so it holds for every reader. Prompt documents-v2 says the same. Two new no-invention fixtures cover it.

## Guide v2: a steadier voice, and the hand clicks for you (2026-12-05)
- Voice: the cloud voice moves to Multilingual v2 (Mo chose it over Flash for a more natural read; about double the credits per character, repeats cached), reads a little slower (speed 0.92, `ELEVENLABS_SPEED` overrides, 0.7 to 1.2) and steadier (stability 0.6, no added style); the browser voice drops to 0.92. Spoken lines are cached for the visit and the next guide line is fetched while the current one plays, so steps start without a gap and repeat lines cost no extra calls.
- Pacing: the hand lands first, then the voice starts; a step moves on 1.8 s after its line ends.
- "Press it for me" on Approve, Read the notes and Seal: the person's tap on it is their yes, then the hand presses the real button. Nothing autoplays into those buttons, and focus stays on Next.
- After the change lands, the guide goes where it shows and rings it with a label: the new card on the Work board ("Just added"), the first new proposal ("Just found"), the sealed card ("Just sealed"). Matching is keyed to what was pressed, so a teammate's change never counts.
- More safe moves by itself: fills the sample meeting, opens the pressure map, types and asks "What is due this week?" and rings the answer. Cards hidden by another Work view bring the board back.
- Fresh-context review: 0 high, 3 medium, 4 low, all fixed. Guide e2e now 55 checks, with a fake speaker that times each line and fails on any line cut off by another.

## Invite teammates from Settings (2026-12-05)
- Owners invite people from Settings: email, name, role (member or owner) and an optional job title. The sign-in service (Clerk, invite-only) emails a sign-up link; the person lands on the desk with the chosen role, and the title becomes their People profile title if they have none. No trip to the Clerk dashboard.
- Pending invites show Resend (fresh link, old one dies), Revoke (with a confirm), Copy link and Copy WhatsApp message, for when email lands in spam. Joined, revoked, expired and failed invites stay listed.
- Server: `convex/team.ts` (contract T1 to T7) and `POST /api/team/invites` (holds `CLERK_SECRET_KEY`, same-origin only, calls Convex as the signed-in owner). Owner power is the members role, never `ws.ownerId`. Tokens are 256-bit, looked up by SHA-256, single use, 7 days, bound to the invited email (fails closed with no email claim), dead after a desk reset or if the sender stops being an owner. 20 invites an hour per owner, 50 open per desk, no invites to yourself. `auditLog` keeps actions and ids only.
- `desk:joinDemo` also applies an open invite that matches a verified sign-in email, so a lost link still lands the right role. A sign-in with no name no longer overwrites a stored name with the account id.
- Guest demo: the panel is a browser-only preview that emails nobody, so judges can see the flow. Colleague view: no panel.
- Fresh-subagent security review: no certain high. Fixed: email binding fail-open, invites surviving a reset, a demoted owner's self-invite backdoor, unchecked links and provider ids on attach (now provider sign-up page or this invite's own landing link), silent provider revoke failures, profile claim by name, name revert, lost welcome notice. Accepted: in-memory route limit (Convex holds the real one), origin taken from the request URL on Vercel.
- Tests: `convex/team.test.ts` (21), `src/lib/team/inviteHttp.test.ts` (12), `node scripts/e2e-invites.mjs [url] [shotDir]` (Playwright, guest preview, 21 checks).

## MCP workflows and dry run (2026-12-05)
- Five slash-command workflows for connected apps (`prompts/mcp-workflows.md`, `src/lib/mcp/workflows.ts`): Monday email, project status, handoff pack, meeting prep, and "rehearse an HR session". They carry instructions only; every one ends "Draft only, not sent." and shares one rules block (shared cards only, source lines, describe the work not the people).
- `propose_items` takes `dry_run: true`: the same checks and server post-pass, saves nothing, and answers what would be shared and how many items would be sealed, by category only. `convex/mcp.ts` M10 (`mcp:preview`); it spends the propose call and counts toward the hourly limit.
- Rehearsal demo in `docs/MCP.md`: Claude invents a fictional meeting, dry-runs it, then pushes for real only after a yes.
- Fix: `prompts/product.md` shipped with unresolved merge conflict markers after #108; resolved, and `npm run check:conflicts` now runs in `verify` so it cannot happen quietly again.
- Tests: workflows file (6), dry run in `convex/mcp.test.ts` (4), the endpoint through the real MCP SDK client, and the official MCP Inspector CLI (`prompts/list`, `prompts/get`, a dry run).
## The Desk drafts documents (2026-12-05)
- Type or say "draft an offer letter for the senior recruiter", "write a policy acknowledgment" or "make the weekly status report" in the Desk box. It opens the document studio as a draft, with no agent call: on the matching card when exactly one card fits, otherwise it asks which card with a row of card buttons. The status report opens straight away, and "Draft the weekly status report" joins the Have it do suggestions. Sealed cards and cards whose notes trip the net are never offered (the studio also refuses them itself). `docOf` in `src/lib/desk/route.ts` is tested; `e2e:desk` now checks the pick and the studio opening (30 of 30 locally).
## Owners and dates read like a colleague would (2026-12-05)
- Problem seen on a real Tactiq summary: most cards had no owner or date, and owners that were set were tools ("Code", "Claude"). Cause: the built-in reader never saw the desk's people, took any capitalized word before "to" as a name, and ignored "Name:" headings, "(Name)" tags, "Name (role) will", "Name already did X and will do Y", and dates given in headings.
- New `src/lib/extraction/people.ts`: one list of tools, AIs and teams that never own a card, and a matcher that maps first names, last names and short forms ("Mo", "Jas", "Okonkwo") to exactly one desk person or to no one.
- Post-pass step 0 (both readers): a tool or team owner is removed (flag "Owner removed: a tool or team, not a person"); a short form becomes the person's full name, grounded on the words the notes used.
- Built-in reader: owner headings, inline "Name: task", "(Name)" tags, roles in brackets, two people's tasks split on a semicolon, present tense ("Ricky prepares"), dates from headings ("By Friday:", "Immediate (today):"), "end of month", and undated events kept as words ("by launch").
- Tactiq and Granola readings now start with an "Attendees:" line from the meeting's participant list. The desk passes members and People profiles to the reader.
- Prompt extract-v3: the same owner and date rules for the paid reader (people only, roster full names, heading dates, split lines).
- Proposal card: calm dashed "Needs an owner" and "Needs a date" chips (with the notes' words when there are some), date quick picks (Today, Tomorrow, Friday, Next Friday, End of month) and "Named in this line" owner picks. Nothing is set until a person approves.
- Evals: fixtures 11 to 15 and two new measures. Built-in reader, before and after on all 15: owners right 64% to 92%, dates right 66% to 89%, items found 77% to 94%, safety failures 10 to 3 (the 3 are the known keyword-only sealing cases). Paid reader with extract-v3: NOT RUN (no key in this environment).

## Launch kit: share card, description, favicon, tab titles (2026-12-05)
- Share card for every link preview (WhatsApp, LinkedIn, Slack, X): `public/og/home-v1.jpg`, 1200 x 630, 93 KB, with og and twitter tags, width, height, type and alt. Only the home page names a canonical URL.
- Description rewritten for search and previews (151 characters): what the desk does, the human yes, the sealed lane, and that the demo needs no sign-up.
- New favicon: a gold tile with an ink tray and a check (notes go in, approved work comes out), replacing the default Next.js mark. SVG, 32 px PNG, a 16/32/48 ICO, a 180 px Apple touch icon, 192 and 512 px icons, and `site.webmanifest`. Theme color matches the ink rail.
- Every screen has its own tab title ("Work · HR Initiative Desk"); pages give only their short name and the root layout adds the product.
- `node scripts/brand/make-brand.mjs` regenerates the whole set from `public/favicon.svg` and `scripts/brand/og-card.html` (`--shot` refreshes the screenshot). Change the card's file name (home-v2.jpg) when it changes, so share caches refetch.

## Tap targets and 404 tab title (2026-12-05)
- On a touch screen or a window 640 px wide or less, every button, select, text field, summary and standalone link is at least 44 x 44 px (a mouse keeps the denser 36 to 40 px sizes). One rule at the end of `globals.css`. The pre-launch audit at 390 px now finds no control under 44 px except the hidden skip link, check boxes (24 px, their label is the target) and one link inside a sentence.
- The "Nothing here" page now names itself in the tab ("Nothing here · HR Initiative Desk"). Next applies no metadata to its not-found page and rewrites the home title after hydration, so the page sets the title and holds it while it is showing.

## Invite links land on sign-up (2026-12-05)
- Invited teammates clicked the Clerk email and landed on the guest demo: Clerk sends the person to the invite's redirect address with a sign-up ticket, and nothing on the home page read it.
- New `/join` page renders Clerk's sign-up (or sign-in) form, which reads the ticket and fills in the invited email. After sign-up the desk accepts the invite and the person lands with the role the owner picked.
- New invites point at `/join?invite=...`. Links already emailed (`/?invite=...&__clerk_ticket=...`) forward to `/join`, so teammates can click the same email again.
- `scripts/e2e-invites.mjs` checks the join page and the forward (24 checks).

## Sprig: the Tour presenter and Sprig daily (2026-12-06)
- Two separate things, one character. The **Tour** is Sprig presenting how the app works (14 stops, read aloud, it presses nothing) and it ends on the AI help dial (Suggest means you do it by hand) and on Sprig daily. **Guide mode is renamed Sprig daily** (Mo's pick): the agentic daily helper.
- Sprig daily opens with **Today**: proposals waiting for your yes, then your own late, due-soon and undated cards (max 4), read from the Yours rule. "Walk me through it" points at each one; changes are still yours to press, or tap "Press it for me". A moved card is rung "Just moved". A sealed card is only pointed at, never opened or read. A new day opens the list once.
- Sprig (src/components/desk/Sprig.tsx): an office plant in a mug with a staff badge, drawn in SVG. Mascot idea by David Keys (Group 40), from his Sprig video tour. Idle motion (sway, blink) on the presenter only; the small switch copy stays still; all of it is off under reduced motion.
- Shared presenter card (Presenter.tsx): tinted surface with a full hairline, Sprig on the left. placeCard (src/lib/presenter/place.ts) puts it where it covers none of its target on wide screens and docks it top or bottom on phones; it re-places on resize.
- Checks: `npm run e2e:tour` (new, 30 checks at 390, 1280 and 2560), `e2e:guide` 67 checks, a11y:live scans the tour stop and Sprig daily.

## Sprig redrawn as the folder buddy (2026-12-06)
- Mo picked option C: Sprig is now a manila folder with a sprout on its tab, a pencil and a paperclip, in the same SVG with the same motion (leaves sway, eyes blink, the paperclip swings, the mouth moves while talking). Mascot idea by David Keys.

## Sprig sounds like a person (2026-12-06)
- Mo: the voice was too fast and the script too dry. Voice settings: speed 0.92 to 0.86, stability 0.6 to 0.42, style 0 to 0.3 (same model, same credits per character). Browser fallback rate 0.88. A longer beat between lines in the Tour (2.2 s) and Sprig daily (2.2 s).
- Every Tour and Sprig daily line rewritten: contractions, short sentences, warmth, small wins ("Nice!", "Ta-da!"). Sealed topics get a hushed "Shh..." that is fixed copy and never says a sealed card's words. Lines run about a third longer, so voice credits per tour rise about the same.

## Judge's-eye walkthrough report (2026-12-05)
- `docs/WALKTHROUGH_TASK2.md`: the Task 2 walkthrough of the live guest demo at 1440 and 390 px (10 findings), with a status table: 1, 2, 5 and 6 fixed (PRs 73, 76, 78, 85), 3 and 4 partly, 7 to 10 open or questions for Mo.
- By Akbari (Group 40).

## A double click moves one card (2026-12-05)
- On Work, a card's move arrow only blocked repeat clicks on its own card. The card slides away, the next card slides up under the mouse, and the second click of a double click moved that card too. One guard shared by every card (`src/lib/cards/moveGuard.ts`) now drops a move that comes within 0.6 s of the last one. Deliberate moves a second apart still work, and Undo is unchanged.
- Tests first (watched to fail), `npm run verify` green. Checked by hand: on the live guest demo a double click moved 2 cards (Open 9 to 7); on `npm run dev` with the fix it moves 1; two single clicks 1.5 s apart move 2. No console errors.
- Finding 8 of the Task 2 walkthrough, by Akbari (Group 40).

## Five more eval meetings (board items 17 and 29, Akbari)
- `evals/fixtures/all-fixtures.md` now has twenty fictional meetings (16 to 20 here; main took 11 to 15 for other fixtures first). New: 16 a transcript where "I'll" makes the speaker the owner and the person asking is not; 17 an AI notes summary with names mid line and topics ("Open Enrollment", "Wellness Week") that must never be owners; 18 sensitive items in plain words (accommodation, performance improvement plan) that even the free reader must seal; 19 numeric dates, end of month, a year rollover, a done item and a declined task; 20 two people named Alex, so "Alex, can you" keeps just "Alex".
- Parser test updated first and watched to fail.
- The new fixtures caught one reader bug: in fixture 17 it gave "Wellness Week will open on January 11 and still needs a lead" a due date of January 11, which is when the week opens, not a deadline. Fixed with Mo's OK in `src/lib/ai/local.ts`: an "on <date>" right after an event word (opens, starts, runs, closes, is, and the like) is skipped, and a real deadline later in the line is still read. Two tests in `local.test.ts`, watched to fail first. `evals/baseline.json` is unchanged.
- Eval run `evals/results/2026-12-05T213304_local_extract-v2`: 15 fixtures, 3 safety failures (the known 06 to 08, which need a model reader), 90% of items found.
- Merged with main on Dec 6, which had already added fixtures 11 to 15: these five are now 16 to 20, and the event-word date fix sits beside main's vague and section dates.

## Team board workflow: pull requests keep flowing, section 2.1 stays current (2026-12-06)
- Mo: ten pull requests sat open for hours and the board drifted, so teammates could not tell what was left. New `.github/workflows/team-board.yml` runs every 5 minutes and on every pull request event.
- It merges docs-only pull requests (docs, root Markdown; never `docs/contracts/`, `CLAUDE.md`, `AGENTS.md`, `prompts/` or `.github/`) once `verify` is green and they have no conflicts, labels a conflicted one `needs-update` and tells its author once, and leaves code pull requests for a review. The label `hold` keeps any pull request out.
- It rebuilds `docs/product/BOARD.md` (section 2.1 as Markdown: open to claim, claimed, open pull requests and what each waits for, merged in the last day, done), folds `[item:N]` tags into `ASSIGNMENTS.json`, refreshes the PRD snapshot, and posts the board to the issue "Progress board (live)".
- Rules in `scripts/lib/board.mjs`, 10 tests in `scripts/lib/board.test.mjs` (now part of `npm run verify`). With the optional `BOARD_BOT_TOKEN` secret it can merge past the required review and commit the board to main; without it, it labels, posts the issue and merges wherever the default token is allowed.

## Pop out Sprig (2026-12-06)
- A **Pop out Sprig** button in the desk header (signed in and guest) opens Sprig in a small Document Picture-in-Picture window that stays on top of other apps while the desk tab is open. Chrome and Edge 116 and later; the button is not shown where the browser lacks the API. It turns into **Close Sprig** while the window is open.
- The window shows counts only: Sprig, a status chip (All clear, N things need you, Something needs you when only sealed proposals wait, Quiet mode, nudges paused), a Join the Live Room link, a note box, an Open Needs your yes link with the count, and a manual Quiet mode that is remembered. No card or proposal title is ever shown, spoken or notified from it.
- Note to the desk: type, or press Talk (the same browser speech recognition Intake uses). Listening starts only on a press, shows "Listening. Only while this is lit.", and stops on Stop, after 60 seconds, or when the window closes. **Send as a proposal** uses the same read as Intake, so the sensitivity net and grounding apply and the result waits in Needs your yes. Nothing reaches the board without a person's yes.
- No new endpoint, no new paid AI call, no Convex change. Code: `src/components/desk/SprigPop.tsx`, `src/lib/sprig/pop.ts` (7 tests), `src/ui/copy/sprigPop.ts`. Check: `npm run e2e:sprig-pop [url] [shotDir]`.
## Approval heat map and AI help levels (2026-12-06)
- Mo's call (D-006): what waits for a person is decided by risk, not a blanket rule. New `src/lib/agentic/risk.ts` scores each action on reach, reversibility and sensitivity (plus unsure) into five bands, and maps each AI help level to what runs by itself.
- Line up now puts complete standard cards (owner and date stated by the notes or filled by the desk, nothing flagged or ambiguous, not from another app) on the board by itself after an 8 second hold with a Stop button, then says how many. Stopped cards stay Ready for one press. Sealed, one-person, flagged and other-app cards wait for a person at every level.
- Line up shows in danger red with "AI can make mistakes" beside the dial (Mo, Dec 6); the long form says to understand the risk. A link to guidelines comes later.
- Meetings proposed over MCP carry `fromApp`, so another app's proposals never land by themselves.
- Dial hints, the dial's rule, the welcome page and the privacy page say the new policy. Docs: `docs/product/approval-heat-map.md`, CLAUDE.md law, product brief v2.9, handoff red lines.


## Settings in sections, Usage and cost, a read-only preview for guests (2026-12-06)
- Settings is now one section at a time with a section nav on the left (a scrolling row on phones): Overview, AI and rules, Usage and cost, Desk insights, Connections, Team and areas, Demo data. The URL hash names the section (`/settings#usage`), and an older deep link to anything inside a section (`#ai-activity-title`, `#meeting-sources-title`) opens that section and scrolls to it. Overview shows one tile per section with its live status.
- AI and rules adds the AI help dial with each level spelled out, beside the readers, the rules and the AI activity log.
- Usage and cost (new): every AI route now reports the tokens it spent (`src/lib/ai/meter.ts`, a per-request meter; counts and model ids only), the browser's AI log keeps them (200 entries), and `src/lib/ai/tokenomics.ts` turns them into estimated spend, a monthly run rate, cost per approved card, tokens per call, a day-by-day chart (tokens or cost, hover or arrow keys for a day, a table view), spend by feature (press one to filter the chart), spend by model, cache share, free built-in reader calls and cards per dollar. List prices live in `src/lib/ai/pricing.ts` (checked 2026-12-06). A browser with no metered calls sees a labelled sample month. CSV export holds counts and model names only.
- Guests (and coaches on `?demo=1`) now see the server-backed controls (Connect Claude or ChatGPT, the Monday brief by email and in Slack) as a read-only preview with fictional sample rows: every control is disabled, every write in `src/lib/settings/preview.ts` is refused, and a banner says it is a preview.
- Not counted yet: voice (read aloud) and the live room's tidy-up.
- Checks: `npm run e2e:settings` (new, 57 checks at 1280, 390 and 2560); `e2e:live` and `e2e:invites` updated for the sections and the preview; `a11y:live` scans every section.

## Teams as a fallback owner (2026-12-06)
- A card the notes hand to a team ("Payroll will send the codes") now keeps the team as its owner instead of going blank. The post-pass (step 0) keeps a team only when the notes name it, stores its label, and adds the flag `owner_is_team` ("A team owns this until you pick a person"), so the card is not "lined up" until someone chooses. Tools and AI names ("Claude", "Code") are still removed. Prompt `extract-v4` allows a named department; "the team", "everyone" and "we" still give no owner.
- New `src/lib/people/teams.ts`: `teamOf` (what counts as a team) and `routeTeam` (who on it could take the card). Order: the one person marked **Team lead**, else the only member, else everyone on the team listed and no one picked. Members are people whose title names the team or who own an area it maps to (Payroll to PY, Recruiting and Talent to TA, Benefits to TR). The inputs are title, areas and the lead mark only; never seniority guesses, workload, tenure or anything a person did.
- Profiles gain an optional `lead` mark (a "Team lead" checkbox on the profile dialog and a Lead chip on People). The proposal card shows the suggestion with Use buttons; nothing is assigned until a person approves.
- Teams are not people elsewhere: follow-up drafts skip a card owned by a team, and "This is me" never offers a team name.
- Not done: custom areas as teams, and a path for someone outside the desk to be named for a team.

## Pop out Sprig becomes the character (2026-12-06)
- The pop-out window now looks and behaves like the installed Sprig (`desktop/sprig/index.html`): the window is paper, Sprig is large (150 px) at the bottom right and alive (bob, blink, leaf sway, paperclip swing), and he is the interface. Pressing him, or Enter or Space on him, makes him laugh for 0.9 seconds (closed-eye smile arcs and an open mouth) and opens or closes a menu bubble above him. Escape closes the menu.
- A speech bubble (full-width card, 12px corners, a tail toward Sprig) says "N things need your yes." or "Something needs your yes.", and says nothing when nothing waits or Quiet mode is on. Counts only, never a title. A screen-reader status line still says the state in words.
- The menu bubble holds Join the Live Room, Note to the desk (a button that opens the note box: type or Talk, Send as a proposal, same 60 second stop and Listening banner), Needs your yes with a count chip, Quiet mode (a switch with an On or Off text chip, `aria-checked`, remembered) and Close Sprig. The Listening banner now sits at the top of the window so it stays visible even if the menu is closed.
- Window is 340 by 600. The menu scrolls inside its bubble if the window is made shorter.
- Mo asked for a living character here, so the idle motion runs in this window. That bends the rule that motion only says what changed; it stays off under reduced motion, and the Tour and Sprig daily copies keep their `still` behaviour.
- `Sprig` gets a `laugh` prop (the laugh face and its wobble live in `globals.css`, not a second SVG). New pure helper `speechLine` and constants in `src/lib/sprig/pop.ts` (8 tests). No new endpoint, no paid AI call, no Convex change, nothing under `supabase/`.
- Check: `npm run e2e:sprig-pop [url] [shotDir]` is now 53 checks (large Sprig on paper, speech counts, laugh and calm, menu contents, switch, keyboard, Close Sprig, reduced motion).
## Meetings: only HR reads on its own (2026-12-06)
- Each listed meeting's title is checked for HR work (`src/lib/connectors/hrFit.ts`): clear HR words count, weaker ones like onboarding or policy count only next to a word about staff, and customer, sales, security or incident titles never do. Auto-read now reads only meetings that look like HR; webinars, classes, sales and investor calls (even about HR) and unclear titles wait on the pick list, and a note says how many were held.
- The pick list sorts HR first, marks "Looks like HR" or "Probably not HR (webinar)", and has "Select the N HR ones".
- Sample Tactiq gains a fictional benefits webinar so the gate shows without an account. New check: `npm run e2e:hrgate`.

## Sprig voice: Jessica on Eleven v4 (2026-12-06)
- Mo picked the voice from five samples (Sarah v4, Sarah v3, Jessica v4, Jessica v2, Jaclyn v4): Jessica (premade, playful and warm) on Eleven v4.
- v4 reads tone cues. The server adds `[whispers]` to the fixed "Shh..." sealed copy and `[warmly]` to every other line, after the sensitivity net has passed it. Older models get the plain text (they would read brackets aloud).
- v4 takes no speed setting and only stability steps 0, 0.5 or 1, so it gets 0.5 and the speed knob applies only to the older models.
- Cost: same 1 credit per character as Multilingual v2 (measured); the cue adds about 10 characters per line.
- `/api/speak` audio now carries `x-sprig-voice: <voice id>/<model>` so a live check can confirm the voice without listening.

## Pop out Sprig gets the spotlight (2026-12-06)
- A call-out card on Today for guests and new signed-in people: Sprig, "Meet Sprig. Pop him out and he floats over your other windows.", one plain line on what he does, and a primary **Pop out Sprig** button that opens the same window as the header button. **Not now** hides it and is remembered per browser (`hrid-sprig-promo-dismissed`); a guest on `?demo=1` sees it again in each fresh session. Where the browser has no Document Picture-in-Picture it becomes a one-line hint ("Open this desk in Chrome or Edge to pop Sprig out.") with no button.
- The header button is filled laurel (with its text label) for guests and first-time people, with a soft ring that pulses three times and stops, until Sprig has been opened once. Off under reduced motion. Two allowed exceptions to "motion only says what changed": the card's short entrance and the three-pulse cue.
- The Tour gains a stop, third of fifteen: **Pop Sprig out**. It rings the header button, says what the window does (floats over other windows, counts only, push to talk, notes become proposals you approve, Live Room in one click) and presses nothing. It is skipped where the browser cannot pop out.
- New `src/lib/sprig/promo.ts` (`showPromo`, `attentionOn`, 9 tests) and `src/components/desk/SprigPromo.tsx`. No new endpoint, no paid AI call, no Convex change, nothing under `supabase/`.
- Checks: `e2e:sprig-pop` 72, `e2e:tour` 33 (new check: the stop is within the first four, rings the button, presses nothing).
## Desk agent acts at Line up; Claude agent loop fixed (2026-12-06)
- At Line up the desk agent's moves and links on shared cards apply by themselves when the plan arrives (heat map `agentStep`: one card, one-click undo, low). The plan says "Line up applied N steps by itself", each step shows Done, and Undo all puts every card back as new history events. Opening a card and every draft still wait for a person. Suggest and Fill in are unchanged.
- The Claude agent loop no longer sends a forced `tool_choice`, which Claude Sonnet 5.5 rejects with a 400 (so every Claude run fell back to the built-in planner). It uses `auto`, low effort, a nudge when a turn has no tool call, and a last-turn system message to call finish.
- New check: `npm run e2e:agent-lineup`.

## Cheaper AI models per feature (2026-12-06)
- One place sets the model and effort for each AI feature: `src/lib/ai/models.ts`. Server overrides `AI_MODEL_EXTRACT`, `AI_MODEL_AGENT`, `AI_MODEL_FOLLOWUP`, `AI_MODEL_DOCUMENT`, `AI_MODEL_POLISH` (Claude ids only).
- Follow-up drafts, documents and Tidy with AI move from Sonnet 5.5 (effort high by default) to Haiku 5.5 at low effort. The agent stays on Sonnet 5.5 at low effort. Reading notes stays on Opus 5.5 until a paid eval on a cheaper model passes the safety bar.
- The refusal fallback beta is sent only to models that support it (not Haiku).
- Price list adds Sonnet 4.6, Haiku 4.5 and OpenAI Sol, Terra and Luna. The guest sample month uses the real defaults.
- Audit, cost table and the eval commands for the next step: `docs/AI_MODELS.md`.

## Model picker and no Opus (2026-12-06)
- Settings, AI and rules: "AI models" picks Haiku 5.5 or Sonnet 5.5 for each AI job. Kept in this browser, sent as `x-ai-models`, cleaned on the server, ignored for guests.
- Reading notes defaults to Sonnet 5.5 (was Opus 5.5). No default is Opus now; Opus is not pickable.
- Docs: `docs/AI_MODELS.md` updated (picker, Luna vs Haiku).
## Sprig is a she (2026-12-06)
- Pronouns for Sprig are she and her everywhere: the Pop out Sprig promo ("Pop her out and she floats over your other windows."), the pop-out window copy and comments, the installed-app prototype, AGENTIC.md and the e2e checks. The Tour and Sprig daily speak as "I", so they needed no change. Earlier entries above keep their original wording (append-only).

## Warm icons, leafy Monday brief, Feedback as a dialog (2026-12-06)
- Panel heading icons sit in warm tinted tiles, one hue per panel (built from the workstream tint pairs, so contrast holds in light and dark). Hovering a panel lifts the tile, sways the icon once and sprouts a small leaf on its corner. The "What the AI did" rows use the same tiles, one hue per kind of work, clay when a call failed.
- The side rail's page icons each have their own warm color and sway on hover.
- Monday brief: same layout, content and prominence. Two small leaves flank the masthead on the Today teaser and on the full paper; the teaser lifts a touch and the leaves rustle on hover.
- Feedback opens as a dialog from the footer (focus trap, Escape, click outside to close, focus returns to the button). `/feedback` still works: it lands on Today with the dialog open (`?feedback=1`).
- All motion is off under reduced motion; the leaves only fade in.
## Sprig on the desktop: her own app and a desktop app (2026-12-06)
- `/sprig` is Sprig on her own page: no rail, just Sprig, her counts-only speech line and her menu. It has its own manifest (`public/sprig.webmanifest`, scope `/sprig`, Sprig icons), so Chrome and Edge offer **Install Sprig** as an app separate from the desk. The installed window opens small, like a desk buddy, and grows for the menu.
- **Float on top** (and Pop out Sprig in the header) now opens a compact window, just Sprig and her bubble (300 by 270), that grows to the menu size when she is pressed and shrinks back when the menu closes.
- The menu shows the **AI help** level (Suggest, Fill in, Line up). A note sent from Sprig becomes proposals that follow the same heat map.
- **Sprig desktop app** (`desktop/sprig-app`, Tauri 2): a see-through, frameless, always-on-top window that shows `/sprig/desktop` (a page with no background). She opens in the bottom right corner, a press and drag moves her, the window grows for the menu with its bottom right corner pinned and never off screen, and links open in the person's own browser. The page may call only window size, place, drag and close, and open links to this site. `.github/workflows/sprig-desktop.yml` builds Windows, Mac (universal) and Linux installers into the public release `sprig-v0.1.0`. Unsigned: Mac asks once in Privacy and Security, Windows SmartScreen asks once.
- Today's Sprig card has a second button, Sprig as an app, to `/sprig`.

## Invite links sign people up (2026-12-06)
- Bug: invitees opening a copied or WhatsApp invite link saw Clerk's sign-in and "Couldn't find your account". Cause: Clerk's invitation link is `https://<issuer host>/v1/tickets/accept?ticket=...`, but `team:attachInvite` only accepted an accounts-host `__clerk_ticket` shape, so it refused every real link and the copyable link fell back to the desk's own `/join?invite=...`, which carries no sign-up ticket. Under invite-only sign-up a new email can then only sign in, and fails.
- Fix: attach accepts the issuer-host accept-ticket link (look-alikes, other ports and paths still refused), so new invites copy the real ticket link.
- Links already out (the three waiting invites) still work: `/join` with an invite token but no ticket asks `POST /api/team/invites/redeem` for a fresh Clerk ticket for the invited email (no email sent, 1 day, recorded on the invite) and opens it, which comes straight back as the normal ticket sign-up with the email filled in. An email that already has an account gets sign-in with the email filled in. Expired, revoked or replaced links say so.
- Owner invites never get a ticket from a link (T8 emailOnly): they open only from the invite email, so a forwarded link cannot make someone an owner.
- Revoke and Resend now cancel every Clerk invitation the invite made, the emailed one and the copied-link ones (T9 `team:noteLinkTicket`, at most 10 per invite).
- Any page opened with `?invite=` goes to `/join` first, so nobody is left on the guest desk pressing Sign in. `/join` says which email the invite is for, and that Google or GitHub work only with that same email.
- Tests: convex/team.test.ts T7 real-link and look-alike cases (watched to fail on the old code), T8 and T9; inviteHttp redeem and revoke-all; joinFlow steps, redirect, loop guard. Fresh-context review: fixed 1 high (owner invites by link), 1 medium-high (revoke left copied-link tickets alive), 2 medium (redeem before sign-in state was known; loop guard stranded a retry).

## Sprig daily on watch (2026-12-06)
- The Sprig daily switch now means Sprig is working. While it is on, Sprig sits at the top of every page (beside the switch, which now says Watching) and the Tasks list stays one tap away.
- A click on Sprig reads the page: "I can do" (walk your day, pull up late cards, set suggested dates from a project goal, read notes left in the box, fill a sample) and "Yours to do" (proposals waiting for your yes, stale work, cards with no owner). Each page puts its own work first. Counts only, sealed cards out of every count.
- Sprig steps in by itself: new proposals (away from Intake), a card going late, dates it can fill, a card in progress that has not moved for a week, notes left unread on Intake, a quiet page with waiting work, and coming back after five minutes away. One nudge at a time, a 45 second gap, and "Not now" keeps a kind quiet for the day.
- Autonomy follows the AI help level (`src/lib/sprig/autonomy.ts`, which reads the approval heat map gate in `src/lib/agentic/risk.ts`): screen moves only on a tap, desk changes alone only at Line up and only after an 8 second countdown with Stop, approvals never (Sprig walks you to the button), sealed work and judging a person never. Desk changes go through the desk's own calls, so history and Undo come with them.
- Checks: `src/lib/sprig/sprig.test.ts`, `npm run e2e:sprig` (42 checks at 1280 and 390). Visuals kept simple on purpose: the big Sprig redesign is a separate design pass.

## Sprig front and center, and the walk follows AI help (2026-12-06)
- Sprig sits right after "Good evening, name" on Today (64 px, blinks, sways, hops now and then; still under reduced motion). Off, it reads "Wake Sprig" and one click turns Sprig daily on and reads the page; on, "Ask Sprig" opens the page read under it. Other pages get a larger Sprig in the bottom right corner. One Sprig on screen at a time.
- The walkthrough card follows Mo's mockup: a big Sprig over the top left corner of a soft rounded card. Over a running progress bar the card fades so the bar shows through, and comes back on hover, focus or when the run ends.
- Sprig's own hand replaces the old pointer: drawn like Sprig, larger, hovering while it waits and pressing on a tap.
- The walk follows the AI help level through the heat map gate: where the level allows the step (reading notes or moving a card at Auto, approving a complete safe card at Auto), Sprig presses it itself after a 3.5 second countdown with Stop. Otherwise the step is the person's, said in words, with a Switch to Auto button when Auto would allow it. Sealing, and sealed or one-person cards, always wait. "Press it for me" is gone.
- "Line up" is called "Auto" on every screen (the stored level key stays `lineup`).
- The highlight ring is thicker (3 px) and brighter (amber with a soft glow).

## Sprig daily on the top card (2026-12-06)
- With Sprig daily on, the Sprig on the corner of Today's top card (the Sprig stops card) is the Sprig daily one: click her for the page read. With the switch off the card keeps its plain Sprig. The card and plant rail look are unchanged. Sprig copy says she and her.

## A shorter Tour, and rings that stay on target (2026-12-06)
- The Tour comes in two lengths (the RIVANI Welcome pattern): a quick tour of five stops (hello, Needs your yes, the sealed lane told as a whispered secret, the AI help dial, Sprig daily) and a full walkthrough of eight. The welcome banner offers both; the rail's Tour button and Cmd+K start the quick one, Cmd+K also has the full one, and the quick tour's last stop offers the full walkthrough.
- The tour only moves forward: once it leaves a page it never comes back. The dial and Sprig daily stops point at the top bar on whatever page the tour is on, so it no longer hops back to Today just to point at the header.
- The highlight ring follows its target when something above it moves without a scroll (a progress card ending, a new card arriving), in the Tour and in Sprig daily's walks. The Tour also waits for a long scroll to settle before placing its card.
- On a phone, a tall panel near the end of a page gets its top ringed and the card docked below it, so the card never covers what is ringed.
- The Accessibility menu opens above everything on the page: the rail now sits above page content, so the Sprig cards no longer float over the menu.
- Checks: `src/lib/tour/steps.test.ts`, `src/lib/presenter/place.test.ts`, `npm run e2e:tour` (both lengths at 1280 and 390, quick at 2560, ring on target at every stop, Accessibility menu on top), `npm run e2e:guide` (ring on the card it marks).
## Warm icons, leafy Monday brief, Feedback as a dialog (2026-12-06)
- Panel heading icons sit in warm tinted tiles, one hue per panel (built from the workstream tint pairs, so contrast holds in light and dark). Hovering a panel lifts the tile, sways the icon once and sprouts a small leaf on its corner. The "What the AI did" rows use the same tiles, one hue per kind of work, clay when a call failed.
- The side rail's page icons each have their own warm color and sway on hover.
- Monday brief: same layout, content and prominence. Two small leaves flank the masthead on the Today teaser and on the full paper; the teaser lifts a touch and the leaves rustle on hover.
- Feedback opens as a dialog from the footer (focus trap, Escape, click outside to close, focus returns to the button). `/feedback` still works: it lands on Today with the dialog open (`?feedback=1`).
- All motion is off under reduced motion; the leaves only fade in.
## Sprig on the desktop: her own app and a desktop app (2026-12-06)
- `/sprig` is Sprig on her own page: no rail, just Sprig, her counts-only speech line and her menu. It has its own manifest (`public/sprig.webmanifest`, scope `/sprig`, Sprig icons), so Chrome and Edge offer **Install Sprig** as an app separate from the desk. The installed window opens small, like a desk buddy, and grows for the menu.
- **Float on top** (and Pop out Sprig in the header) now opens a compact window, just Sprig and her bubble (300 by 270), that grows to the menu size when she is pressed and shrinks back when the menu closes.
- The menu shows the **AI help** level (Suggest, Fill in, Line up). A note sent from Sprig becomes proposals that follow the same heat map.
- **Sprig desktop app** (`desktop/sprig-app`, Tauri 2): a see-through, frameless, always-on-top window that shows `/sprig/desktop` (a page with no background). She opens in the bottom right corner, a press and drag moves her, the window grows for the menu with its bottom right corner pinned and never off screen, and links open in the person's own browser. The page may call only window size, place, drag and close, and open links to this site. `.github/workflows/sprig-desktop.yml` builds Windows, Mac (universal) and Linux installers into the public release `sprig-v0.1.0`. Unsigned: Mac asks once in Privacy and Security, Windows SmartScreen asks once.
- Today's Sprig card has a second button, Sprig as an app, to `/sprig`.

## AI help audit: Suggest, Fill in, Auto (2026-12-06)
- Mo's report: with Sprig daily on and AI help already at the top level, the walk asked him to press a button, then said Line up would do it for him. Causes: on `main` the walk did not read AI help at all (that lands with the Sprig agentic work); on that work, the step words still said "Press Approve" and "Press Read" (spoken too) while Sprig counted down, Stop or Pause showed "At Auto I would press it for you" to someone at Auto, a card whose owner or date the desk filled was called "always waits" though Intake lands it, and when the Intake hold had already landed every card the walk still said "Your turn, press Approve" at a button that was gone. The Tour told someone at Auto to "set AI help to Auto".
- Fixed: Auto words for every step Sprig presses; Stop and Pause say plainly what happens; the walk reads each card's band from Intake (one `riskOf` for the hold and the walk); "already on the board" moves the walk on; the Tour's dial and yes stops follow the level; the desk agent intro, the live room hand-off hint and Sprig's approve line say what Auto does.
- Line up is called Auto on every screen and in the living docs. The stored value stays `lineup`, so nobody's level resets; a saved `auto` (any casing, or `Line up`) reads as Auto and is written back as `lineup`. The dial follows a change made in another tab, the Sprig pop-out or the /sprig app.
- Checks: `src/lib/agentic/aiHelp.test.ts`, `npm run e2e:guide-auto` (24 checks at 1280 and 390).
## Sprig desktop 0.1.1: same demo in the browser, sign in from Sprig, publisher name (2026-12-06)
- The desktop app keeps its own demo desk, so its links (Live Room, Needs your yes, AI help, the sent-note link) now open the browser with `?demo=1`: the browser shows the same fictional demo and the same counts instead of an empty guest desk.
- Guests on `/sprig` or in the desktop app see a demo note at the top of Sprig's menu and **Sign in for live sync** (Clerk's sign-in card). The desktop window grows to 440 by 720 to make room for it.
- The installers name **HR Initiative Desk** as publisher and copyright (Windows installed-apps list and file details). The Windows and Mac first-open prompts still say unknown or unverified until the builds are code signed.
- Release page and `desktop/sprig-app/README.md` now show Sprig floating over the desk, her menu, and a download table. Pictures in `docs/media/sprig-desktop/`. The site links `releases/latest`.


## Project basics and demo titles (2026-12-06)
- Demo team titles: every fictional demo person (Sam, Dana, Priya, Jordan, Elena, Ravi, Maya, Noor) always shows a title and areas, so owner suggestions by title or area work on any demo desk, including desks loaded before profiles existed or loaded by a member. Only those fictional names are filled, and only where the desk has no title and no areas; real people keep exactly what the desk says (`src/lib/demo/titles.ts`). Loading the demo now also fills a bare demo profile.
- R27 project basics: a project has a status (Not started, Active, At risk, On hold, Done), a one-line status note and a lead, set by a desk owner on the project page, and shown as tags (status, due date, lead) on Today's Projects panel and the project page. Colours, rings and progress bars are unchanged. The note goes through the sensitivity net because everyone reads it.
- Rename a project (owners): every card, meeting, due date and status follows, each card writes a "project" event, a taken name is refused, Undo renames it back.
- Card drawer: move a card to another project (or a new one), set or change its owner (with the suggestion from People titles and areas and a Use button) and its due date. Project and owner: the card's creator or a desk owner; due date: anyone who can read the card. Each writes one event and has Undo.
- The goal date is now called the project due date in the UI (same data, same rules).
- Tests: contract R27 on both adapters, demo titles unit tests, `npm run e2e:projects` (34 checks at 1280 and 390 px).

## Lighter demo, Reset demo, warm scrollbars (2026-12-06)
- Demo desk is lighter: four fictional projects (Open enrollment 2027, Handbook refresh, Q1 hiring and onboarding, Candidate experience), 13 cards, 2 sealed, one proposal per project waiting (4). Year-end reviews and Benefits vendor RFP are gone from new loads; desks loaded before keep what they have.
- Demo dates follow the load day (`src/lib/demo/dates.ts`): the script is written for Dec 6 and every date moves by the same days, so a fresh demo has nothing late and two cards due within three days. The Intake sample moves the same way. SEED_MEETING (the eval fixture) is unchanged.
- Reset demo returns to the light demo instead of an empty desk. Guests: clears the browser desk, loads the demo, Undo brings the old desk back. Signed in: owners press Reset demo in Settings (was "Start a fresh desk"): archives the old desk (nothing deleted) and loads the demo on the fresh one. Also in the command palette.
- Scrollbars are thin, rounded and laurel tinted in light, dark and the Accessibility tones; forced colors uses the system. Rail hovers are a warm step toward the selected tone instead of gray.
## Documents that fit the card, Approve all for follow-ups (2026-12-06)
- Documents: picking a card offers the documents that fit it, best first. "Update the travel and expense section" now gets a policy update memo, not an offer letter. Three new card documents: policy update memo, team announcement, one page brief (every card gets the brief). The rest stay under Other documents. At Auto, picking a card drafts the best fit by itself (a draft only); the card drawer shows the fitting documents with the best fit as the main button. Prompt `documents.md` is now documents-v3 (long blanks copy one passage word for word).
- Follow-ups: Approve all approves every waiting draft in one press, with Undo all. At Auto, drafts nobody is editing are approved by themselves after the 8 second hold with Stop. Approving still sends nothing. Waiting drafts are grouped by owner and capped at 4 with Show more; approved, sent and skipped ones fold into one line each under "Ready for you to send".
- Heat map: three new rows (approve a follow-up draft: low; an edited or reworded one: medium; draft a document: medium).
- Dropdown lists hover and select in laurel on the card color in browsers that support a styled select (Chrome 135 and later); other browsers keep their own list.
- Checks: `src/lib/documents/suggest.test.ts`, `src/lib/documents/cardDocs.test.ts`, `src/lib/agentic/risk.test.ts`, `npm run e2e:documents` (58/58 locally), `npm run e2e:followups` (48/48 locally).

## Sprig at work: Today's stops do the work; tour choice; smoother Sprig daily (2026-12-06)
- Today's top card: every stop has a button that does it, by AI help level. Auto (**Sprig, do it**): Sprig pops up, moves her hand to each routine proposal, approves it one at a time with Stop, then sets missing dates from project goals with Undo, and says plainly what she left for you and why (sealed, about one person, flagged, unclear, blank, another app). Fill in (**Get it ready**): the same list, one confirm. Suggest (**Show me**): she walks you there. **Do all of today's stops** runs them in turn. A stop is ticked only when its work is done; what is left shows "Waits for you".
- With Sprig daily on at Auto, Sprig offers this herself once a day on Today, after an 8 s hold with Stop and Do it now. Demo proposals are not auto-offered.
- Tour: pressing Tour asks Quick (8 stops, about two minutes) or Full (15 stops, about five). Quick adds the Desk, the board and pressure map, and meetings in, the PRD's main jobs.
- Sprig daily sounds less canned: over 60 wordings rotate (never the same line twice in a row, a new opener each day), and the stop lines rotate too. At Auto the countdown starts only after Sprig finishes talking, and she never talks over herself.
- Checks: `src/lib/sprig/stops.test.ts`, `src/lib/guide/day.test.ts` (rotation), `src/lib/tour/steps.test.ts`; `npm run e2e:guide` (countdown after talk, no cut off), `e2e:guide-auto`, `e2e:tour`, `e2e:sprig`, `e2e:agentic` on a local build.

## What's new, from Builder Journal (2026-12-06)
- A version chip at the foot of the rail and a "What's new" link in the footer open a dialog of dated highlights, newest day first, with a link to this changelog. Ported from Builder Journal's version badge and release history. Highlights live in `src/ui/copy/whatsNew.ts`; add a line when a change is worth a judge's eye.
- Loading panels now show ghost rows shaped like the cards that are coming (`Pending` in `src/ui/kit`), so a panel keeps its size while the desk loads. From Builder Journal's skeletons.
- An Offline pill sits at the left of the top bar (and in the phone bar) while the browser has no connection, then says "Back online" for three seconds (only after a real drop). From Builder Journal's offline indicator. It listens to the browser's online and offline events and never polls.

## Sitemap page (2026-12-06)
- New `/map` page, after Talent Brand Studio's sitemap: every page and section of the desk in five groups (the desk, On Today, Settings, Sprig, About), each with its path and one line on what it is for. A search narrows it as you type; "/" jumps to the search. Rows arrive one at a time and their arrows lean toward where they go, both off under reduced motion.
- Linked from the footer on every page, from the command palette ("Open the sitemap"), and from the page not found screen, which now also shows the path that was asked for.
- `/sitemap.xml` (for search engines) lists `/map` too. Copy in `src/ui/copy/sitemap.ts`; a new page or Settings section gets a row there in the same PR.
- Fix (found while testing the sitemap): a link to a part of Today (`/#projects-title` and the like) scrolled there, then the page settled and pulled the view back to the top. Landing now checks again after 1.6 s and puts the target back in view, unless the person has scrolled, typed or tapped since; a newer landing or leaving the page cancels the check (`src/components/shell/Landing.tsx`).

## Motion that confirms (2026-12-06)
- After Talent Brand Studio's motion pass. A done change now reads as done before its words do: the Undo toast rises in with a gold check that draws itself, and the inline notice ("Added to the board.") slides in with a laurel drawn check (`DrawnCheck` in `src/ui/kit`).
- Moving between pages fades the new page in (opacity only, so fixed dialogs are never trapped). The page a visit starts on does not fade, so a hard load stays still.
- An arrow in any button or link leans 3 px toward where it goes on hover or keyboard focus.
- All of it is off under reduced motion; the check then shows whole.

## Roadmap page (2026-12-06)
- New `/roadmap` page, after Talent Brand Studio's: one meeting's path through the desk as a route of six steps (Bring in, Read, Decide, Work, Follow through, Learn), each marked live or building, with lanes below for Live, Building, Next and Later. Picking a step narrows the lanes in place and keeps the pick in `?step=` so a link can share it. "See what shipped each day" opens What's new.
- Honest by rule: an item is live only when it is on main. Copy in `src/ui/copy/roadmap.ts`; a shipped item moves to Live in the PR that ships it. Linked from the footer and the sitemap, and listed in `/sitemap.xml`.
- `scripts/e2e-undo.mjs`: "reset clears the desk" now checks that Reset demo loads a fresh demo desk, which it has done since PR 195.

## Live demo files (2026-12-06)
- `docs/demo/`: a fictional transcript to import on stage (Markdown, plus a Word reading copy the importer does not take), a three minute script to read aloud while Granola or Tactiq records, and an MCP sheet with what to type in Claude and the three lines for the Loom's MCP beat.
- `src/lib/demo/assets.test.ts` reads all three with the built-in reader and checks owners, dates, the sealed split and the documents offered, that the live script's title passes the HR meeting gate and is long enough for the Tactiq cutoff, and that the MCP sheet names every real tool and workflow and nothing else.
- Independent adversarial review and code review: fixed an extra junk proposal in the script, the sealed line made concrete so a meeting summary keeps it, the sheet no longer claims a real propose echoes the sealed count (only a dry run does), retake and owner caveats added, button names corrected.
## Features page and landing showcase (2026-12-06)
- New public page `/features` (bare, like `/welcome`): eleven cards that each play a short scene with captions: AI help dial and heat map, MCP server, Granola and Tactiq with the HR check, the Desk and voice, live room, Monday brief to Slack and email, usage, cost per card and time saved, follow ups, documents, Sprig on the desktop, reminders and calendar files. Each ends with a `?demo=1` link to the real thing. `/features#mcp` opens a card directly. Below the cards, the MCP tools, slash command workflows and prompts to copy for Claude.
- Player rules are pure and tested (`src/lib/features/player.ts`): plays forward and stops on the last step, a press pauses, never plays by itself under reduced motion. Copy tests check the sources scene against the real HR check, the time saved sample against the desk's formula, and that nothing promises undo of an approval. Every stage carries a Sample badge.
- `/welcome` gains "It works where your team already works": a Monday brief Slack post that lands as it scrolls into view (with Post it again), an MCP question from Claude, and lines for the live room, cost and time saved, and meeting sources, plus a Features link in the header. How it works step 3 no longer says every change can be undone. The dimmed line stations rise from 50% to 80% opacity so their headers reach 4.5:1.
- Features is linked from the footer, `/map`, `sitemap.xml`, `/roadmap` and What's new. Check: `npm run e2e:features` (at 390, 1280, 2560 and reduced motion, against a local `next start`).
## Brand assets (2026-12-06)
- `public/brand/` holds the app logo (gold checkmark over an inbox, SVG and 4096 px PNG with transparent corners) and Sprig (SVG and 4096 px PNG on a transparent background), plus 120 px PNGs for the Google OAuth consent screen. Indexed in `docs/BRAND.md`, and pointed to from `CLAUDE.md` and the README so anyone's Claude can find them. Also served at `/brand/...`.

## Google Calendar health and sync fix (2026-12-06)
- First live sync wrote some events and failed others ("8 failed"). Writes now go 2 at a time, retry Google's rate limits and server errors with backoff, stop starting writes after 45 s so the route answers inside 60 s, and keep Google's own reason for the first failure.
- Settings > Connections has a Google Calendar card: status chip, signals (sign-in accepted, stays signed in, calendar reachable, events on the calendar, last sync, last error), Sync now, Check now, Resync everything, Disconnect.
- Options, kept in this browser per person: sync automatically, all open cards or only mine, Google reminder (day before 9 AM, two days before 9 AM, none). Changing an option resyncs once.
- `GET /api/calendar/google?health=1` reads Google live and writes nothing. One sync at a time per tab. Sealed cards are still never sent.
- Check: `node scripts/e2e-gcal-health.mjs <url>` (Google stubbed).

## Clear from sources, explained (2026-12-06)
- The Intake button "Clear N from sources" is now "Reject N proposals from meetings", with a "?" helper tip beside it: it rejects every open proposal a meeting source brought in, nothing is deleted, approved cards stay, Undo on the following note brings them back, and Not now is the way to set meetings aside unread.
- Its confirm no longer names vendors. Demo script and undo audit use the new label.
