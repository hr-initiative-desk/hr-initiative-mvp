# Sprig on the desktop: feasibility spike and build plan

Date: 2026-12-06. Owner: Mo. Spike by Opus; remaining build goes to Sonnet (see "Build plan").

## Answer in one paragraph

Yes, an installed Claude artifact can be Sprig on the desktop. The artifact runtime's `desktop` capability (runtime contract 0.2.103) gives an installed artifact its own window with frameless, always-on-top, resizable and movable options, a global shortcut, a menu bar or tray item with link items, notifications and a Dock badge. It talks to the desk through the existing **HR Initiative Desk** connector (our `/api/mcp` server) using the `mcp` capability, so sign-in, scopes and the sealed lane are the ones we already ship. A working prototype is published (private) and its source is in `desktop/sprig/index.html`. The one real gap: speech-to-text. The artifact `dictation` capability is offered only in the Claude desktop app's main window, so inside the installed Sprig window talking probably falls back to typing until we add a server transcription route.

## Evidence (what was checked, not assumed)

| Question | Finding | Source |
|---|---|---|
| Float over other windows | `window.setOptions({frame:false, alwaysOnTop:true})`, needs the `overlay` permission; only in the installed app | `describe_capabilities("desktop")` types |
| Resize | `resizable`, `minWidth`/`minHeight`, plus `window.place({pin, width, height})` without reload | same |
| Global hotkey | `globalShortcut.register("Alt+Shift+S", cb)`, needs `shortcuts`. Key down only, no key up: push-to-talk is press to start, press to stop | same |
| Tray / menu bar | `tray.set({menu:[{label, href}]})`: a menu item can open the Live Room in one pick, window hidden or not | same |
| Notifications, badge | `notification.show({body})` (300 chars), `app.dock.setBadge` | same |
| Microphone | `getUserMedia` works in the app window, **not in a transparent window**, so Sprig is a small opaque frameless window | same |
| Dictation (speech to text) | `dictation` capability only in the desktop app's main window and Chromium tabs | `describe_capabilities("dictation")` |
| Talk to the desk | `mcp` capability calls the viewer's connector with their own credentials; `watchTool` for counts, `callTool` for actions; first call asks consent | `describe_capabilities("mcp")` |
| Network | Artifacts cannot `fetch` our API directly (CSP), so the connector is the only data path | `guide("pages")` |
| Room code | Not needed: `desk:roomAccess` already puts every member of a desk in the same room (`ws-<id>`). A link to `/room` is enough | `convex/desk.ts` |
| Nudge data | `whats_waiting_on_me` returns `needs_your_yes` as an array of shared proposals only; sealed proposals never appear | live call, Dec 6 |

NOT RUN: the installed window itself (float, hotkey, tray, badge, consent dialogs). That needs Mo's Claude desktop app; steps below.

## Prototype (published, private)

https://claude.ai/artifact/3caySRZM36FEedi9bfBu1V (source `desktop/sprig/index.html`)

- Folder-buddy Sprig is the drag handle. Sizes Tiny (just Sprig), Small, Large; the window is also edge-resizable.
- Join the Live Room: plain link to `/room` (and in the tray menu). Opens the browser, where the person's Clerk session already is.
- Note to the desk: type (or talk where dictation exists), then **Send as a proposal** calls `propose_items`. Nothing reaches the board: it waits in Needs your yes.
- Status chip with text plus colour: All clear, N things need you, Desk not connected, Quiet mode. Counts only, never a title; notifications say only "Something in the desk needs your yes."
- Quiet mode toggle mutes chip, badge and notifications. Screen share cannot be detected from the artifact API, so quiet mode is manual.
- Alt+Shift+S brings Sprig up and starts or stops talking. Listening shows a banner and auto-stops at 60 s.
- Outside the installed app it shows an "Install Sprig on your desktop" button.

Capabilities declared: `desktop`, `dictation`, `mcp` (HR Initiative Desk: `whats_waiting_on_me`, `propose_items`). Manifest permissions: `overlay`, `shortcuts`, `notifications`, `menu-bar`. No `full-access` (no files, no commands).

## Guardrails, and how each holds

- Push-to-talk only: listening starts on a press, ends on a press or after 60 s; no background listening code path.
- Consent: the room's consent banner applies once the person joins `/room`; Sprig's own banner shows whenever it listens.
- Sealed content: the connector never returns sealed cards; Sprig renders counts only, so even shared titles never show on a shared screen.
- Nothing sends without approval: Send is an explicit press, and the result is a proposal a person approves in the desk.

## Routes compared

| Route | What Mo installs or signs | Floats on top | Mic / talk | Effort (agent time) | Verdict |
|---|---|---|---|---|---|
| A. Installed Claude artifact (prototype) | Nothing new: Claude desktop app, "Install as app", allow four permissions | Yes | Mic yes; dictation likely no in its window | Done as prototype; 1 to 2 h Sonnet polish | **Recommended now, for Mo** |
| B. Document Picture-in-Picture window from the desk ("Pop out Sprig") | Nothing; Chrome or Edge 116+ | Yes, while the desk tab is open | Yes, browser speech already used by the desk | 2 to 3 h Sonnet | **Recommended next, for teammates and judges** (no Claude app needed) |
| C. Tauri or Electron overlay | Rust or Node toolchain; code signing: Apple Developer ($99/yr) and a Windows cert to avoid warnings | Yes | Yes | 1 to 2 days plus signing | Post-hackathon only; spends money, needs Mo's OK |
| D. Installable PWA | Nothing | No (no always-on-top) | Yes | n/a | Rejected |

## Build plan (Sonnet)

1. Route A polish (artifact): move the tray icon to a drawn 18 pt template PNG; remember window position; handle `approval_required` on `propose_items` with a retry button; Tiny size shows the count as a 2 px chip on Sprig.
2. Talking inside the installed window: the artifact cannot call our API directly (CSP), so add an MCP tool `transcribe_note` (audio base64 via `FileArgument`, OpenAI transcription with the existing key, returns text only, never stores audio) and record with `MediaRecorder` in Sprig. Needs Mo's OK because it spends on the OpenAI key.
3. Sealed-aware nudge: add `sealed_waiting: number` (count only) to `whats_waiting_on_me` so Sprig can say a generic "Something needs you" when only sealed items wait. R-Tier 1 (sealed lane): tests first, fresh-context review.
4. **Done (2026-12-06, `claude/project-thread-mpot9a`):** Route B: "Pop out Sprig" button in the desk header using `documentPictureInPicture.requestWindow`, reusing the Sprig component, room link, Intake dictation and the Convex counts already in DeskProvider. Hidden where the API is missing. Built in `src/components/desk/SprigPop.tsx`; `npm run e2e:sprig-pop` checks it (38 checks); talking inside the window and the real Chrome pop-out are still for Mo's own browser.
5. Checks: e2e for the pop-out button and counts-only copy; a11y:live; screenshots at 390, 1280, 27 in.

## What Mo needs to do (one step at a time)

1. Open the prototype link above in the Claude desktop app (not the browser).
2. Choose **Install as app** from the artifact's menu, or press the page's Install button.
3. Open Sprig from your apps. Allow the four prompts (floating window, shortcut, notifications, menu bar) when they appear.
4. Press **Let Sprig read desk counts** once if it shows, and allow the HR Initiative Desk connector.
5. Tell the thread what worked: floating, resize, Alt+Shift+S, tray, Join the Live Room, Send as a proposal.
