// A move slides the card away, so the second click of a double click lands on the next card's arrow and moves it too.
// One guard shared by every card drops any move that comes within a short window of the last one.
export const MOVE_WINDOW_MS = 600;

export function createMoveGuard(windowMs: number = MOVE_WINDOW_MS) {
  let last = -Infinity;
  return {
    /** True when this move may go ahead; it then starts a new window. */
    allow(now: number): boolean {
      if (now - last < windowMs) return false;
      last = now;
      return true;
    },
  };
}
