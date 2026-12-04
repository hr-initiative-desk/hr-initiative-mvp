# Design: HR Initiative Desk

Tags: project: hrid · build_type: micro
Source: Deus Labs design system, applied to this product. Tokens live in `src/app/globals.css`; copy lives in `src/ui/copy.ts`.

## Principles (from docs/PLAN.md)
1. **Easy.** One screen, three steps: paste notes, review proposals, see the board. No setup, no sign-in for the demo.
2. **Confidential by default.** Sensitive items go to a sealed lane the database enforces. The sealed lane is visibly different (porphyry) so nobody mistakes it for the open board.
3. **AI drafts, humans decide.** Nothing reaches the board without a person's approval. Blanks stay blank and are flagged; the interface never fills an owner or a date the notes did not state.
4. **Tone-aware.** HR notes carry people's names, leave and pay. Copy is calm, plain and respectful. No scoring, no judgment of a person, no alarm colors for people.

## Tokens
Every color is a CSS variable, mapped into the Tailwind theme (`bg-surface`, `text-ink`, `border-line`, and so on). Dark applies with `data-mode="dark"` on `<html>`, or by `prefers-color-scheme` when no explicit choice was made. An explicit `data-mode="light"` wins over the system setting.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--surface` | #F7F4EE | #14161A | Page background |
| `--raised` | #FFFFFF | #1C1F24 | Cards, header |
| `--line` | #E2DCD0 | #2E3239 | Borders |
| `--ink` | #16181C | #F2EEE6 | Body text |
| `--muted` | #5A5D64 | #A7A9AE | Secondary text |
| `--laurel` | #85620F | #D9B45E | Focus rings, accent |
| `--laurel-soft` | #F1E6CC | #2E2614 | Accent fills |
| `--porphyry` | #5B2333 | #D697A8 | Sealed lane |
| `--porphyry-soft` | #F3E8EA | #2A1C21 | Sealed lane fill |
| `--stone` | #EFEBE3 | #191B20 | Inset and empty areas |

## Fonts
- Display headings: Cinzel 500 and 600 (`font-display`), via `next/font/google`.
- Body: Source Sans 3 400 and 600 (`font-sans`), via `next/font/google`.

## Layout rules
- Works at 390 px and 1280 px with no horizontal scroll. Regions stack on narrow screens and sit in three columns from the `lg` breakpoint.
- Touch targets are at least 44 px.
- The sealed lane is styled with `porphyry-soft` and a porphyry border.

## Open items
- Contrast of `--laurel` and `--porphyry` text on their soft fills has not been measured yet. Check in G1 with the design critique.
- The DEUS LABS wordmark is not used here until Mo confirms attribution (PLAN section 8).
