// Which documents a card is offered. Only real documents (things people read, follow or sign), and none at all for work that is a
// message (Mo, Dec 6: irrelevant options in the dropdown confuse the app). Earlier bug: "Update the travel and expense section"
// was offered only an offer letter and a policy acknowledgment.
import { describe, expect, it } from "vitest";
import { suggestDocs } from "./suggest";
import { DEMO_MEETINGS } from "@/lib/demo/script";
import { OFFERED } from "./templates";

const card = (title: string, more: { detail?: string; quote?: string; project?: string } = {}) =>
  ({ title, detail: more.detail ?? null, sourceQuote: more.quote ?? "", project: more.project ?? null });

describe("suggestDocs", () => {
  it("offers a policy, not an offer letter, for a policy section card", () => {
    const fit = suggestDocs(card("Update the travel and expense section"));
    expect(fit[0]).toBe("policy");
    expect(fit).not.toContain("offer_letter");
  });
  it("offers an offer letter first for a hiring offer card, even though the title is a message", () => {
    expect(suggestDocs(card("Send the offer to Nina Alvarez"))).toEqual(["offer_letter"]);
  });
  it("offers nothing for work that is a message, a booking or a call", () => {
    for (const t of ["Send the enrollment reminder to all managers", "Send the payroll deduction table", "Book interviewer training on a fair candidate experience",
      "Pick a new onboarding buddy for Marcus's team", "Set up accounts for the January starts", "Post the three Q1 support roles", "Announce the new parking rules",
      "Make sure new candidates are coming in", "Order laptops for the four January starts", "Build the side by side cost comparison"]) {
      expect(suggestDocs(card(t)), t).toEqual([]);
    }
  });
  it("still offers a document when a message title names one outright", () => {
    expect(suggestDocs(card("Send the onboarding checklist to Jordan"))).toEqual(["checklist"]);
    expect(suggestDocs(card("Email the NDA to the agency"))).toEqual(["agreement"]);
  });
  it("fits the demo cards that need a real document", () => {
    expect(suggestDocs(card("Finish the benefits FAQ"))[0]).toBe("faq");
    expect(suggestDocs(card("Write the new hire onboarding SOP"))[0]).toBe("sop");
    expect(suggestDocs(card("Write the new hire onboarding SOP"))).toContain("checklist");
    expect(suggestDocs(card("Draft the confidentiality agreement for the contract recruiters"))[0]).toBe("agreement");
    expect(suggestDocs(card("Collect signed acknowledgments of the new handbook"))[0]).toBe("policy_ack");
    expect(suggestDocs(card("Refresh the first week schedule for new starts"))[0]).toBe("checklist");
  });
  it("puts the named document first: an acknowledgment asked for leads the policy", () => {
    expect(suggestDocs(card("Refresh the remote work policy"))).toEqual(["policy"]);
    expect(suggestDocs(card("Collect policy acknowledgments for the handbook"))[0]).toBe("policy_ack");
  });
  it("lets notes add a document only when they name one", () => {
    expect(suggestDocs(card("Tidy up the hiring plan", { quote: "This needs a written SOP so recruiters stop improvising." }))).toEqual(["sop"]);
    expect(suggestDocs(card("Tidy up the hiring plan", { quote: "We talked about the process a lot." }))).toEqual([]);
  });
  it("never offers a memo, an announcement or a brief, and at most three", () => {
    for (const t of ["Update the travel and expense section", "Write the onboarding SOP and checklist and FAQ and agreement"]) {
      const fit = suggestDocs(card(t));
      expect(fit.length).toBeLessThanOrEqual(3);
      for (const x of fit) expect(OFFERED).toContain(x);
    }
  });
  it("does not fire on a bare word outside document work, or on a document that is only the topic of a message", () => {
    for (const t of ["Process the January payroll", "Post the job ad for new hires", "Review vendor offers", "Onboarding call with Priya",
      "Email managers about the policy change", "Send the reminder to acknowledge the policy", "Review the vendor contracts"]) {
      expect(suggestDocs(card(t)), t).toEqual([]);
    }
    expect(suggestDocs(card("Update the handbook"))).toEqual(["policy"]);
  });
  it("fits every retitled demo card (Mo, Dec 6: the demo is document work)", () => {
    const want: [string, string][] = [
      ["Update the payroll deduction procedure", "sop"],
      ["Write the equipment checklist for the four January starts", "checklist"],
      ["Write the dependent eligibility policy", "policy"],
      ["Write the payroll cutover test checklist", "checklist"],
      ["Write the handbook FAQ for employees", "faq"],
      ["Write the interview process SOP for the Q1 support roles", "sop"],
      ["Write the IT access request SOP", "sop"],
      ["Write the candidate data retention policy", "policy"],
      ["Write the candidate experience FAQ", "faq"],
      ["Write the fair interviewing checklist for interviewers", "checklist"],
    ];
    for (const [t, d] of want) expect(suggestDocs(card(t))[0], t).toBe(d);
  });
  it("every open, shareable demo card is document work, so none is left out of the list", () => {
    let n = 0;
    for (const m of DEMO_MEETINGS) for (const i of m.extraction.items) {
      if (i.sensitivity.level === "sealed") continue;
      n++;
      expect(suggestDocs(card(i.title, { detail: i.detail ?? undefined, quote: i.source_quote })).length, i.title).toBeGreaterThan(0);
    }
    expect(n).toBe(18);
  });
});
