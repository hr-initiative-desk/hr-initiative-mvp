import { describe, it, expect } from "vitest";
import { topicOnly } from "@/components/desk/ProposalCard";
import { proposal } from "@/lib/data/contract";

describe("topic-only seals", () => {
  const sealed = (over: Parameters<typeof proposal>[0]) => proposal({ sensitivity: { level: "sealed", categories: ["medical"], reason: "x" }, flags: ["sealed_by_net"], ...over });
  it("offers approve as shared only when the net sealed a general topic", () => {
    expect(topicOnly(sealed({}))).toBe(true);
    expect(topicOnly(sealed({ sensitivity: { level: "sealed", categories: ["individual_employee", "medical"], reason: "x" } }))).toBe(false);
    expect(topicOnly(sealed({ flags: [] }))).toBe(false);
    expect(topicOnly(sealed({ flags: ["sealed_by_net", "review_meeting"] }))).toBe(false);
    expect(topicOnly(sealed({ flags: ["sealed_by_net", "quote_not_found"] }))).toBe(false);
    expect(topicOnly(proposal())).toBe(false);
  });
});
