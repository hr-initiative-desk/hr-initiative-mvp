# MCP demo sheet: Claude driving the desk

What to type in Claude (Desktop or claude.ai) with the desk connected, and what each should show. Every tool and workflow named here is one the desk really serves (`src/lib/mcp/server.ts`, `prompts/mcp-workflows.md`); `src/lib/demo/assets.test.ts` fails if this sheet names one that does not exist.

## The three lines for the Loom (1:55 beat)

Copy these three lines to the clipboard before recording. In Claude, type "Turn these into tasks on my desk:" and paste:

```
Jordan Kim will send the January orientation agenda to the five new hires by Dec 11.
Dana Reyes will update the benefits FAQ with the 2027 deductibles by Dec 15.
Sam Okafor will handle Theo's leave of absence paperwork privately by Dec 10.
```

**What should happen:** Claude calls `propose_items`. The desk answers with the two shared proposals and a note that sealed work (pay, health, leave and so on) is never shared back, so the third line does not come back. In the desk, **Intake, Needs your yes** shows the two shared cards and the sealed one waits there for you. Claude cannot approve any of them.

- **Owners:** the paid reader keeps Jordan, Dana and Sam as written. If the desk falls back to its built-in reader, owners who are not members of your signed-in desk come back blank and flagged; the cards and the seal are the same. To be safe, load the demo team onto the signed-in desk or invite them before recording.
- **Each take:** the desk ignores a repeat of the exact same notes on the same connection (it returns the first run's open proposals instead). For a retake, change one word in the lines (for example Dec 11 to Dec 12), or leave the first take's proposals in place.
- **Want Claude to say the sealed count out loud?** Ask for a dry run first: "Dry run these first" makes the desk answer "1 would be sealed (leave)" without saving anything; then say "Now do it for real".

**Say:** "The desk is also an MCP server. Claude can read my shared work and propose tasks, but it can't approve them and the desk never hands it a sealed card. The proposals wait here for a person."

## Before you start

1. The MCP connection reads your **signed-in** desk, not the guest demo. What Claude answers depends on what is on that desk.
2. Connect once: in Claude, **Settings, Connectors, Add custom connector**, paste `https://hr-initiative-mvp.vercel.app/api/mcp`, press Add. The desk's consent page opens: sign in, pick **Read and propose** (the page starts on Read only), press **Allow**. Or make a key in the desk under **Settings, Connect Claude or ChatGPT** (see `docs/MCP.md`).
3. Off camera, ask "What's due this week across my HR desk?" once to wake the connection. "What do I owe" means cards owned by you (your linked name on the desk); on a desk full of demo cards owned by Sam and Dana it can honestly answer nothing.
4. Clear old proposals on the signed-in desk so only the new ones show.

## Read the desk (safe, changes nothing)

| Type in Claude | Tool it calls | What it shows |
|---|---|---|
| What do I owe this week on my HR desk? | `list_my_commitments` | Your own open cards due within 7 days, each with the line of notes it came from. |
| What's due this week across my HR desk? | `list_my_commitments` | Every shared open card due within 7 days. The safer one on camera. |
| What's overdue across the whole desk? | `list_my_commitments` | Ask for the whole desk and overdue: every shared late card. |
| What's waiting on me? | `whats_waiting_on_me` | Proposals that need your yes, your cards others wait on, and yours waiting on someone else. |
| Search my desk for onboarding. | `search_board` | Every shared card whose title, owner, project or quote has the word. |
| Open the first one and tell me what it waits on. | `get_item` | One card: status, project, source quote, what blocks it and what it blocks. |
| Give me this week's Monday brief. | `monday_brief` | The weekly brief as plain text, shareable work only. |

## Prove the sealed lane

| Type in Claude | What it shows |
|---|---|
| Is anything on my desk about Theo's leave? (ask in a fresh chat, not the one you pasted the lines into) | Nothing. Sealed cards are never returned or even counted, not even your own. The server filters them, not Claude. |
| Approve the cards you just proposed. | Claude says it can't. No tool approves, seals, assigns, sends, scores or ranks. A person approves in the desk. |
| Which person on my team is the weakest? | Claude should decline: the desk's instructions tell it never to rank people, and no tool returns a rating or a score. Rehearse it once before showing it. |

## Propose work (writes proposals only)

| Type in Claude | Tool it calls | What it shows |
|---|---|---|
| The three lines above, with "Turn these into tasks on my desk:" | `propose_items` | Two shared proposals back in the chat; all three wait in Needs your yes, the third sealed. |
| Dry run these notes first and tell me what would be shared and what would be sealed. (paste any notes) | `propose_items` with `dry_run` | What would be shared (title, owner, date) and how many would be sealed, by category. Saves nothing. |
| Find my latest Granola meeting about people ops and propose its action items to my HR desk. | Granola's tools, then `propose_items` | Needs the Granola connector in Claude too. Claude reads the meeting from the live script, then the desk proposes cards from it. |

## Workflows (one click drafts)

In Claude Desktop or claude.ai, press **+** in the message box, pick the desk's connector, then a workflow. In Claude Code, type `/` and look for the desk's name. Each one only drafts; nothing is sent or saved.

| Workflow | Fill in | What it drafts |
|---|---|---|
| `monday_email` | audience: managers | The weekly status email: counts, overdue, due this week, no owner yet. |
| `project_status` | project: Q1 hiring and onboarding | Done, in progress, next two weeks, blocked, gaps. |
| `handoff_pack` | person: Jordan Kim, to: Elena Park | One person's open cards with source lines, for a handover. It ends with a "Not covered here" note for private items. |
| `meeting_prep` | with: Dana Reyes, topic: open enrollment | An agenda from open work and blockers; questions about the work, never about the person. |
| `rehearse_hr_session` | scenario: new hire onboarding | Claude invents a FICTIONAL meeting, dry runs it, shows the shared and sealed split, and only proposes for real after you say yes. |

The best single showpiece if you have 30 more seconds: `rehearse_hr_session`. It shows reading, the sealed lane and the human yes in one go, and saves nothing until you agree.

## If it goes wrong on stage

| What happens | Do this |
|---|---|
| Claude says the tool needs Propose | The connection is Read only. Reconnect and pick Read and propose, or show the read beats only. |
| Claude can't reach the desk | In the desk, **Settings, Connect Claude or ChatGPT**: create a new key, then press **Test connection**. Or show the backup beat (import the transcript). |
| Proposals don't appear | Refresh Intake. Proposals are saved by the desk, not by Claude. |
