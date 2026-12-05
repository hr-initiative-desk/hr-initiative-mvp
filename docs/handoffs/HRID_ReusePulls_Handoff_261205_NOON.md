# HR Initiative Desk: reuse pulls and polish handoff (Sat Dec 5, about 12 PM ET)

For the next build thread. Read this, then `CLAUDE.md`, `CONTRIBUTING.md`, `docs/DESIGN.md` and the older handoff `docs/handoffs/HRID_CoreBuild_Handoff_261204_EVE.md`. Deadline: submit by **Sun Dec 6, 9:30 AM ET**. Goal is first place; judging is code elegance, use cases and agentic. Mohales wants functionality first, then visual polish (flash and motion that says what changed, less density for newcomers).

## 1. What this thread merged (Dec 5)

Each idea was taken from one of Mohales's other repos and rebuilt for this desk's laws. It was not copied.

| PR | What | Came from |
|---|---|---|
| 51 | Eval runner `npm run eval`, scorer `src/lib/evals`, CI ratchet `evals/baseline.json` | Talent Brand Studio evals |
| 54 | Cmd+K palette (`src/lib/palette`, `src/components/shell/CommandPalette.tsx`). Never approves | Builder Journal |
| 57 | Undo toast, not-found, error and global-error pages | Builder Journal |
| 59 | Simple and Full view (`data-advanced`, `data-simple-only`, localStorage `hrid-view`). The tour forces Full | Talent Brand Studio |
| 60 | Work Cards view (`src/lib/cards/order.ts`), local-day groups, sealed lane group | Builder Journal |
| 61 | `/welcome` landing page outside the app frame, looping demo with a pause button | TBS and Builder Journal landings |
| 62 | Phone proposal stack on Intake (one at a time, Previous and Next) | solo-recruit-os |
| 63 | Earned autonomy, the quick yes (`src/lib/trust/ledger.ts`, `useTrust`, `QuickYes`) | solo-recruit-os trust graduation |
| 64 | AI activity panel on Settings (`src/lib/ai/activity.ts`, `aiLog.ts`) | Builder Journal ai-activity |
| 66 | Contrast checks on the real tokens (`src/lib/contrast`), light and dark, with a dark drift guard | TBS tokens.contrast.test |
| 67 | "Approve N standard" uses the quick yes gate (`canGraduate`) | consistency fix |
| 68 | `CountUp` in the kit, count-ups on stats and counts, progress bars glide | DESIGN.md motion rules |

The rules that hold these features:
- **Quick yes:** 5 clean one-by-one approvals in an HR area earn an offer. It is opt-in per area, one click turns it off, and 2 rejections while on turn it off by itself. It never applies to sealed proposals or ones with a sensitivity category, and it is checked again in `approveMany`. Rows need an owner, a date and no grounding flag. The ledger is per browser: `hrid-trust-v1:<workspace>:<actor>`.
- **AI activity:** stores counts and opaque ids only, never note text. Outcomes show only after the desk loads. Failed and thrown calls are logged. Key: `hrid-ai-log-v1:<scope>`.
- **Bulk approve:** sealed proposals and categorized ones are left for a one-by-one look. `scripts/e2e-live.mjs` approves the leftovers one at a time.

## 2. Checks every PR ran

- `npm run verify` (CI gate `verify`; 794 tests on main after PR 66).
- `npm run build`, then `npx next start -p 3100`. Then `npm run e2e:live -- http://localhost:3100` (60 checks) and `npm run a11y:live -- http://localhost:3100` (axe; it scans /welcome, the quick yes, and AI activity).
- Headless Playwright at 1280 and 390 px for the new screen. Screenshots go in `/mnt/project-files/hrid-build/dec5/<feature>/`.
- A fresh-context review subagent for anything trust-critical. Tell reviewers never to `git checkout`; they use `git show`.
- NOT RUN on all of them: signed-in walk, Codex adversarial review (not installed in cloud), paid reader runs (no key in cloud).

## 3. Gotchas

- After a squash merge, restart the branch: `git fetch -q origin && git checkout -qB <branch> origin/main && git merge -q -s ours --no-edit origin/<branch>`, then push. Force push is blocked. Forgetting this gives conflicts on the next merge.
- Motion that axe scans must animate transform only. Text mid-fade fails contrast.
- Intake stats sit in a Full view panel: set `localStorage hrid-view=full` before scripted checks.
- The kit is imported by server components (`/room`, legal pages), so hooks go in their own `"use client"` file (see `src/ui/kit/CountUp.tsx`).
- New copy goes in `src/ui/copy/<feature>.ts` to avoid `copy.ts` collisions with parallel threads.
- Commit as MohalesD with no Co-Authored-By lines. Squash merges always pass `commit_message`.
- Vercel preview checks on PRs are known to fail or warn; `verify` is the gate.

## 4. Still open, in suggested order

1. More demo wow in the same motion language: a ring that draws itself for project progress on Today, a status chip that pops once when a card lands.
2. A visual pass at a 27 inch screen (never checked by this thread).
3. A server-side record for the trust ledger and AI log if the judges ask "what if I switch browsers" (both are per browser today, and that is stated in the UI).
4. PRD status map (artifact source `/mnt/project-files/hrid-prd/index.html`): add PRs 51 to 68.
