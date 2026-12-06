// The Tour: Sprig presents how the app works, once, the first time someone walks in. It is not Sprig daily (the helper
// that clicks through today's work, src/lib/guide/day.ts): the Tour only points and explains, and it ends by showing
// where Sprig daily lives and how the AI help dial turns the automation down to manual.
// Panels are found by their heading id (Panel id="x" labels its section with "x-title"); other stops use a data-tour or
// data-guide mark. A stop with no target (the hello) or a missing one (an empty desk) still shows its card.
// Two lengths (Mo, Dec 6; the RIVANI Welcome pattern): a quick tour of five stops that hits the biggest ideas, and a
// full walkthrough of eight. A stop with path null stays on whatever page the tour is on (the dial and the switch sit in
// the top bar of every page), so the tour never hops back just to point at the header.
export type TourKind = "quick" | "full";
export type TourStep = { key: string; path: "/" | "/intake" | "/work" | "/people" | null; target: string | null };

const panel = (id: string) => `[aria-labelledby="${id}-title"]`;
const mark = (id: string) => `[data-tour="${id}"]`;

const STOP: Record<string, TourStep> = {
  hi: { key: "hi", path: "/", target: null },
  hello: { key: "hello", path: "/", target: null },
  flow: { key: "flow", path: "/", target: mark("nav") },
  popout: { key: "popout", path: "/", target: mark("sprig-pop") },
  sources: { key: "sources", path: "/intake", target: panel("sources") },
  yes: { key: "yes", path: "/intake", target: panel("needs-yes") },
  sealed: { key: "sealed", path: "/people", target: panel("sealed") },
  dial: { key: "dial", path: null, target: '[data-guide="agentic"]' },
  daily: { key: "daily", path: null, target: "[data-guide-switch]" },
};

export const TOUR_STEPS: Record<TourKind, TourStep[]> = {
  quick: ["hi", "yes", "sealed", "dial", "daily"].map((k) => STOP[k]),
  full: ["hello", "flow", "popout", "sources", "yes", "sealed", "dial", "daily"].map((k) => STOP[k]),
};

export const TOUR_SEEN_KEY = "hrid-tour-seen";
