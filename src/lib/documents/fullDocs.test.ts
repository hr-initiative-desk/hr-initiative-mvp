// R-Tier 1: the full documents (Dec 6). They run one to nine pages, the template text is fixed, and the no-invention rule still
// holds: every filled value is the card's own words from an allowed field, invented answers stay blank, and the AI never fills
// a person-only field (the company, the other party, the governing law, pay, the rule, the steps).
import { describe, expect, it } from "vitest";
import { acceptProposals, blanks, fieldsFor, localFill, sourcesOf, typed, type CardIn } from "./fill";
import { pageCount, render, textOf } from "./render";
import { ACK, AGREEMENT, CHECKLIST, FAQ, OFFER, POLICY_FULL, SOP } from "./full";
import { TOPICS, pickTopic } from "./topics";
import { OFFERED, TEMPLATES, aiFields, type CardDocType } from "./templates";

const card = (o: Partial<CardIn>): CardIn => ({ id: "c1", title: "", detail: null, ownerName: "Jordan Kim", dueDate: "2026-12-19", sealed: false, sourceQuote: "", project: "Q1 hiring and onboarding", status: "open", ...o });
const DEMO = {
  sop: card({ title: "Write the new hire onboarding SOP", detail: "So every January start gets the same first month.", sourceQuote: "Jordan will write the new hire onboarding SOP by Dec 19, so every January start gets the same first month." }),
  agreement: card({ title: "Draft the confidentiality agreement for the contract recruiters", ownerName: "Maya Chen", detail: "Before they see any candidate files.", sourceQuote: "Maya will draft the confidentiality agreement for the contract recruiters by Dec 16, before they see any candidate files." }),
  policy: card({ title: "Update the travel and expense section", ownerName: "Priya Shah", project: "Handbook refresh", sourceQuote: "Priya will update the travel and expense section by Dec 18." }),
  faq: card({ title: "Finish the benefits FAQ", ownerName: "Dana Reyes", project: "Open enrollment 2027", detail: "Waits on the payroll deduction procedure from Priya." }),
  checklist: card({ title: "Refresh the first week schedule for new starts", sourceQuote: "Jordan will refresh the first week schedule for new starts by Dec 17.", dueDate: "2026-12-17" }),
  offer_letter: card({ title: "Send the offer to Nina Alvarez", ownerName: "Elena Park", sourceQuote: "Elena will send the offer to Nina Alvarez for the Support Specialist role, starting January 12, reporting to Jordan Kim, by Dec 14." }),
  policy_ack: card({ title: "Collect signed acknowledgments of the new handbook", ownerName: "Sam Okafor", sourceQuote: "Sam will collect signed acknowledgments of the new handbook from all employees by Dec 23." }),
} satisfies Record<(typeof OFFERED)[number], CardIn>;

const draft = (type: CardDocType, c: CardIn) => {
  const topic = pickTopic(type, c);
  let fields = localFill(type, sourcesOf(c));
  for (const f of fieldsFor(type, topic)) if (!f.from.length && f.required) fields = typed(fields, f.key, "Typed value");
  return { type, fields, today: "2026-12-06", topic };
};

