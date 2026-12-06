# Contributing to HR Initiative Desk

HR Initiative Desk was originated by Mohales Deis (CrackedHR). Contributions are welcome under the MIT License; keep the copyright notice and credit when you reuse it.

Thanks for helping. Two minutes of reading here saves a review round.

## How work flows
- Branch off `main`, one feature per pull request, small is better. Mo merges.
- Run `npm run verify` before you push (typecheck, lint, the no-dash check, tests). CI runs the same.
- Use fictional people and data only. Never paste real employee details anywhere in the repo.

## Build the UI from the kit
The app follows the Version 3 mockup (`mockup/hr-desk.html` on the `claude/g1-mockup` branch). To keep it one design while many people add to it, every screen is built from the shared parts:

| Need | Use | File |
|---|---|---|
| A page title with the laurel full stop | `PageHeader` | `src/ui/kit/index.tsx` |
| A card around a region | `Panel` (pass `icon`, `meta`, `tone="sealed"` for sealed work) | same |
| A status or tag | `Chip` (tones: neutral, warn, danger, ok, seal, laurel), `FunctionChip` for HR areas | same |
| A button | `Button` (variants: primary, quiet, icon, ghost; pass a Lucide `icon`) | same |
| A labelled input | `Field` plus `fieldClass` | same |
| A list inside a card | `Rows` and `Row` | same |
| A quote from the notes, a number tile, an empty state, a bar | `Quote`, `Stat`, `Empty`, `Progress` | same |
| The app frame (side rail, phone top bar) | `AppShell`, already wraps every page | `src/components/shell/AppShell.tsx` |
| Desk data and actions (items, proposals, approve, move, undo) | `useDesk()` | `src/components/desk/DeskProvider.tsx` |

Add a page by creating `src/app/<name>/page.tsx` that renders a component from `src/components/pages/`. Add it to the rail in `AppShell.tsx` only if it is one of the jobs a person does every day; otherwise link to it from a page.

## Design rules (Mo's, not negotiable)
- No one-sided colored bar or edge on anything: no top or left stripe on cards, no underline on a selected tab. Emphasis is a tinted fill inside a full 1 px hairline.
- Shapes: 12 px cards, 8 px controls, 2 px chips. Lucide icons at 18 px (16 in small buttons), never emoji.
- Category color is a soft tint with its dark ink pair, always next to a text label. Colors come from tokens in `src/app/globals.css`; never hard-code a hex in a component (the rail's gold is the one exception, as in the mockup).
- No gradients, glass, glows, eyebrow labels over headings, or decorative heroes inside the app.
- Motion only says what changed, under 1 second, and stops under reduced motion.
- Check your screen at 390 px, 1280 px and a wide monitor. No sideways scrolling.

## Words
- Every UI string lives in `src/ui/copy.ts`.
- No em or en dashes anywhere (the check fails the build). Plain, calm sentences.
- Never score, rank or recommend action on an individual employee. Counts of work are fine; judgments of people are not.

## Safety rules the code enforces
Read `CLAUDE.md` "Laws" before touching data, AI or the sealed lane. Sealed items are filtered where data is read (Convex functions), not hidden in the page; keep it that way.

## No GitHub? You can still contribute
You can add real work without touching Git. Pick a task from the menu (test meetings with answer keys, a judge's-eye walkthrough, proofreading, copy review, deck and video scripts, brand images, translations, market facts, a feature spec), do it with your own AI, and hand it in as a Google Doc link or a file in the team group with the task number. Mo or a thread turns it into a pull request and credits you by name in the README Team section and the CHANGELOG.

The full menu, with a copy-paste prompt, time estimate, hand-in route and "done" check for each task, is in the team document "Ways to contribute to HR Initiative Desk" and summarized in section 19 of `docs/product/PRD.html`. Ground rules: fictional data only, nothing that scores or ranks a person, no long dashes.

Have Claude Code (or another coding AI) and a local copy of the repo? There is a code lane too: add edge-case tests to a helper that already has tests, apply a copy review to `src/ui/copy.ts`, add fixtures to `evals/fixtures/all-fixtures.md`, make one small accessibility fix, or add a translation file. One task per pull request, about 3 files, and `npm run verify` must pass. Off limits: `convex/`, `src/lib/sensitivity`, `src/lib/envelope.ts`, `src/lib/ai`, sign-in and keys, `package.json`, the lockfile and `.github/`. Write those up and post them instead. Never paste a key or add a `.env` file.

Curious about GitHub? A first pull request is three steps: click the pencil icon on a file on GitHub, choose "Create a new branch and start a pull request", and post the link. The Saturday PR clinic playbook has screenshots.
