# HR Initiative Desk: hackathon MVP plan

Status: **D-001 to D-003 approved by Mo, 2026-12-04.** Next: G0 scaffold.
Tags: project: hrid · build_type: micro · mode: Fast (no Mode line in project instructions means Fast; this plan's three decisions are the one check-in)
Date: 2026-12-04. Owner: Mohales Deis. Drafted by Claude under Mo's direction.

## 0. The one-paragraph version
An HR lead pastes meeting notes. The AI proposes action items, fills owner and due date only when the text states them, and flags the blanks. Every item gets a sensitivity check; anything about an individual employee, pay, discipline, medical, leave or an investigation goes to a sealed lane that the database itself hides from everyone except the creator and invited people. The AI suggests RASCI (Responsible, Approve, Consult, Support, Inform). Nothing reaches the board until a person approves it, and every accepted change can be undone. It maps to the hackathon's **Task Management App** idea ("turn meeting notes into editable action items, assign owners and deadlines, track completion on a task board; AI extracts owners and deadlines where mentioned for users to review"), then goes past it with the HR layer the PRD v0.4 and the teardown say every other build skipped: confidentiality, RASCI and human-approved AI.

**Why this wins against the field.** The teardown found that every cohort build ships Kanban plus AI subtasks in two hours. Judges will see that app ten times. Ours is the only one that can *prove*, live, that a colleague's query returns zero rows for a sealed item (section 4, "View as colleague"), and that shows the source sentence behind every owner and date it filled.

## 1. Decisions for Mo (sign off before any code)

### D-001 Stack. Recommendation: Next.js (App Router, TypeScript) on Vercel, Supabase (Postgres, RLS, anonymous auth), Anthropic API with Claude Opus 5.5 (`claude-opus-5-5`)
| Option | For | Against |
|---|---|---|
| **A. Next.js + Supabase + Anthropic (recommended)** | One deploy: the API route holds the Anthropic key, so no edge-function deploy dance (TBS lost time to D224 import maps). RLS gives database-level sealing. PRD section 12 already picked this. Claude Code is the source of truth, not a no-code builder | Not the stack the hackathon page suggests |
| B. Vite + React + Supabase Edge Functions (TBS stack) | Most reusable code from talent-brand-studio | Two deploy targets; edge function bundling was a repeated wall in TBS |
| C. Bolt + Supabase + OpenAI (hackathon suggestion) | Matches the brief word for word | The teardown's own builder said Bolt is wrong for regulated data; exposed-key warnings; harder to show harness engineering; teammates can't review a diff |

**Judging risk (flag).** The idea list says "How to Build: use Bolt, Supabase, OpenAI". It reads as guidance, not a rule, but I can't see the judging rubric. Three cheap hedges:
1. **Ask the organizers one question before kickoff:** "Is the suggested stack required, or scored?" (Mo, 1 minute.)
2. **Keep Supabase** (it's in the suggested stack either way).
3. **Put the model behind one adapter** (`lib/ai/provider.ts`), so if OpenAI is required or a sponsor prize needs it, the swap is one file plus an eval rerun. Default stays Anthropic.
4. If a teammate only knows Bolt: Bolt can open a GitHub repo, so they can still work on the Next.js app.

Model notes (checked against the current Claude API reference, 2026-12-04): `claude-opus-5-5` is the current default ($4 in / $20 out per million tokens). Extraction uses **structured outputs** (`output_config.format` with a JSON schema, via `client.messages.parse()` and Zod), not forced tool use (forced `tool_choice` returns a 400 on Opus 5.5). Set `effort` explicitly (Opus 5.5 defaults to `medium`); start at `medium` for the live demo's latency and measure `high` on the eval. Enable server-side refusal fallbacks (`fallbacks: "default"`). Frontier model only, per Mo's standing rule (TBS playbook 01).

### D-002 Sealed lane enforced in the database. Recommendation: RLS (row-level security) on every table, a fail-closed sensitivity gate, and a "View as colleague" live proof
Full contract: `docs/contracts/sealed-lane.md`. The short version:
1. **Every row has an owner and a workspace; RLS is on everywhere** with explicit GRANTs (TBS law).
2. **`items.sealed boolean not null default false`.** The select policy is: not sealed and you're a workspace member, **or** sealed and you created it, **or** you have an accepted row in `item_access`. One `security definer` helper, `can_read_item(item_id)`, so child tables (RASCI, events, comments) inherit the rule without recursive policies.
3. **Source notes are creator-only.** The pasted meeting text contains the sensitive sentences, so `meetings` and `proposals` are readable only by their creator. Sealing the card but leaving the transcript readable would be the classic leak.
4. **The AI path can't see sealed rows by construction.** The Monday brief (Should) reads through a `security_invoker` view `board_shareable` that excludes `sealed = true`, and every AI call logs its item ids to `ai_calls`. A test asserts no sealed id ever appears there (PRD FR-03 pattern).
5. **Fail closed.** A deterministic keyword net (pay, salary, PIP, termination, discipline, FMLA, leave, medical, accommodation, investigation, complaint, plus an employee-name heuristic) runs after the model. If either the net or the model says sensitive, the item is proposed as sealed. A person can unseal; the unseal is logged. "Rules count, AI writes" (PRD principle 5).
6. **No-login demo still uses real RLS:** Supabase anonymous sign-in gives each visitor a real `auth.uid()`, a private demo workspace seeded with the open enrollment kickoff, and a second anonymous "colleague" identity. Later, `linkIdentity` upgrades the anonymous user to email without losing data, so auth wiring is additive.

Alternatives I rejected: hiding sealed items in the UI only (the exact gap the teardown found); a separate schema or table for sealed content (stronger isolation, roughly double the code, not worth it in 48 hours); column encryption (key management we can't do well in a weekend).

Flag: the sealed text does reach Anthropic once, during extraction, because the model must read the notes to classify them. That's consistent with the red line ("never reads sealed items *for summaries*"), but an HR buyer will ask. The pitch answer: one classification pass, logged, never reused, never in briefs; production would use zero data retention. If Mo wants it stricter, the keyword net can pre-mask flagged sentences before the call, at a recall cost.

### D-003 Extraction output schema. Recommendation: one structured-output call, then a deterministic grounding pass that blanks anything the text doesn't support
Full contract: `docs/contracts/extraction-schema.md`. Key choices:
- **Every item carries `source_quote`**, a verbatim span from the notes. The UI highlights it in the transcript when you open a card ("show your work").
- **Owner and due are objects with a status:** `stated`, `missing` or `ambiguous`, plus the evidence text. Relative dates ("by Friday") resolve only if the meeting date is stated; otherwise they stay raw and flagged.
- **Code enforces the blanks, not trust.** After the call, a grounding check nulls any owner whose name doesn't appear in the notes and any due date whose raw text doesn't appear, and flags it. The model can't invent an owner even if it tries.
- **Sensitivity is `standard` or `sealed`** with categories (individual_employee, pay, discipline, medical, leave, investigation) and a one-line reason. No severity score, no recommendation field. The schema has nowhere to put a judgment about a person, which is how the first red line is enforced structurally.
- **RASCI is a suggestion** with `basis: stated | inferred`; at most one Responsible and one Approver (PRD FR-07).
- One call, not three. A single call is faster and has one failure point; the UI still shows the three stages (extract, sensitivity, RASCI) because the rules pass genuinely runs after it.

## 2. Scope (from Mo's brief, unchanged)
- **Must:** paste notes, extracted items with blanks flagged, sensitivity check, RASCI suggested, human approves, Kanban board with a sealed lane. Plus: no-login demo with one seeded meeting (open enrollment kickoff with at least one sensitive item), a live link, graceful errors when the AI call fails.
- **Should** (only after the must-have flow passes end to end **twice in a row**): AI Monday status brief (never reads sealed items); approve by magic link for a guest approver.
- **Out:** playbook library, HR calendar, jurisdiction overlay, multi-client mode, living docs.
- **Red lines:** the AI never scores or recommends action on an individual employee, never reads sealed items for summaries, never sends anything without human approval. (Approval of board cards now follows the risk heat map, D-006: routine cards can land by themselves at Line up; sensitive and outbound work always waits for a person.)

## 3. Build plan as /goal runs (1 to 3 hours each)
Each run is one `/goal`, one branch, one PR, ending with the standard thread report (done with hashes, NOT RUN, decisions with reversal, blockers, what to look at first). Model per run follows Mo's "Sonnet for mechanical steps".

| Run | Goal statement (what `/goal` gets) | Model | Hours | Rigor | Done when |
|---|---|---|---|---|---|
| **G0 Scaffold** | Seed the repo: Next.js, Tailwind with the Deus Labs tokens, docs set (CLAUDE.md, DESIGN.md, DECISIONS, CHANGELOG, HANDOFF, build-lessons, BUILD_LOG), gates (typecheck, lint, no-dash check, vitest), Supabase project linked, Vercel preview live | Sonnet 5.5 | 1 | Tier 2 | Preview URL loads the shell at 390 px and 1280 px; `npm run verify` green |
| **G1 Mockup** | One full-flow HTML mockup Artifact: paste, review proposals, sealed lane, board, undo, error state. Deus Labs system. For Mo's taste sign-off and the team pitch | Opus 5.5 + impeccable critique | 1.5 | Design gate | Mo approves the look (or rounds logged) |
| **G2 Data layer** | Schema and RLS per `sealed-lane.md`; anonymous demo sessions; seed script; RLS test suite written first by a Test Author subagent, watched to fail, then made to pass; fresh-context Reviewer | Opus 5.5 (Test Author on Opus; seed data on Sonnet) | 2.5 | **Tier 1** | `npm run test:rls` green incl. "colleague sees zero sealed rows", "meetings creator-only", "audit table rejects update/delete" |
| **G3 Extraction** | `/api/extract`: prompt file with version line, `<source>` envelope (TBS pattern), structured output to Zod, grounding pass, keyword net, `ai_calls` log, typed errors, 10-fixture eval | Opus 5.5 | 2.5 | **Tier 1** (schema, envelope) | Eval: 0 invented owners or dates on 10 fixtures; every sensitive fixture sealed; failure modes return friendly errors |
| **G4 Review and approve** | Proposal review screen: cards with flagged blanks, sensitivity badge and reason, RASCI chips, edit, approve, reject, approve-all-standard; source-quote highlighting | Opus 5.5 | 2.5 | Tier 2 | Approving writes items via one RPC; nothing lands unapproved (e2e) |
| **G5 Board and undo** | Kanban with sealed lane, drag, event log, undo of any accepted change, "View as colleague" toggle, seeded demo path | Opus 5.5; drag wiring on Sonnet | 2.5 | Tier 1 for the toggle's query, Tier 2 for UI | Toggle shows the same query returning zero sealed rows; undo restores prior state |
| **G6 Demo hardening** | Error states (AI down toggle, cached seeded extraction), phone width, copy pass, e2e of the whole flow run twice in a row, demo script, backup screen recording | Sonnet 5.5 for copy, e2e scaffolding and recording; Opus for fixes | 1.5 | Gate | **Must-have flow passes twice in a row** on the live link |
| G7 Should: Monday brief | Brief from `board_shareable` only, every line links to its card, held for approval, never sent | Opus 5.5 | 2 | Tier 1 (sealed exclusion test) | Test proves no sealed id in the brief's `ai_calls` row |
| G8 Should: magic-link approver | Guest approves one item by link; approval recorded; no account | Opus 5.5 | 2 | Tier 1 (token scope) | Link expires; guest sees only that item |

Pre-hackathon target: G0 to G6 (about 14 run-hours). That's the "polished no-login mockup with persistence" Mo wants before team assignment, and it's real code, so the team can keep it.

**Where Sonnet runs:** G0 entirely; seed data and fixtures in G2 and G3; drag-and-drop wiring; copy and docs; e2e scaffolding; the demo recording; BUILD_LOG upkeep. **Where Opus stays:** anything Tier 1 (RLS, schema, envelope, grounding), prompts, review screen logic, and every independent review.

## 4. Demo path (what judges see, about 3 minutes)
1. Open the live link. No sign-in. "Open enrollment kickoff" is already loaded.
2. Click **Extract**. Three stages animate. Seven proposals appear; two have amber "Owner not stated" chips; one has "Due date not stated".
3. One card is sealed: "Follow up with Jordan about leave dates before the enrollment window". Reason: names an individual and mentions leave.
4. Click a card: its source sentence lights up in the notes. Fill a blank owner, approve all, watch them land on the board.
5. **View as colleague.** The sealed lane goes empty, with a footnote showing the actual query and "0 rows returned by the database". This is the moment.
6. Drag a card, hit Undo. Toggle **Simulate AI outage**, extract again: a calm error, the notes are kept, "Add items by hand" works.

## 5. Turn cap
- **Per /goal run:** hard stop at **150 turns or 3 hours**, whichever comes first. Commit a checkpoint at least every 30 turns.
- **Stop early** if the same gate fails three times after three different routes (Blockers protocol: isolate one variable, three routes, retest, report evidence), or on any Never without Mo item.
- **Whole pre-hackathon build (G0 to G6):** cap at **900 turns**. If we hit 700 and G6 isn't started, cut scope inside the remaining runs (polish first), never Tier 1 tests.
- **This planning thread:** 20 more turns to finish sign-off edits.
- Every run logs turns used in `docs/BUILD_LOG.md`, so the post-build retro has real numbers (Mo's TBS retro wanted exactly this evidence).

## 6. How this uses Mo's harness (and what it adds)
- **Mode Fast, Build type Micro**, tags on everything (`project: hrid`, `build_type: micro`) per `hub/BUILD_TYPES.md`.
- **TBS playbook rules reused as is:** seed the docs first (02), DESIGN.md first (02), R-Tier 1 contract-first loop with Test Author and fresh Reviewer (04), HTML mockups or deployed links only, never loose PNGs (01), NOT RUN honesty (01), merge on green for small changes (hub MODE.md D591).
- **The standing team, first real trial:** the design lead and engineering lead drafts in `hub/team/` run as gate reviews at the end of G1 and G6. This is the first build to use them as standing roles, which answers open question 8 in `hub/BUILD_TYPES.md` with evidence.
- **Learning loop:** walls go to `docs/build-lessons.md` in the same PR; terms go to `hub/glossary/` in one batch near the end; BUILD_LOG feeds the packaging Mo will take to the orchestrator.
- **New for the harness (proposed, trial):** a per-run "goal card" template (goal, model, hours, rigor, done-when, turn cap) at the top of each PR. If it holds, it becomes a playbook rule.

## 7. Ideas beyond the brief (only the ones that earn their place)
| Idea | Verdict | Why |
|---|---|---|
| "View as colleague" live RLS proof | **Do (G5)** | Turns an invisible security property into the demo's best moment. No other team will have it |
| Source-quote highlighting | **Do (G4)** | Makes "only when stated" visible and trustworthy |
| Cached seeded extraction plus "Simulate AI outage" | **Do (G6)** | Judging requires graceful errors; a demo that can't fail on stage |
| Backup screen recording (record-demo skill, Playwright) | **Do (G6)** | Wi-Fi at hackathons fails |
| impeccable critique as a design gate | **Do (G1, G6)** | Already vendored in TBS; needs its engine preinstalled or it's NOT RUN |
| 21st.dev components | **Maybe, narrowly** | A command palette or toast is fine if restyled to Deus tokens. Don't import a Kanban; a generic one will fight the sealed lane and the theme |
| Krea or ChatGPT image | **One asset at most** | An empty-state or landing illustration in the Deus palette. Not worth a run |
| ElevenLabs voiceover | **Only if a video submission is required** | Otherwise noise |
| Blender | **Skip** | No 3D in this product |
| Firecrawl or Parallel | **Skip in product; one use in prep** | Use once to pull the hackathon's judging criteria when published |
| Granola or Tactiq import | **Skip** | Paste covers it; meeting ingestion is PRD 7.12, a Could |

## 8. Risks
| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Stack deviation costs points | Unknown | High | Ask organizers; provider adapter |
| Model fills an owner that wasn't stated | Medium | High (breaks the core promise) | Grounding pass in code; eval of 10 fixtures |
| Sensitive item misclassified as standard | Medium | Critical | Keyword net, fail closed, human confirms every item |
| Anonymous-auth abuse on the public link | Medium | Low | Rate limit per IP on `/api/extract`; demo workspaces expire after 7 days (demo data only) |
| Live AI latency on stage | Medium | Medium | Seeded meeting uses a cached result; live run optional |
| Design system attribution | Low | Medium | Mo believes the tokens are Deus Labs (his own venture's); confirm before using the DEUS LABS wordmark in a team product |
| Teammates arrive with a different plan | Medium | Medium | The live link plus the mockup is the pitch; the repo is clean enough to hand over |

## 9. What Mo does next
1. Approve D-001 to D-003 (or change them).
2. Create the empty repo (see the reply) so the plan can be committed and G0 can start.
3. Ask the organizers whether the suggested stack is required.
