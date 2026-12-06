version: product-v2.19 (2026-12-06)

The product brief for HR Initiative Desk, written as a prompt for Claude Code and for teammates. Part 1 is the current brief and changes as the product changes. Part 2 is the original kickoff prompt, trimmed to the product ask (personal framing removed). Keep both in step with `docs/PLAN.md` and `docs/DECISIONS.md`.

# Part 1: Current brief

You are working on HR Initiative Desk (working name), a hackathon entry in the Task Management App track. Deadline: submit by Sun Dec 6, 9:30 AM ET (hard close 10 AM ET). Read `CLAUDE.md`, `CONTRIBUTING.md` and `docs/HANDOFF.md` before changing anything.

## The product
An HR lead brings in a meeting (pasted notes, a transcript, or the live room). The AI proposes action items and fills owner and due date only when the notes state them; otherwise the blanks are flagged. Every item gets a sensitivity check: anything about one employee's pay, discipline, medical details, leave or an investigation is sealed, visible only to its creator and people they invite. The AI suggests RASCI roles (Responsible, Approve, Consult, Support, Inform). What reaches the board by itself is set by the AI help level and the approval heat map (D-006): at Auto, routine low and medium risk cards land after an 8 second hold with Stop; sealed, one person, flagged and outbound work always waits for a person. Every accepted change can be undone.

Why it wins: other entries ship a Kanban board with AI subtasks. This one shows the source sentence behind every owner and date it fills, and proves live that a colleague sees zero sealed rows.

## Red lines (never change these without Mo)
- The AI never scores, rates, ranks or recommends action on an individual employee. No field anywhere holds such a judgment.
- AI summaries never read sealed items.
- Nothing is sent anywhere without a person's approval. What reaches the board by itself is set by the AI help level and the approval heat map (`docs/product/approval-heat-map.md`): at Auto (shown in red with "AI can make mistakes"), complete safe cards land after a short hold the person can stop; sealed cards, cards about one person, and anything that leaves the desk always wait for a person.
- Fictional data only.

