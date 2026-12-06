# Prompts

Every prompt the project depends on lives here as a file whose first line is `version: <name>-v<n> (<date>)`. Change a prompt in a pull request like code, bump its version, and add a changelog line where the file has one.

| File | Kind | Who reads it | What it does |
|---|---|---|---|
| `product.md` | Build brief | Claude Code and teammates | The product brief: current scope, red lines, what is built and not, and the original kickoff prompt (trimmed to the product ask) |
| `extract.md` | Runtime | `src/app/api/extract/route.ts`, and `src/app/api/mcp/route.ts` for propose_items | Tells the AI how to turn meeting notes into proposed action items |
| `followups.md` | Runtime | `src/lib/followups/ai.ts` (`/api/followups`) | Tells the AI how to word follow-up drafts: about the work, quote the notes, owner only, no judging |
| `documents.md` | Runtime | `src/lib/documents/ai.ts` (`/api/documents`) | Tells the AI how to fill a document's blanks from one card: copy word for word, cite the field, leave unknowns blank |
| `mcp-workflows.md` | Runtime | `src/lib/mcp/workflows.ts` (served by `/api/mcp` as MCP prompts) | Slash-command workflows for connected AI apps: which desk tools to call and how to draft the Monday email, project status, handoff pack, meeting prep and a fictional HR rehearsal, with shared rules (shared cards only, never rate people, draft only) |
| `polish.md` | Runtime | `src/lib/ai/polish.ts` | Tells the AI how to tidy dictated lines without changing any words |
| `video.md` | Build brief | Claude Code and teammates | How to make the next cut of the intro video |
| `future-video.md` | Build brief | Claude Code and teammates | The original request, script and settings for the 31 second future vision video, and how to make its next cut |

## Kinds
- **Runtime prompts** are loaded by the app and sent to Claude or OpenAI. A change alters what users see, so run `npm run verify` and check the behaviour on the demo desk before merging. Notes always go inside the `<source>` envelope.
- **Build briefs** are for people and for Claude Code sessions. They describe what to build and why; the app never loads them.

## Keeping them current
- When a pull request changes scope, adds or removes a feature, or changes the stack, update Part 1 of `product.md` in the same pull request and bump its version.
- When a pull request changes what the AI extracts or how it tidies text, update `extract.md` or `polish.md` and the tests that cover them.
- Part 2 of `product.md` is the record of the original ask; do not rewrite it.
- A new prompt gets a row in the table above.
