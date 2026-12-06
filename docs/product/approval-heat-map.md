# Approval heat map: what waits for a person, by risk

Decided by Mo on 2026-12-06 (D-006). Replaces the blanket rule "a person approves every card". Code: `src/lib/agentic/risk.ts` (tests in `risk.test.ts`). The AI help dial at the top of the desk (Suggest, Fill in, Auto; Auto was called Line up until 2026-12-06, and is still stored as `lineup`) picks how much routine work the desk does by itself; the heat map decides what is routine.

## The three axes

| Axis | 0 | 1 | 2 | 3 |
|---|---|---|---|---|
| Reach | changes a proposal only | one board card | many cards, or the whole team sees it | leaves the desk (email, Slack, another app) |
| Reversibility | | one-click undo, or stopped before it happens | undo takes work or is partial | cannot be undone (a sent message) |
| Sensitivity | | standard work | about one named person | sealed |

Plus two kinds of doubt:
- **Guess**: the desk filled a blank owner or date itself, marked AI filled with its reason.
- **Doubt**: the grounding pass flagged the card, the notes gave the owner or date only as ambiguous (a date the desk resolved from "next Friday" still counts as stated), a field is still blank, or the notes came from another app (a connector or an MCP client) rather than a person on the desk.

## Bands (the worst axis wins, never an average)

| Band | When |
|---|---|
| Critical | sealed, or leaves the desk and cannot be undone |
| High | about one person, leaves the desk, cannot be undone, or doubt |
| Medium | reaches many cards, undo takes work, or a guess |
| Low | one board card, undo or stop in one click, standard, nothing guessed |
| Minimal | a proposal only, one-click undo, standard |

## What each AI help level does

| Band | Suggest | Fill in | Auto |
|---|---|---|---|
| Minimal | one press | **by itself** | **by itself** |
| Low | one press | one press | **by itself** |
| Medium | one press on a checked list | one press on a checked list | **by itself** |
| High | a person, one at a time | a person, one at a time | a person, one at a time |
| Critical | a person, one at a time | a person, one at a time | a person, one at a time |

"By itself" always means shown first and stoppable. Fills carry an AI filled mark and an Undo. Auto turns the dial red with "AI can make mistakes" beside it. At Auto, complete safe cards wait 8 seconds in a bar that says how many and has a Stop button; stopped cards stay in the Ready list for one press; otherwise they land and the desk says how many it put on the board. Moving the dial off Auto cancels the hold. A card on the board cannot be un-approved yet (only its edits undo), which is why the hold comes before the approval, not after. Critical never runs by itself at any level, in code as well as here (`gate()` checks it before the level).

## The desk's actions on the map

| Action | Reach | Rev. | Sens. | Band | Wired |
|---|---|---|---|---|---|
| Fill a blank owner or date on a proposal | 0 | 1 | 1 | Minimal | Yes (Fill in, Auto) |
| Draft a follow-up nudge (nothing sends) | 0 | 1 | 1 | Minimal | Drafts already appear by themselves |
| Approve a card the notes stated in full | 1 | 1 | 1 | Low | Yes: by itself at Auto |
| Approve a card the desk filled | 1 | 1 | 1 + guess | Medium | Yes: by itself at Auto |
| Approve a flagged, ambiguous or blank card, or one from another app | 1 | 1 | 1 + doubt | High | One at a time |
| Desk agent step: move one shared card or link what it waits on | 1 | 1 | 1 | Low | Yes: by itself at Auto, with Undo all under the plan (opening a card stays a press) |
| Approve many cards at once | 2 | 1 | 1 | Medium | A person's press, as before |
| Approve a card about one person | 1 | 1 | 2 | High | One at a time, as before |
| Approve a follow-up draft (lines it up for the owner; nothing sends) | 1 | 1 | 1 | Low | Yes: by itself at Auto after the 8 second hold with Stop; Approve all is one press at Suggest and Fill in |
| Approve a follow-up draft a person edited or the AI reworded | 1 | 1 | 1 + guess | Medium | Approve all (one press); never by itself while a person is editing it |
| Draft a document from a card (a draft, never approved or sent) | 0 | 1 | 1 + guess | Medium | Yes: picking a card at Auto drafts the best fitting document; Suggest and Fill in preselect it for a press |
| Connect another app (MCP key or sign-in) | 3 | 2 | 1 | High | Settings, one at a time |
| Approve, share or invite on a sealed card | 1 to 2 | 1 to 2 | 3 | Critical | One at a time, as before |
| Send an email, a Slack post or a nudge; turn on the Monday brief | 3 | 3 | 1 | Critical | A person turns it on; scheduled sends run under that yes |

## Red lines that still hold
- Sealed items never leak: never in AI summaries, never spoken, never in emails, Slack or logs. Sealed is critical on the map, so it always waits for a person.
- No field scores, ranks or recommends action on an individual employee. Cards about one person are high, so they always wait for a person.
- Every change writes `item_events`; undo is a new event. Automatic approvals go through the same approval call as a press, by the person who chose the level.
- Another app can only propose. Its proposals count as doubt (high), so they never land by themselves.

## Not built yet
- Un-approve: return a card from the board to Needs your yes. Until then the hold with Stop is the undo for Auto.
- Auto runs while the Intake page is open; the server does not check the level (an automatic approval and a press look the same in the history).
- A per-card "Added by Auto" mark in the history (today the toast says how many; the history shows the person who set the level).
- A Settings page for the level and a plain-words guide to this map (Mo parked the guidelines and FAQ page until near the end).
