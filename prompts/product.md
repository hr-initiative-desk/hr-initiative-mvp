version: product-v2 (2026-12-05)

The product brief for HR Initiative Desk, written as a prompt for Claude Code and for teammates. Part 1 is the current brief and changes as the product changes. Part 2 is the original kickoff prompt, kept word for word. Keep both in step with `docs/PLAN.md` and `docs/DECISIONS.md`.

# Part 1: Current brief

You are working on HR Initiative Desk (working name), a hackathon entry in the Task Management App track. Deadline: submit by Sun Dec 6, 9:30 AM ET (hard close 10 AM ET). Read `CLAUDE.md`, `CONTRIBUTING.md` and `docs/HANDOFF.md` before changing anything.

## The product
An HR lead brings in a meeting (pasted notes, a transcript, or the live room). The AI proposes action items and fills owner and due date only when the notes state them; otherwise the blanks are flagged. Every item gets a sensitivity check: anything about one employee's pay, discipline, medical details, leave or an investigation is sealed, visible only to its creator and people they invite. The AI suggests RASCI roles (Responsible, Approve, Consult, Support, Inform). Nothing reaches the board until a person approves it, and every accepted change can be undone.

Why it wins: other entries ship a Kanban board with AI subtasks. This one shows the source sentence behind every owner and date it fills, and proves live that a colleague sees zero sealed rows.

## Red lines (never change these without Mo)
- The AI never scores, rates, ranks or recommends action on an individual employee. No field anywhere holds such a judgment.
- AI summaries never read sealed items.
- Nothing is sent anywhere, and nothing reaches the board, without a person's approval.
- Fictional data only.

## What is built (on `main`)
- Must-have flow: Intake (paste or load sample notes, read, review proposals with flagged blanks, sealed badge, RASCI, approve or reject), Work board with a sealed lane, history and undo.
- Trust proof: "View as a colleague" on People shows zero sealed rows, filtered where the data is read.
- Should-have done: Monday brief from shareable items only.
- Beyond the brief: Today page with "Ask the desk", People (accountability web, counts never ratings), Work pressure map, Live room (typed or dictated lines, AI punctuation tidy as a proposal, send to desk), Settings and admin, guided tour, simulated AI outage with notes kept.
- Judging needs: guest demo with no sign-in at `/?demo=1` with a seeded open enrollment meeting that has a sealed item, live link https://hr-initiative-mvp.vercel.app/, calm errors and a fallback reader when the AI fails.

## Not built yet
- Should-have: approve by magic link for a guest approver (planned as run G8 in `docs/PLAN.md`).
- Speaker credited live audio in the room depends on LiveKit keys on the live link.

## Out of scope
Playbook library, HR calendar, jurisdiction overlay, multi-client mode, living docs.

## Stack (see `docs/DECISIONS.md`)
Next.js on Vercel. Convex for data and live sync (no row level security, so the sealed lane is enforced in every Convex function through `convex/lib/access.ts`). Clerk for sign-in, with a guest path. LiveKit for the live room. AI through `/api/extract`: Claude or OpenAI when a key is set (OpenAI is the live reader, D-004), otherwise the free built-in reader. Runtime prompts live in `prompts/` (see `prompts/README.md`).

# Part 2: Original kickoff prompt (product-v1, 2026-12-04, word for word)

Plan Mode. 48-hour hackathon build, new standalone repo named hr-initiative-mvp. Working product name: "HR Initiative Desk" (rename later).

Product: an HR-specific action tracker. An HR lead pastes meeting notes or a call transcript. The AI extracts action items and fills owner and due date ONLY when they were stated in the text; otherwise it leaves them blank and flags them. Every item gets a sensitivity check: anything naming individual employees, pay, discipline, medical, leave or investigations goes to a sealed lane visible only to the creator and invited users. The AI suggests RASCI roles (Responsible, Approve, Consult, Support, Inform). Nothing lands on the board until a human approves it; every AI change is a proposal and every accepted change can be undone.

Must-have flow: paste notes -> extracted items with blanks flagged -> sensitivity check -> RASCI suggested -> human approves -> Kanban board with a sealed lane.
Should-haves (only if the must-have flow works end to end twice in a row): AI-written Monday status brief; approve-by-magic-link for a guest approver.
Out of scope: playbook library, HR calendar, jurisdiction overlay, multi-client mode, living docs.

Red lines: the AI never scores or recommends action on an individual employee, never reads sealed items for summaries, and never sends anything without human approval.

Judging and demo requirements: a no-login demo path with one pre-seeded meeting (an open enrollment kickoff with at least one sensitive item), a working live link, graceful errors when the AI call fails.

Decide with me before writing code: (1) stack, defaulting to Next.js on Vercel plus Supabase with row-level security and the Anthropic API; (2) how the sealed lane is enforced at the database level, not just hidden in the UI; (3) the extraction output schema. Then produce the build plan, a turn cap, and a build log file. Use Sonnet for mechanical steps.

What I really want to do is take this HRPM artifact and match it to a hackathon idea related to the task manager option so you can see the options. I'm narrowing the scope to meet the requirements of the hackathon, but going beyond because I want to win! We must be glorious!

I do want to see how good you can be with new elements and things I haven't considered. You have a lot of MCPs and skills we could pull from 21st.dev, plus my design skills.

Mainly, I want you to be highly aware of and attuned to my harness.

The hackathon hasn't launched yet, and I haven't even been put on a team, but there's no need to wait. By the time I step onto a team, I want to already have a very nice mockup that can be judged fairly. It doesn't need sign-in just yet, but we should have a solid mockup showing persistence, how it works, and how it looks. The wiring can always be hooked up later if they choose what I show them.

# Changelog
| Version | Date | Change |
|---|---|---|
| product-v1 | 2026-12-04 | Original kickoff prompt (Part 2) |
| product-v2 | 2026-12-05 | Added Part 1, the current brief: Convex, Clerk and LiveKit stack, what is built, magic link still open |
