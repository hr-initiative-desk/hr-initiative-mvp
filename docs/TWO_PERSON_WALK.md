# Signed-in two person walk (progress board item 2)

Owner: applications-akbari (Akbari, Group 40). Status: checklist ready, walk NOT RUN yet.

The guest demo proves the sealed lane with a "Viewing as" switch in one browser. This walk proves it with **two real signed-in people** on the live link, where the rules are enforced by the server (Convex, from the Clerk identity), not by the page.

## Setup

- Live link: https://hr-initiative-mvp.vercel.app/ (not `?demo=1`).
- **Person A** and **Person B**: two invited Clerk accounts, each in their own browser (or one normal window and one private window). Each person signs in themselves.
- Fictional data only. Every title and name below is made up. Never type a real employee's details.
- Do not press Start a fresh desk or Reset: this is the shared team desk. Clean up with Reject or by moving cards to Done at the end.
- Write down the time of each step, and take a screenshot when a result is wrong.

## Steps

| # | Who | Do | Expect | Result |
|---|---|---|---|---|
| 1 | A and B | Sign in. Open Today. | Both see "Signed in as (name). This is the shared team desk." and the same project list. | |
| 2 | A | Intake: paste the notes below, press Read the notes. | Proposals appear for A. The leave one is **Sealed**. | |
| 3 | B | Open Intake (no refresh needed, wait 5 s). | B sees **none** of A's proposals or notes (proposals and notes are creator only). | |
| 4 | A | Approve the two standard proposals. | They land on Work. | |
| 5 | B | Open Work, wait up to 5 s. | B sees the two new cards without a refresh (live sync). | |
| 6 | A | Approve the sealed proposal. | It lands in A's Sealed lane. | |
| 7 | B | Look at Today, Work, People, the project counts in the rail, Ask the desk ("what is due this week"), Ctrl K search for "leave". | The sealed card is **nowhere**: no title, no count, no search hit. | |
| 8 | A | Open the sealed card, press Share with (B's name). | Toast: "Shared with (B). They see it once they open it." | |
| 9 | B | Look for "Open the item (A) shared with you", press it. | B now sees the sealed card, still marked sealed. | |
| 10 | B | Today: Monday brief, and the Desk agent ("Clear the bottlenecks"). | The shared sealed card is **not** in the brief or the agent's plan (AI and summaries read shareable cards only). | |
| 11 | A | Move one standard card to In progress. B moves the same card at the same moment. | One move wins; the other person sees a clear "changed by someone else" message, not a silent overwrite. | |
| 12 | A | Undo the move from the toast or History. | History shows the move and the undo as two events. B sees the card go back. | |
| 13 | B | Settings, Team. | B sees names and roles only, no counts or scores. A member does not see owner-only buttons. | |
| 14 | A and B | Open Live room. | Both can join (members only). Each line is tagged with the right name. | |
| 15 | A | Clean up: move the test cards to Done (or Reject the proposals). | The desk is tidy for the demo. | |

Notes to paste in step 2 (all fictional):

```
Attendees: Riley Moss, Jordan Vale
- Benefits fair flyer is late. Riley Moss will send the final flyer by December 9.
- Jordan Vale will book the room for the benefits fair by December 10.
- Casey Lin asked for medical leave starting in January. Riley Moss will send the leave paperwork by December 8.
```

## What counts as a failure

- Any sealed title, count or search hit visible to B before step 9.
- B sees A's notes or proposals at any point.
- The shared sealed card shows up in the Monday brief, Ask the desk or the agent's plan.
- A second move silently overwrites the first.
- Anything that rates or ranks a person.

## Results

Filled in after the walk: date and time, browsers, pass or fail per step, screenshots of any failure, and anything NOT RUN.
