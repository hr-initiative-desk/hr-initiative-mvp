# Product docs

Two standalone HTML files. Open them in a browser; no build step.

- [`BRIEF.html`](BRIEF.html): the team brief. Five-station flow, red lines, scope, stack, timeline, good first PRs and non-code roles. Last updated Dec 4, 2026.
- [`PRD.html`](PRD.html): the product requirements document, v2.13 (Dec 5, 2026). What is live on main, what is being built, what comes after the hackathon, a MoSCoW priority on every row, and sort by priority.

The PRD is also published as an artifact. If the two differ, the published artifact is the source of truth until the next copy lands here.

## The progress board (section 2.1), kept current

- [`BOARD.md`](BOARD.md): section 2.1 as Markdown: open to claim, claimed, open pull requests (with what each is waiting for), merged in the last 24 hours, done. Built from `ASSIGNMENTS.json` plus the pull requests' `[item:N]` tags. Do not edit it by hand.
- `.github/workflows/team-board.yml` runs every 5 minutes and on every pull request event (`scripts/sync-board.mjs --autopilot`, rules in `scripts/lib/board.mjs`, tests in `scripts/lib/board.test.mjs`). It merges docs-only pull requests that are green and conflict free, labels conflicts `needs-update`, and posts the board to the issue "Progress board (live)". Code pull requests wait for a review; the label `hold` keeps any pull request out.
- Locally: `npm run board:sync` (needs `GITHUB_TOKEN`; `-- --offline` rebuilds from `ASSIGNMENTS.json` only, `-- --dry-run` prints and writes nothing).
