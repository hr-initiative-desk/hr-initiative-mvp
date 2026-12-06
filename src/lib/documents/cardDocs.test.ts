// R-Tier 1: the card documents added Dec 6 (policy update memo, team announcement, one page brief) keep the no-invention rule:
// every value is the card's own words from an allowed field, the long passages included, and blanks stay blank.
import { describe, expect, it } from "vitest";
import { acceptProposals, blanks, firstPassage, grounded, localFill, sourcesOf, type CardIn } from "./fill";
import { render, plain } from "./render";
import { aiFields } from "./templates";

const card = (o: Partial<CardIn> = {}): CardIn => ({
  id: "c9", title: "Update the travel and expense section", ownerName: "Priya Shah", dueDate: "2026-12-18", sealed: false, project: "Handbook refresh",
  detail: "Per diem rates go up for all managers who travel, and receipts are now due within 14 days. Finance signs off first.",
  sourceQuote: "Priya will update the travel and expense section so it is effective January 5.", status: "open", ...o,
});
const val = (f: ReturnType<typeof localFill>) => Object.fromEntries(Object.entries(f).filter(([, v]) => v.value).map(([k, v]) => [k, v.value]));

describe("policy update memo", () => {
  it("fills the section, the change, who it is for and the dates from the card's own words", () => {
    expect(val(localFill("policy_update", sourcesOf(card())))).toEqual({
      section: "travel and expense section",
      change: "Per diem rates go up for all managers who travel, and receipts are now due within 14 days",
      audience: "all managers",
      effective_date: "January 5",
      target: "2026-12-18",
      owner: "Priya Shah",
    });
  });
  it("leaves the company for a person and blocks approval until it is typed", () => {
    expect(blanks("policy_update", localFill("policy_update", sourcesOf(card())))).toEqual(["company"]);
    expect(aiFields("policy_update").map((f) => f.key)).not.toContain("company");
  });
  it("drops a change the card does not say word for word", () => {
    const s = sourcesOf(card());
    expect(grounded("policy_update", "change", "Per diem rates double for everyone", "detail", s)).toBeNull();
    expect(grounded("policy_update", "change", "receipts are now due within 14 days", "detail", s)).toBe("receipts are now due within 14 days");
    expect(grounded("policy_update", "owner", "Priya", "owner", s)).toBeNull();
    expect(grounded("policy_update", "effective_date", "December 18", "detail", s)).toBeNull();
  });
  it("renders no placeholder for an optional blank, and the required ones stay visible", () => {
    const f = localFill("policy_update", sourcesOf(card({ detail: null, sourceQuote: "", ownerName: null, dueDate: null })));
    const text = render({ type: "policy_update", fields: f, today: "2026-12-06" }).map((b) => ("runs" in b ? plain(b.runs) : "")).join("\n");
    expect(text).toContain("[What changes]");
    expect(text).toContain("[From]");
    expect(text).not.toContain("[Effective date]");
    expect(text).not.toContain("[Who it is for]");
  });
});

describe("team announcement", () => {
  const c = card({ title: "Send the enrollment reminder to all managers", detail: "Open enrollment closes Dec 12. Every manager forwards it to their team.", sourceQuote: "" });
  it("uses the card title as the headline, its first sentence as the details, and its owner for questions", () => {
    expect(val(localFill("announcement", sourcesOf(c)))).toEqual({
      headline: "Send the enrollment reminder to all managers", what: "Open enrollment closes Dec 12", audience: "all managers", act_by: "Dec 12", contact: "Priya Shah",
    });
  });
  it("takes an act by date only when the words before it say so", () => {
    const s = sourcesOf(c);
    expect(grounded("announcement", "act_by", "Dec 12", "detail", s)).toBe("Dec 12");
    expect(grounded("announcement", "headline", "Enrollment reminder", "detail", s)).toBeNull();
  });
});

describe("one page brief", () => {
  it("is filled entirely from the card, for any card", () => {
    const c = card({ title: "Build the side by side cost comparison", detail: null, sourceQuote: "Compare the two benefit vendors on cost per head.", project: "Benefits renewal" });
    expect(val(localFill("work_brief", sourcesOf(c)))).toEqual({
      work: "Build the side by side cost comparison", project: "Benefits renewal", owner: "Priya Shah", due: "2026-12-18", context: "Compare the two benefit vendors on cost per head",
    });
    expect(blanks("work_brief", localFill("work_brief", sourcesOf(c)))).toEqual([]);
  });
  it("never lets the AI fill the next step", () => {
    const { fields, dropped } = acceptProposals("work_brief", [{ key: "next", value: "Compare the two benefit vendors", source: "quote" }], sourcesOf(card()));
    expect(fields.next.value).toBe("");
    expect(dropped).toBe(1);
  });
});

describe("firstPassage", () => {
  it("cuts at the first sentence and under the long limit, keeping whole words", () => {
    expect(firstPassage("One. Two.")).toBe("One");
    const long = `${"word ".repeat(120)}end`;
    const p = firstPassage(long);
    expect(p.length).toBeLessThanOrEqual(400);
    expect(long.startsWith(p)).toBe(true);
    expect(p.endsWith("word")).toBe(true);
  });
});
