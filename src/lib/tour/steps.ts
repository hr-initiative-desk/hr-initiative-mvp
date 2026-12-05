// The guided tour (Version 3 mockup): twelve stops across the four pages. Each stop names its page and the thing it
// points at. Panels are found by their heading id (Panel id="x" labels its section with "x-title"); other stops use a
// data-tour mark. A stop whose target is missing (an empty desk, a signed-in desk with no viewer switch) still shows its card.
export type TourStep = { key: string; path: "/" | "/intake" | "/work" | "/people"; target: string };

const panel = (id: string) => `[aria-labelledby="${id}-title"]`;
const mark = (id: string) => `[data-tour="${id}"]`;

export const TOUR_STEPS: TourStep[] = [
  { key: "flow", path: "/", target: mark("nav") },
  { key: "ask", path: "/", target: panel("ask") },
  { key: "waiting", path: "/", target: panel("waiting") },
  { key: "stuck", path: "/", target: panel("needs-person") },
  { key: "sources", path: "/intake", target: panel("sources") },
  { key: "yes", path: "/intake", target: panel("needs-yes") },
  { key: "radar", path: "/intake", target: panel("radar") },
  { key: "views", path: "/work", target: mark("views") },
  { key: "history", path: "/work", target: panel("history") },
  { key: "web", path: "/people", target: panel("web") },
  { key: "sealed", path: "/people", target: panel("sealed") },
  { key: "try", path: "/", target: mark("viewer") },
];

export const TOUR_SEEN_KEY = "hrid-tour-seen";
