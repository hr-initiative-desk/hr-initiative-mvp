// The Tour: Sprig presents how the app works, once, the first time someone walks in. It is not Sprig daily (the helper
// that clicks through today's work, src/lib/guide/day.ts): the Tour only points and explains, and it ends by showing
// where Sprig daily lives and how the AI help dial turns the automation down to manual.
// Panels are found by their heading id (Panel id="x" labels its section with "x-title"); other stops use a data-tour or
// data-guide mark. A stop with no target (the hello) or a missing one (an empty desk) still shows its card.
export type TourStep = { key: string; path: "/" | "/intake" | "/work" | "/people"; target: string | null };

const panel = (id: string) => `[aria-labelledby="${id}-title"]`;
const mark = (id: string) => `[data-tour="${id}"]`;

export const TOUR_STEPS: TourStep[] = [
  { key: "hello", path: "/", target: null },
  { key: "flow", path: "/", target: mark("nav") },
  { key: "popout", path: "/", target: mark("sprig-pop") },
  { key: "ask", path: "/", target: panel("ask") },
  { key: "yours", path: "/", target: panel("yours") },
  { key: "sources", path: "/intake", target: panel("sources") },
  { key: "yes", path: "/intake", target: panel("needs-yes") },
  { key: "radar", path: "/intake", target: panel("radar") },
  { key: "views", path: "/work", target: mark("views") },
  { key: "history", path: "/work", target: panel("history") },
  { key: "web", path: "/people", target: panel("web") },
  { key: "sealed", path: "/people", target: panel("sealed") },
  { key: "try", path: "/people", target: mark("viewer") },
  { key: "dial", path: "/", target: '[data-guide="agentic"]' },
  { key: "daily", path: "/", target: "[data-guide-switch]" },
];

export const TOUR_SEEN_KEY = "hrid-tour-seen";
