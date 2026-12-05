# Task 2: Judge's-eye walkthrough and bug report

**Contributor:** Group 40 teammate (Akbari)
**Date:** Sat Dec 5, 2026, about 12:40 PM ET
**Where:** live site https://hr-initiative-mvp.vercel.app/?demo=1, guest (not signed in), fresh browser
**Screen sizes:** 1440 x 900 laptop and 390 x 844 phone
**Path followed:** `docs/DEMO_SCRIPT.md` (Today, Intake with Granola sample meetings, approve, Work move and undo, People, view as a colleague, Desk agent, phone check)

## Summary

The core promise holds. Sealed work disappears everywhere for a colleague (pages, counts, the side menu). Undo works. The Desk agent answers with OpenAI. No browser console errors, and no page scrolls sideways on a phone.

The biggest risk for judging is **Intake after "Try with sample meetings"**. A guest judge gets the built-in reader. It reads "Dana Ortiz sends it by December 8" and still shows "Owner not stated". That looks like the app's main feature failing.

## Status after Saturday's fixes (updated about 3:30 PM ET)

| # | Finding | Status |
|---|---|---|
| 1 | Sample meetings show "Owner not stated" for named owners | **Fixed** in PR 76 (merged through 84): a mid line name counts when the notes list that person; Mo's "Open Enrollment" case stays blank |
| 2 | Titles are the raw sentence, cut mid word | **Fixed** in PR 73 (Mo): short action titles, cut on a word boundary |
| 3 | "Shah" instead of "Priya Shah"; "due January 16" not read as a date | Name **fixed** in PR 76. Date still open |
| 4 | Desk agent repeats existing links, then contradicts itself | **Partly fixed** in PR 77 (Mo): no relink of a card that already waits on one. The "move a blocked card to In progress" step not rechecked |
| 5 | Phone menu hides People and Live room | **Fixed** in PR 85 (merged as 89) |
| 6 | Viewing as resets to You on refresh | **Fixed** in PR 78 (merged as 81) |
| 7 | Empty "Other work" project after the sample meetings | Open |
| 8 | A quick double click moves a second card | Fix in PR 95 (board item 40) |
| 9 | Blank owners can be approved without a nudge | Open question for Mo |
| 10 | Laptops card sits under Open enrollment 2027 | Open question for Mo (seed data, technically right) |

## Findings, most important first

### 1. High: sample meetings show "Owner not stated" when the owner is named
- **Steps:** Intake, Granola, Try with sample meetings, Select all, Read 2 selected.
- **Saw:** 7 new proposals. 5 of them name a person in the quoted sentence, but the chip says "Owner not stated":
  - "Open enrollment reminder email goes out Monday. Dana Ortiz sends it by December 8"
  - "...Dana Ortiz will start the interactive process..." (sealed one)
  - "Two recruiter seats are open. Marcus Lee will post both roles by December 12"
  - "...Priya Shah will update the kit and the first-week checklist by January 9"
  - "...Marcus Lee will add an automatic calendar reminder..."
- **Expected:** the owner filled in, since the notes state it. The README says owners are filled "only when someone actually said them", and here they were said.
- **Likely cause:** `src/lib/ai/local.ts` (built-in reader). The `OWNER` pattern only matches a name at the **start** of the line. Granola bullets put the name in the second sentence, and a short bullet is kept as one sentence, so the name is never at the start.
- **Why it matters:** judges are guests, so they only ever see the built-in reader on Intake.

### 2. High: proposal titles are the raw sentence, cut mid-word
- **Same steps as 1.** Titles look like:
  - "New hire welcome kit is out of date; Priya Shah will update the kit and the first-week che"
  - "IT laptop setup still takes three days. Someone should ask IT for a same-day setup plan (n"
- **Expected:** a short task title, like the demo desk has ("Update the new hire welcome kit").
- **Likely cause:** `local.ts` line 140, the title is the whole bullet sliced at 90 characters.
- These long titles also show on Today under "Waiting for you".

