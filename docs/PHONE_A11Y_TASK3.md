# Phone and accessibility check (task 3, item 15)

Checked by Ricky Garrard on Sat Dec 5, 2026, around 6:30 PM ET, against the live guest demo (https://hr-initiative-mvp.vercel.app/?demo=1, `main` at c9d568f).

## How it was checked

- **Phone:** Playwright driving Microsoft Edge with the iPhone 13 profile (390 x 844, touch, mobile user agent, 3x pixels). Every page in light and dark: Today, a project page, Intake, Work, People, Live room, Settings, Welcome. That is 16 views.
- **On each view:** an axe-core scan, sideways scroll, tap targets under 44 x 44 px (the team's own target from PR 138), text under 12 px, page errors, and the viewport tag.
- **Keyboard:** the first 8 Tab stops on Today, with the focus ring style.
- **Bigger text:** the app's own text size control at 150% (its largest), and the browser's text at 200% (WCAG 1.4.4).
- **Team sweep:** `npm run a11y:live` (every page and state, light and dark, at 1280 and 390 px). Result: 108 scans, 0 violations, run in Edge against the live app.
- NOT RUN: a real phone in the hand, VoiceOver or TalkBack by ear, landscape.

## What passed

- **0 axe violations** on all 16 phone views.
- **No sideways scroll** on any page at 390 px, at 100% and at the app's 150% text.
- **Zoom is allowed.** The viewport tag is `width=device-width, initial-scale=1`, with no zoom lock.
- **Keyboard:** Skip to content is the first Tab stop. Every stop shows a 2 px solid focus ring. Order follows the screen: Skip, Accessibility, Search, Show every panel, Tour, Settings, Sign in, Today.
- **Every page has its own tab title** (for example "Intake · HR Initiative Desk").
- **No page errors** in the console on any view.
- Nearly every control is at least 44 x 44 px. The two misses are below.

## What needs fixing, most important first

| # | Where | What happens | Why it matters | Suggested fix |
|---|---|---|---|---|
| 1 | Every page, phone | The top menu (logo, 6 icon buttons, 5 tabs, AI help, Guide, Viewing as, Reset demo) takes the first 345 px of a 664 px visible screen. The page itself starts below the fold. | A judge on a phone sees only menu on every page until they scroll. See `docs/phone-check/phone-100pct-intake.png`. | At phone width, keep the logo and the 5 tabs; move AI help, Guide, Viewing as and Reset demo into the Settings or Accessibility sheet, or collapse them behind one "More" button. |
| 2 | Every page, app text at 150% | The menu then fills 571 of 664 px, so no page content is visible at all. "A colleague" overlaps the sparkle button beside it, and the Guide switch knob sits below its track. | People who need big text get the worst first screen. See `docs/phone-check/phone-150pct-today.png`. | Same as 1. Let the Viewing as row wrap, and center the switch knob with flex instead of a fixed offset. |
| 3 | Every page, browser text at 200% | The page scrolls sideways by 120 px. "AI help" is cut off at the left edge ("elp"), and "Today" spills out of its pill. | WCAG 1.4.4 and 1.4.10. Fewer people hit this than 1 and 2, because the app's own control tops out at 150%. See `docs/phone-check/phone-browser-200pct-today.png`. | Let the AI help row wrap (`flex-wrap`) and drop fixed widths on the tab pills. |
| 4 | Intake, Meeting sources header | The "Manage sources" link is 94 x 20 px. | Below the team's 44 px target and the WCAG 2.5.8 minimum of 24 px. | `src/components/desk/MeetingSources.tsx` line 246: add `inline-flex min-h-11 items-center` to the link. |
| 5 | Intake, "Simulate AI outage" | The checkbox is 16 px and its label is about 20 px tall. | Hard to tap; easy to hit the wrong thing. | Give the label `min-h-11` and a larger checkbox (`size-5`). |
| 6 | Menu, Intake tab | At 150% text the count badge ("6") covers most of the tray icon at 150% text. | Cosmetic. | Pin the badge to the icon's corner instead of the text. |
| 7 | Today and Settings, chart labels | Percent labels on Today and the date axis on Settings are 11 px. | Readable, but small on a phone. Not a WCAG fail. | Raise chart label text to 12 px. |

## Not problems

- Skip to content measures 1 x 1 px until it gets focus. That is how a skip link should work.
