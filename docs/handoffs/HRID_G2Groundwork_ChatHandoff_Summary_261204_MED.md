Project: HR Initiative Desk (Outskill hackathon, Group 40) · Date: 2026-12-04 · Role: Mo, product owner and builder, picking the backend and approving spend · Purpose: carry the G1 mockups and G2 groundwork into the backend thread so nothing gets re-litigated.

### Where things stand
The team agreed to build Mo's idea. The deadline is Sunday Dec 6, 10 AM ET. Two draft PRs are open on MohalesD/hr-initiative-mvp: PR 3 (`claude/g1-mockup`, the clickable mockups and the backlog) and PR 4 (`claude/g2-groundwork`, CI green). PR 4 holds every piece that does not need a database: the Tier 1 safety modules, the extraction runner, `/api/extract`, and a live desk that runs on browser storage. In that desk you paste notes, review proposals, approve or reject them, and work the board, which has a sealed lane, Viewing as you or a colleague, share and accept, and undo. There are 161 tests, and verify and build are green. The full flow was checked in headless Chromium at 1280 and 390 px. No backend exists yet, and no paid API key has been used.

### Do this first
1. Get Mo's backend pick. D-001 (Supabase with RLS) stands unless Mo changes it. Convex would move the sealed rule out of row level security and into every query.
2. Get Mo's yes before setting `ANTHROPIC_API_KEY`. Before any key is set, `/api/extract` needs sign-in and a rate limit (a review finding).
3. Read `docs/HANDOFF.md` (G2 entry), `src/lib/data/repo.ts` (rules R1 to R10) and `docs/BUILD_LOG.md` before writing the adapter.

### Decisions locked
- Stack D-001: Next.js on Vercel, Supabase (RLS, anonymous auth), Claude `claude-opus-5-5` behind a provider adapter. Clerk or Convex is backlog B-5, undecided, and nothing has switched.
- Sealed lane D-002: a sealed item is readable only by its creator and people whose invite has been accepted. `board_shareable` is the only thing AI summaries can read. The keyword net fails closed.
- Extraction D-003: one structured call, then a code grounding pass. G2 hardened it: grounding matches whole words; a date needs grounded raw text in ISO form; a paraphrased quote seals the item; the meeting date and names outside the envelope are validated; sensitivity terms are at terms-v2, with plurals.
- Every adapter must pass the same Repo rules (R1 to R10) as the local adapter. The local adapter is the reference.
- Mockups stay off the live link and off here.now until Mo has talked to the team. The room mockup is a private Artifact only.
- Commits carry no Co-Authored-By lines. There are no em or en dashes anywhere. UI strings live in `src/ui/copy.ts`.

### Open decisions and pending
- The backend choice (Supabase or Convex). This blocks the adapter, the RLS tests, and auth on `/api/extract`.
- Spend approval for the Anthropic key. This blocks the real Claude path; the built-in reader covers demos until then.
- `hr_function` on each item is a proposed amendment to D-003 and needs a decision id from the main thread (D-004 to D-020 reserved).
- Whether to pull the Coming soon card from the here.now mockup.
- Mo's review of the room mockup (https://claude.ai/artifact/HGF9LAAou6uStBkT6TBuEo).
- Two review findings for the backend:
  - The approval RPC must re-run the sensitivity net and grounding on the server, and re-scan title edits.
  - `/api/extract` needs auth and a rate limit.

### Next steps
1. Build the Supabase schema with RLS, `can_read_item`, `board_shareable` and an approval RPC that re-runs the net.
2. Write a Supabase Repo adapter that passes the existing Repo tests, plus RLS tests run by a Test Author first, then a fresh-context reviewer.
3. Switch the desk from the local adapter to the backend behind the same interface, and add anonymous sign-in for the two demo users.
4. Add auth and a rate limit on `/api/extract`, then the Claude key once Mo says yes.
5. Get a Vercel preview, then do a phone width check, a dark mode check and a contrast audit.
6. Stretch goals from the backlog: browser dictation (B-1), then the LiveKit room (B-6). LiveKit's Build plan is free and stops at its limit instead of billing.

### Boundary and pointers
This is a continuity note only. It does not update Linear, Notion or the portfolio. Related state lives in:
- `docs/BACKLOG.md` on `claude/g1-mockup` (B-1 to B-7);
- `docs/PLAN.md` and `docs/contracts/`;
- the judging scorecard (https://claude.ai/artifact/DaBWreZkC2B7WJVRCa6Scj);
- the live mockup (https://astral-monsoon-e6sc.here.now/);
- project memory note `hrid-hackathon-plan`.
