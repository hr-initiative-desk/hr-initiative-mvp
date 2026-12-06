// Sprig as her own app: where she is running and how her window grows. Pure, so the rules are tested without a browser.
//   app      /sprig in a browser tab or installed as an app (Chrome or Edge "Install Sprig"): paper background, a small toolbar.
//   desktop  /sprig/desktop inside the Sprig desktop app (desktop/sprig-app, Tauri): no window, no background, just Sprig.
//   pip      the always-on-top Document Picture-in-Picture window that "Pop out Sprig" and "Float on top" open.
export type SprigHost = "app" | "desktop" | "pip";

export type Size = { width: number; height: number };
export type Point = { x: number; y: number };

/** Sprig with only her speech line: the window is just big enough to hold her and the bubble. */
export const COMPACT: Size = { width: 300, height: 270 };
/** With the menu open (the same as the original pop-out size). */
export const MENU: Size = { width: 340, height: 600 };
/** Room for the sign-in card (Clerk's modal) in the desktop app. */
export const SIGN_IN: Size = { width: 440, height: 720 };
/** The installed app's own window, on launch: Sprig, the bubble and the toolbar. */
export const APP_WINDOW: Size = { width: 380, height: 440 };

/** The window size for a menu state. */
export const sizeFor = (menuOpen: boolean): Size => (menuOpen ? MENU : COMPACT);

/** Where the window's top left goes so its bottom right corner (where Sprig stands) stays put when it changes size. */
export function anchorBottomRight(pos: Point, from: Size, to: Size): Point {
  return { x: Math.round(pos.x + from.width - to.width), y: Math.round(pos.y + from.height - to.height) };
}

/** Keeps a window of `size` at `pos` inside a screen area (the monitor), so a grown window never opens off screen. */
export function keepOnScreen(pos: Point, size: Size, area: Point & Size): Point {
  const x = Math.min(Math.max(pos.x, area.x), area.x + area.width - size.width);
  const y = Math.min(Math.max(pos.y, area.y), area.y + area.height - size.height);
  return { x: Math.round(Math.max(x, area.x)), y: Math.round(Math.max(y, area.y)) };
}

/** Download page for the desktop app, built by .github/workflows/sprig-desktop.yml. */
export const DESKTOP_RELEASE = "https://github.com/hr-initiative-desk/hr-initiative-mvp/releases/latest";
