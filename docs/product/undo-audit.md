# One-way actions audit (Dec 5)

Mo skipped a meeting in Intake without knowing what Skip did, and could not get it back. This audit lists every action that
changes or hides something, what it does now, and what changed in this PR. Rule: a reversal puts back exactly what that one
press changed, through the same creator-only and sealed-lane checks as the action itself.

| Action | Where | Before | Now |
|---|---|---|---|
| Skip a source meeting | Intake, New from your sources | One click, gone for good (id kept, title lost) | Renamed **Not now** with a line saying what it does; Undo toast; **Skipped (n)** list with **Put back**; meetings skipped before this change are found once and listed there |
| Reject a proposal | Intake, Needs your yes | One click, no way back | Undo toast reopens that proposal (new `reopenProposal`, creator only) |
| Reject N proposals from meetings | Intake | Confirm, no way back | Confirm plus Undo that reopens exactly the proposals this clear rejected |
| Reset demo (guest) | Rail, Settings | One click wiped the browser desk | Undo toast restores the old copy |
| Remove a custom area | Settings | One click | Undo toast adds that area back |
| Change someone's role | Settings | One click, same button reverses | Undo toast; stepping yourself down asks first (you could not undo it) |
| Disconnect a live source | Settings, Intake | One click sign-out | Asks first |
| Skip an agent step | Desk box | One click | Undo button beside Skipped |
| Move a card (arrows, drag, agent) | Work | Undo toast and history | Unchanged (drag uses the same `desk.move`) |
| Seal or unseal | Work | Undo toast | Unchanged |
| Change area, waits on | Drawer | Undo in Work history | Unchanged |
| Approve, Approve all standard, Quick yes | Intake | Creates cards, written to history | Unchanged: the yes is the intended action; cards can be moved or closed. Desk box approve-all already has Undo |
| Follow-up Skip | Follow-ups | Undo button | Unchanged |
| Revoke an agent or MCP key | Settings | Confirm | Unchanged: a revoked key cannot come back, so confirm is right |
| Start a fresh desk | Settings | Confirm, archives (never deletes) | Unchanged |

Graceful degradation checked: a source that does not answer says so and retries on the next check; a sign-in that lapsed
shows **Sign in again**; a meeting that fails to read stays listed with "Could not be read last time"; the AI falls back to
the built-in reader. Fixed here: a failed status check used to show live sources as signed out; it now keeps them as they were.

Known limit: undoing a reject does not take back the trust ledger's "rejected" mark for that area (it errs toward asking more).
