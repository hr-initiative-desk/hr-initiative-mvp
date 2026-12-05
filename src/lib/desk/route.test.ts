import { describe, expect, it } from "vitest";
import { routeOf } from "./route";

describe("one Desk box: quick questions answer instantly, jobs go to the agent", () => {
  it("answers plain questions from the board right away", () => {
    for (const q of ["What's waiting for me?", "Where are the bottlenecks?", "Summarize my projects", "What's due this week?", "who needs the most help", "benefits", "who owns what"]) {
      expect(routeOf(q, { hits: 1 })).toBe("answer");
    }
  });
  it("sends jobs and planning asks to the agent", () => {
    for (const q of ["Clear the bottlenecks", "Prep my Monday", "Chase what's overdue", "What should I do first?", "draft check-ins for late work", "help me plan next week", "Plan the benefits launch", "nudge Dana about the FAQ"]) {
      expect(routeOf(q, { hits: 0 })).toBe("agent");
    }
  });
  it("hands a longer question the board cannot answer to the agent, but keeps a short miss instant", () => {
    expect(routeOf("how do we get onboarding back on track", { hits: 0 })).toBe("agent");
    expect(routeOf("zebra", { hits: 0 })).toBe("answer");
  });
});