### 3. Medium: half names and missed dates
- **Same steps.** "Buddy program stays... Priya Shah owns the guide, due January 16."
  - Owner shows as **"Shah"**, not "Priya Shah".
  - Date shows **"Date not stated"**, but the sentence says "due January 16".
- **Likely cause:** in `local.ts`, the `SHORT` owner pattern takes the single word before "owns". The `DUE` pattern accepts "by", "on" and "before" but not "due".

### 4. Medium: the Desk agent suggests things that are already done, then contradicts itself
- **Steps:** Today, Desk agent, Clear the bottlenecks (planned by OpenAI).
- **Saw:** step 1 says "Mark *Set up review reminders in the HRIS* as waiting on *Publish the year-end review timeline*". The board already shows that card as "Waits on Publish the year-end...". The same goes for the travel and expense card.
- Steps 3 and 4 then suggest moving those same blocked cards to In progress, while the work they wait on is not done.
- **Expected:** no step that repeats an existing link, and no "start it" step for a card whose blocker is still open. The agent could suggest a check-in with the blocker's owner instead (the README says it drafts check-ins, but none was drafted here).

### 5. Medium: on a phone, the top menu hides People and Live room
- **Steps:** any page at 390 px wide.
- **Saw:** the tab row shows Today, Intake, Work, then only a cut-off People icon. Live room is fully off screen, and nothing hints that the row scrolls. A grey bar under Today and Intake looks like an underline on the selected tab.
- Also, the header (title on 3 lines, a "Sign in" button wrapped to 2 lines, the tab row, Viewing as, Reset demo) takes about half the screen before any content.
- **Idea:** a shorter title on phones, a fade at the right edge of the tab row, or icons with short labels.

### 6. Low: "Viewing as: A colleague" resets to "You" on a page refresh
- **Steps:** switch to A colleague, then refresh or type a URL.
- **Saw:** back to "You", and the sealed cards show again.
- No data leaks (switching back is the safe direction). But if a judge refreshes mid-proof, it looks like the sealed work came back. Saving the choice for the session would avoid the confusion.

### 7. Low: an empty "Other work" project appears after the sample meetings
- **Steps:** read the sample meetings.
- **Saw:** a new project "Other work" in the side menu with "0 open", and on Today a ring "0 of 0 done, 7 need a yes".
- **Idea:** ask which project the sample meetings belong to, or put them in a fitting demo project.

### 8. Low: after a move, the arrow under your mouse belongs to the next card
- **Steps:** Work, Board, press the arrow on the first Open card.
- **Saw:** the card moves, and the next card slides up under the same spot with its arrow highlighted. A quick double click moves a second card. Undo fixes it, but it can surprise a judge.

### 9. Low (question): blank owners can be approved without a nudge
- **Steps:** Intake, Approve on "Find someone from IT for the payroll cutover test" (Owner not stated).
- **Saw:** it went straight to the board. The README says a person "fills the blanks". Today hides the Approve button for blank-owner rows, but Intake allows it. Is that on purpose? A one-line "Approve with no owner?" hint could help.

### 10. Low (question): "Order laptops for the four January starts" sits under Open enrollment 2027
- It is an onboarding task (Area: Onboarding), and there is a "Q1 hiring and onboarding" project. It comes from the open enrollment kickoff meeting in the seed (`src/lib/data/seed.ts` line 10), so it is technically right, but a judge may read it as misfiled.

## What worked well (worth saying in the pitch)
- Sealed lane: in colleague view, sealed cards vanish from Today, Work, People, the side menu counts and the accountability web. The People page explains it in plain words.
- The source quote on every proposal makes the AI easy to trust.
- The medical accommodation proposal was sealed by the safety net, even with the built-in reader.
- Undo toast plus the "Undone. The history keeps both steps." banner.
- The Desk agent answered in about 10 seconds with OpenAI, and every step has Approve and Skip.
- No console errors, and no sideways scroll on any page at 390 px.

## Not checked (NOT RUN)
- Signed-in mode, the Live room audio, Ask by voice, the Monday brief copy, Ctrl K palette, the 2 minute tour, light mode, a 27 inch screen.