## What is built (on `main`)
- Must-have flow: Intake (paste or load sample notes, read, review proposals with flagged blanks, sealed badge, RASCI, approve or reject), Work board with a sealed lane, history and undo.
- Trust proof: "View as a colleague" on People shows zero sealed rows, filtered where the data is read.
- Should-have done: Monday brief from shareable items only. An owner can turn on a weekly email of it in Settings (Monday 8 AM their time, one typed address, Send me one now, Turn off, history; unsubscribe link in each email). Sent through Resend from a Convex hourly cron; without `RESEND_API_KEY` on Convex every send is a dry run. Rules: `convex/briefMail.ts`, `src/lib/brief/email.ts`, `docs/BRIEF_EMAIL.md`. The same brief can post to one Slack channel (owner pastes an incoming webhook link; it stays on the server; `convex/briefSlack.ts`, `src/lib/brief/slack.ts`).
- People profiles (R19): title, the areas each person owns, start date and an avatar chip; owners edit them on People. When the notes name no owner, Intake suggests one from area or title only, with its reason, and a person still clicks Use and approves (never workload, tenure or anything a person did). Fixtures: `evals/fixtures/owner-suggestions.md`.
- Beyond the brief: Today page with "Ask the desk", People (accountability web with a second RACI table view, counts never ratings), Work pressure map, Live room (typed or dictated lines, AI punctuation tidy as a proposal, send to desk: Intake lands on the notes with a suggested project and meeting title, each with its reason; at Auto the desk reads them on its own with a progress bar and lands on the new cards), new arrivals in Needs your yes sorted first on a sage surface with a New tag until the person leaves Intake, Settings and admin (in sections, with Usage and cost: tokens per call, estimated spend, run rate and cost per approved card from each AI route's own usage report; guests see the signed-in controls as a read-only preview), a Tour presented by Sprig (the mascot), quick (eight stops: the Desk, meetings in, your yes, the board and pressure map, the sealed lane, the AI help dial, Sprig daily) or full (fifteen), chosen each time Tour is pressed, that ends on Sprig daily (the agentic helper: while its switch is on, Sprig sits at the top of every page, reads the page on a click and lists what it can do and what is yours, and steps in by itself on new proposals, late cards, dates it can fill, stale work, unread notes, a quiet page or a return; it sits by the greeting on Today and in the corner elsewhere, and its walks press what the AI help level allows (Auto) after a countdown with Stop that starts once Sprig finishes talking, in rotating words so she does not repeat herself, never sealed work; on Today each top-card stop has a button that does the work: at Auto Sprig approves the routine proposals one at a time with Stop and fills dates from project goals with Undo, at Fill in she prepares it and asks one confirm, at Suggest she walks you there; sealed, one-person, flagged and outbound work always waits), Sprig on the desktop (counts only: Pop out Sprig floats her over every app in Chrome or Edge, /sprig installs her as her own app, and a Sprig desktop app shows her with no window around her, always on top), simulated AI outage with notes kept. A landing page at `/welcome` (made up data, reads nothing from the desk): a hero card to approve, a looping line of one meeting moving through the desk with the sealed lane still, a playable desk for the three AI help levels (rules in `src/lib/welcome/play.ts`), and a colleague view that counts zero sealed rows. Below it, a section for the Monday brief in Slack and email, asking the desk from Claude over MCP, the live room, cost and time saved, and meeting sources. A Features page at `/features` plays every feature as a short card (made up data, every stage marked Sample), each ending in a `?demo=1` link to the real thing, plus the MCP tools and prompts to copy for Claude.
- Desk as an MCP server (`/api/mcp`, `docs/MCP.md`): Claude or any MCP client reads shared cards (never sealed) with source quotes and proposes new work that waits for a person's yes; Claude on the web, Claude Desktop and ChatGPT connect by signing in (OAuth 2.1 with PKCE, consent page, revoke in Settings), other clients by a key made, tested and revoked in Settings; calls are logged with counts only. Five slash-command workflows (Monday email, project status, handoff pack, meeting prep, rehearse an HR session) draft from shared cards, and `propose_items` with `dry_run` shows what would be shared and sealed without saving (`prompts/mcp-workflows.md`).
- Follow-up agent: on Today, the drawer, Cmd+K and the desk agent's `follow_ups` tool. Drafts a kind nudge for each late or soon due commitment on the shareable board, to the card's owner only, quoting its notes, about the work and never the person. Drafts wait for a person's Approve, then Copy or Open in mail; nothing sends. The overnight desk runs once a day on the first visit (built-in writer, no AI spend) and lists what changed. Cards whose notes trip the net are left out.
- Names and titles (R24, R25): anyone signed in sets their own display name in Settings, You (never a teammate's name or a look-alike of it; their card links stay; Undo puts the old name back). Desk owners change anyone's title in place on People or Settings, Team, with Undo; titles only feed owner suggestions, and each change is audit-logged by account id only.
- One progress card for everything that runs (`src/ui/kit/RunProgress.tsx`): step labels when the steps are known, an honest glide and the seconds when not, Cancel where nothing is half saved, done and failed states with words, still under reduced motion. Used by reading notes, the demo load, source checks and reads, document drafts, the desk agent, follow-up rewrites, brief sends, invites, the connection test and Insights.
- Documents (Dec 6): only real documents are offered for a card (policy, SOP, confidentiality agreement, FAQ, checklist, offer letter, policy acknowledgment); the card list shows only cards whose work is a document, grouped by type, with no fallback; message work belongs to follow ups. Each is a full one to nine page document with numbered sections, roles, revision history and signature blocks, printable and downloadable as .docx. Topic packs (travel and expenses, remote work, onboarding, recruiting contractors, open enrollment, dependent eligibility, payroll deductions, payroll cutover, employee handbook, interviewing, system access, candidate data, candidate questions) give the body real content; the AI only fills blanks from the card. Every open demo card is document work.
- Judging needs: guest demo with no sign-in at `/?demo=1` with a seeded open enrollment meeting that has a sealed item, live link https://hr-initiative-mvp.vercel.app/, calm errors and a fallback reader when the AI fails.

## Not built yet
- Should-have: approve by magic link for a guest approver (planned as run G8 in `docs/PLAN.md`).
- Speaker credited live audio in the room depends on LiveKit keys on the live link.
- Planned, owned by Mo: Success metrics and admin insights, an owner-only Settings panel with desk-level time to completion, tasks completed, estimated time saved and agent assists. Aggregate only, never per person, sealed work excluded. Spec: `docs/product/PRD.html` section 13.1.

## Out of scope
Playbook library, HR calendar, jurisdiction overlay, multi-client mode, living docs.

## Stack (see `docs/DECISIONS.md`)
Next.js on Vercel. Convex for data and live sync (no row level security, so the sealed lane is enforced in every Convex function through `convex/lib/access.ts`). Clerk for sign-in, with a guest path. LiveKit for the live room. AI through `/api/extract`: Claude or OpenAI when a key is set (OpenAI is the live reader, D-004), otherwise the free built-in reader. Runtime prompts live in `prompts/` (see `prompts/README.md`).

# Part 2: Original kickoff prompt (product-v1, 2026-12-04, trimmed to the product ask on 2026-12-05)

Plan Mode. 48-hour hackathon build, new standalone repo named hr-initiative-mvp. Working product name: "HR Initiative Desk" (rename later).

Product: an HR-specific action tracker. An HR lead pastes meeting notes or a call transcript. The AI extracts action items and fills owner and due date ONLY when they were stated in the text; otherwise it leaves them blank and flags them. Every item gets a sensitivity check: anything naming individual employees, pay, discipline, medical, leave or investigations goes to a sealed lane visible only to the creator and invited users. The AI suggests RASCI roles (Responsible, Approve, Consult, Support, Inform). Nothing lands on the board until a human approves it; every AI change is a proposal and every accepted change can be undone.

Must-have flow: paste notes -> extracted items with blanks flagged -> sensitivity check -> RASCI suggested -> human approves -> Kanban board with a sealed lane.
Should-haves (only if the must-have flow works end to end twice in a row): AI-written Monday status brief; approve-by-magic-link for a guest approver.
Out of scope: playbook library, HR calendar, jurisdiction overlay, multi-client mode, living docs.

Red lines: the AI never scores or recommends action on an individual employee, never reads sealed items for summaries, and never sends anything without human approval.

Judging and demo requirements: a no-login demo path with one pre-seeded meeting (an open enrollment kickoff with at least one sensitive item), a working live link, graceful errors when the AI call fails.

Decide with me before writing code: (1) stack, defaulting to Next.js on Vercel plus Supabase with row-level security and the Anthropic API; (2) how the sealed lane is enforced at the database level, not just hidden in the UI; (3) the extraction output schema. Then produce the build plan, a turn cap, and a build log file. Use Sonnet for mechanical steps.

# Changelog
| Version | Date | Change |
|---|---|---|
| product-v1 | 2026-12-04 | Original kickoff prompt (Part 2) |
| product-v2 | 2026-12-05 | Added Part 1, the current brief: Convex, Clerk and LiveKit stack, what is built, magic link still open |
| product-v2.1 | 2026-12-05 | Part 2 trimmed to the product ask: removed the personal framing from the end of the kickoff prompt |
| product-v2.2 | 2026-12-05 | Planned: success metrics and admin insights panel (PRD section 13.1) |
| product-v2.7 | 2026-12-06 | Monday brief to Slack: owner connects one channel by incoming webhook, same schedule and rules as the email |
| product-v2.6 | 2026-12-05 | Monday brief email: owner turns on a weekly email in Settings (Resend, Convex cron, dry run without a key) |
| product-v2.8 | 2026-12-06 | Tour presented by Sprig, ending on Sprig daily (Guide mode renamed): today's list for the signed-in person |
| product-v2.11 | 2026-12-06 | Approval wording follows the heat map (D-006): the AI help level decides what lands by itself |
| product-v2.10 | 2026-12-06 | Settings in sections; Usage and cost (tokenomics) from metered AI routes; read-only Settings preview for guests |
| product-v2.12 | 2026-12-06 | Sprig on the desktop: installable /sprig app, compact float on top, and a Sprig desktop app (Tauri, unsigned) |
| product-v2.13 | 2026-12-06 | Sprig daily is agentic: on every page while on, reads the page on a click, steps in by itself on triggers, autonomy follows the AI help level; the Tour comes quick (5 stops) or full (8) |
| product-v2.14 | 2026-12-06 | Line up is called Auto everywhere (stored value unchanged); the Sprig walk, Tour, desk agent and hand-off say what the current AI help level does |
| product-v2.15 | 2026-12-06 | Today's top-card stops do the work by AI help level (Auto does it, Fill in asks one confirm, Suggest walks); Tour asks quick (8) or full (15); Sprig daily rotates her lines and finishes talking before an Auto press |
| product-v2.16 | 2026-12-06 | Landing page at `/welcome` rebuilt with motion: a hero card to approve, a looping line (one meeting moving through the desk, sealed lane still), a playable desk that shows what each AI help level does, and a colleague view that counts zero sealed rows. Made up data only; it reads nothing from the desk |
| product-v2.17 | 2026-12-06 | Documents: only real documents per card, full 1 to 9 page templates with topic packs |
| product-v2.18 | 2026-12-06 | Documents card list shows only cards whose work is a document, grouped by type, no fallback; demo rewritten as document work with 8 more topic packs |
| product-v2.19 | 2026-12-06 | Features page at `/features`: every feature plays as a card with a demo link, MCP tools and prompts to copy; `/welcome` adds the Monday brief in Slack and email, MCP, live room, cost and time saved |
