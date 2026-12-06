import { describe, expect, it } from "vitest";
import { docOf, routeOf } from "./route";
import { intentOf } from "@/lib/ask/answer";

const r = (q: string, hits = 1) => routeOf(q, { intent: intentOf(q), hits });

describe("one Desk box: quick questions answer instantly, jobs go to the agent", () => {
  it("answers plain questions from the board right away", () => {
    for (const q of ["What's waiting for me?", "Where are the bottlenecks?", "What's stuck?", "Summarize my projects", "What's due this week?", "who needs the most help", "benefits", "who owns what"]) {
      expect(r(q)).toBe("answer");
    }
  });
  it("keeps polite and plain questions instant, even when they say plan or track", () => {
    for (const q of ["Can you show me what's due this week?", "Get me what's stuck", "What's the status of the onboarding plan?", "who is on track", "could you summarize my projects"]) {
      expect(r(q, 0)).toBe("answer");
    }
  });
  it("sends jobs and planning asks to the agent", () => {
    for (const q of ["Clear the bottlenecks", "Prep my Monday", "Chase what's overdue", "What should I do first?", "draft check-ins for late work", "help me plan next week", "Plan the benefits launch", "nudge Dana about the FAQ", "can you clear the bottlenecks", "please draft check-ins"]) {
      expect(r(q, 0)).toBe("agent");
    }
  });
  it("hands a longer question the board cannot answer to the agent, but keeps a short miss instant", () => {
    expect(r("how do we get onboarding back on track", 0)).toBe("agent");
    expect(r("zebra", 0)).toBe("answer");
  });
});

describe("documents from the Desk box", () => {
  it("spots the three document types and keeps the words that name the card", () => {
    expect(docOf("Draft an offer letter for the senior recruiter")).toEqual({ type: "offer_letter", rest: "senior recruiter" });
    expect(docOf("write a policy acknowledgment for the remote work policy")).toEqual({ type: "policy_ack", rest: "remote work" });
    expect(docOf("make the weekly status report")?.type).toBe("status_report");
  });
  it("leaves questions alone", () => {
    expect(docOf("is the offer letter done?")).toBeNull();
    expect(docOf("what's stuck")).toBeNull();
  });
});
