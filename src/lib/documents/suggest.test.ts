// Which documents a card is offered. The bug this guards: "Update the travel and expense section" was offered only an offer letter
// and a policy acknowledgment.
import { describe, expect, it } from "vitest";
import { otherDocs, suggestDocs } from "./suggest";
import { CARD_TYPES } from "./templates";

const card = (title: string, more: { detail?: string; quote?: string; project?: string } = {}) =>
  ({ title, detail: more.detail ?? null, sourceQuote: more.quote ?? "", project: more.project ?? null });

describe("suggestDocs", () => {
  it("offers a policy update memo, not an offer letter, for a policy section card", () => {
    const fit = suggestDocs(card("Update the travel and expense section"));
    expect(fit[0]).toBe("policy_update");
    expect(fit).not.toContain("offer_letter");
  });
  it("offers an offer letter first for a hiring offer card", () => {
    expect(suggestDocs(card("Send the offer to Nina Alvarez"))[0]).toBe("offer_letter");
  });
  it("offers an announcement for a reminder to everyone", () => {
    expect(suggestDocs(card("Send the enrollment reminder to all managers"))[0]).toBe("announcement");
  });
  it("puts the memo before the acknowledgment when both fit, and the acknowledgment first when it is asked for", () => {
    expect(suggestDocs(card("Refresh the remote work policy"))).toEqual(["policy_update", "policy_ack", "work_brief"]);
    expect(suggestDocs(card("Collect acknowledgments for the handbook"))[0]).toBe("policy_ack");
  });
  it("lets the title lead over words in the notes", () => {
    expect(suggestDocs(card("Announce the new parking rules", { quote: "We should also look at the travel policy" }))[0]).toBe("announcement");
  });
  it("always offers the one page brief, and at most three", () => {
    for (const t of ["Build the side by side cost comparison", "Update the travel and expense section", "Send the offer to Nina and announce the policy"]) {
      const fit = suggestDocs(card(t));
      expect(fit).toContain("work_brief");
      expect(fit.length).toBeLessThanOrEqual(3);
    }
    expect(suggestDocs(card("Build the side by side cost comparison"))).toEqual(["work_brief"]);
  });
  it("keeps every other type one click away", () => {
    const fit = suggestDocs(card("Update the travel and expense section"));
    expect([...fit, ...otherDocs(fit)].sort()).toEqual([...CARD_TYPES].sort());
  });
});
