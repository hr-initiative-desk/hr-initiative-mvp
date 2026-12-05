# Decisions

Append-only. Ids D-001 onward belong to this repo.

| Id | Date | Decision | State | Reversal |
|---|---|---|---|---|
| D-001 | 2026-12-04 | Stack: Next.js (App Router, TypeScript) on Vercel, Supabase (Postgres, RLS, anonymous auth), Anthropic API with `claude-opus-5-5` behind a provider adapter | Approved by Mo 2026-12-04 | Swap the adapter to OpenAI; Bolt can open the repo |
| D-002 | 2026-12-04 | Sealed lane: RLS with `can_read_item`, creator-only source notes, fail-closed keyword net, `board_shareable` view for AI summaries, live "View as colleague" proof | Approved by Mo 2026-12-04 | Relax to UI-only (not recommended) or tighten to a separate sealed table |
| D-003 | 2026-12-04 | Extraction: one structured-output call with `source_quote` and status fields, then a code grounding pass that blanks unsupported owners and dates | Approved by Mo 2026-12-04 | Split into three calls if quality needs it |
| (id pending) | 2026-12-04 | Backend: Convex replaces Supabase for D-001; Clerk for sign-in; LiveKit (free Build plan) for the live room. Convex has no RLS, so the D-002 sealed lane is enforced in every Convex function from the Clerk identity (`convex/lib/access.ts`), proven by the shared repo contract and rules C1 to C7 | Decided by Mo 2026-12-04; id to be assigned by the main thread | Supabase adapter against the same Repo contract |
| D-004 | 2026-12-05 | Guests get the default paid reader: Claude when its key is set, otherwise OpenAI (same guest limits). Lets the demo run on OpenAI alone. | Mo chose OpenAI as the live reader 2026-12-05 | Set `AI_PROVIDER=local` to force the free reader |
| D-005 | 2026-12-05 | Room "Tidy with AI": the model may change only punctuation, capitals and apostrophes of the caller's own dictated lines; every line is checked word for word in order and a person chooses Use or Keep. Raw words are kept and restorable. | Mo asked for polish on send 2026-12-05 | Remove the Tidy button; /api/polish is self-contained |