describe("full documents from the demo cards", () => {
  it("each one picks its topic pack, fills from the card, and needs only what a person types", () => {
    expect(pickTopic("sop", DEMO.sop)).toBe("onboarding");
    expect(pickTopic("checklist", DEMO.checklist)).toBe("onboarding");
    expect(pickTopic("agreement", DEMO.agreement)).toBe("recruiting");
    expect(pickTopic("policy", DEMO.policy)).toBe("travel");
    expect(pickTopic("faq", DEMO.faq)).toBe("enrollment");
    for (const t of OFFERED) {
      const d = draft(t, DEMO[t]);
      if (t !== "policy_ack") expect(blanks(t, d.fields, d.topic), t).toEqual([]);
    }
  });
  it("a passing word in the notes or the project never swaps the body", () => {
    expect(pickTopic("sop", card({ title: "Write the badge printing SOP", detail: "So new hires get a badge in their first week." }))).toBeNull();
    expect(pickTopic("agreement", card({ title: "Draft the NDA for the payroll vendor", detail: "The vendor handles sourcing too." }))).toBeNull();
    expect(pickTopic("sop", card({ title: "Write the parking pass SOP" }))).toBeNull();
    // Broad words never pull in a pack written for something narrower (review, Dec 6).
    expect(pickTopic("sop", card({ title: "Write the interview scheduling SOP", detail: "So new hires meet the panel in their first week." }))).toBeNull();
    expect(pickTopic("sop", card({ title: "Write the interview scorecard SOP" }))).toBeNull();
    expect(pickTopic("sop", card({ title: "Write the accounts payable SOP" }))).toBeNull();
    expect(pickTopic("sop", card({ title: "Write the new hire payroll setup SOP" }))).not.toBe("payroll");
    expect(pickTopic("policy", card({ title: "Write the policy on who is eligible for PTO" }))).toBeNull();
    expect(pickTopic("policy", card({ title: "Write the payroll data retention policy" }))).toBeNull();
    expect(pickTopic("faq", card({ title: "Write the FAQ for candidates about relocation" }))).toBeNull();
  });
  it("every other demo card picks a pack written for it (Mo, Dec 6: the demo is document work)", () => {
    const want: [CardDocType, string, string][] = [
      ["sop", "Update the payroll deduction procedure", "payroll"],
      ["checklist", "Write the equipment checklist for the four January starts", "onboarding"],
      ["policy", "Write the dependent eligibility policy", "eligibility"],
      ["checklist", "Write the payroll cutover test checklist", "cutover"],
      ["faq", "Write the handbook FAQ for employees", "handbook"],
      ["sop", "Write the interview process SOP for the Q1 support roles", "interviews"],
      ["sop", "Write the IT access request SOP", "access"],
      ["policy", "Write the candidate data retention policy", "candidate-data"],
      ["faq", "Write the candidate experience FAQ", "candidates"],
      ["checklist", "Write the fair interviewing checklist for interviewers", "interviews"],
    ];
    for (const [t, title, key] of want) {
      const c = card({ title });
      expect(pickTopic(t, c), title).toBe(key);
      const d = draft(t, c);
      const n = pageCount(render(d));
      expect(n, title).toBeGreaterThanOrEqual(1);
      expect(n, title).toBeLessThanOrEqual(9);
      expect(render(d).map(textOf).join("\n"), title).not.toMatch(/\{\{/);
    }
  });
  it("names come from the card's own words", () => {
    const v = (t: CardDocType) => localFill(t, sourcesOf(DEMO[t as keyof typeof DEMO]));
    expect(v("sop").process.value).toBe("new hire onboarding");
    expect(v("agreement").work.value).toBe("contract recruiters");
    expect(v("policy").policy.value).toBe("travel and expense");
    expect(v("faq").faq.value).toBe("benefits FAQ");
    expect(v("checklist").list.value).toBe("first week schedule for new starts");
    expect(v("checklist").due.value).toBe("2026-12-17");
  });
  it("run from one to nine pages, the big ones several", () => {
    const pages = Object.fromEntries(OFFERED.map((t) => [t, pageCount(render(draft(t, DEMO[t])))]));
    for (const n of Object.values(pages)) { expect(n).toBeGreaterThanOrEqual(1); expect(n).toBeLessThanOrEqual(9); }
    expect(pages.policy).toBeGreaterThanOrEqual(3);
    expect(pages.sop).toBeGreaterThanOrEqual(3);
    expect(pages.agreement).toBeGreaterThanOrEqual(3);
    expect(pages.policy_ack).toBe(1);
  });
  it("number sections and clauses in reading order", () => {
    const b = render(draft("agreement", DEMO.agreement));
    const nums = b.flatMap((x) => ("num" in x && x.num ? [x.num] : []));
    expect(nums.slice(0, 4)).toEqual(["1.", "1.1", "1.2", "2."]);
    expect(nums).toContain("10.5");
  });
  it("swap in the topic's sections, and fall back to the generic ones with the person's own rule", () => {
    const travel = render(draft("policy", DEMO.policy)).map(textOf).join("\n");
    expect(travel).toContain("Approval before travel");
    const other = card({ title: "Write the dress code policy" });
    expect(pickTopic("policy", other)).toBeNull();
    expect(blanks("policy", localFill("policy", sourcesOf(other)), null)).toContain("rule");
    const d = { type: "policy" as const, fields: typed(typed(localFill("policy", sourcesOf(other)), "rule", "Dress for the day's work."), "company", "Acme"), today: "2026-12-06", topic: null };
    expect(render(d).map(textOf).join("\n")).toContain("Dress for the day's work.");
  });
  it("prints no optional placeholder: blanks show only for required fields", () => {
    for (const t of OFFERED) {
      const d = draft(t, DEMO[t]);
      const text = render(d).map(textOf).join("\n");
      for (const f of TEMPLATES[t].fields.filter((x) => !x.required)) expect(text, `${t} ${f.key}`).not.toContain(`[${f.label}]`);
    }
  });
});

describe("no invention in the full documents", () => {
  it("an AI that answers every field with invented words fills nothing", () => {
    for (const t of OFFERED) {
      const proposed = TEMPLATES[t].fields.flatMap((f) => ["title", "detail", "quote", "owner", "due", "project"].map((source) => ({ key: f.key, value: "Completely invented value", source })));
      const { fields } = acceptProposals(t, proposed, sourcesOf(DEMO[t]));
      expect(Object.values(fields).filter((f) => f.value), t).toEqual([]);
    }
  });
  it("never lets the AI fill a person-only field, even with the card's words", () => {
    for (const t of OFFERED) {
      const only = TEMPLATES[t].fields.filter((f) => !f.from.length).map((f) => f.key);
      expect(aiFields(t).map((f) => f.key).some((k) => only.includes(k)), t).toBe(false);
      const { fields } = acceptProposals(t, only.map((key) => ({ key, value: DEMO[t].title, source: "title" })), sourcesOf(DEMO[t]));
      for (const k of only) expect(fields[k].value, `${t} ${k}`).toBe("");
    }
    expect(AGREEMENT.fields.find((f) => f.key === "law")?.from).toEqual([]);
    expect(OFFER.fields.find((f) => f.key === "pay")?.from).toEqual([]);
  });
});

describe("template text", () => {
  it("has no em or en dashes and no brand or client names", () => {
    const all = JSON.stringify([POLICY_FULL, SOP, AGREEMENT, FAQ, CHECKLIST, OFFER, ACK, TOPICS], (_k, v) => (v instanceof RegExp ? "" : v));
    expect(all).not.toMatch(new RegExp("[\\u2013\\u2014]"));
    expect(all).not.toMatch(/rivani|black lion|poprouser|black briar/i);
  });
  it("every slot names a field of its template or a topic word", () => {
    for (const t of OFFERED) {
      const tpl = TEMPLATES[t];
      const keys = new Set([...tpl.fields.map((f) => f.key), "today"]);
      const blocks = [...tpl.blocks, ...Object.values(tpl.generic ?? {}).flat(), ...TOPICS.filter((x) => x.docs.includes(t)).flatMap((x) => Object.values(x.slots).flat())];
      const slots = JSON.stringify(blocks).match(/\{\{(\w+)\}\}/g) ?? [];
      for (const s of slots) expect(keys.has(s.slice(2, -2)), `${t} ${s}`).toBe(true);
    }
  });
});
