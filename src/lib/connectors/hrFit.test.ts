import { describe, expect, it } from "vitest";
import { autoReadable, byFit, hrFit } from "./hrFit";

describe("hrFit", () => {
  it("reads HR work titles as HR", () => {
    for (const t of ["Open enrollment kickoff", "Q1 hiring plan sync", "HR weekly", "Employee benefits vendor review", "New hire onboarding checklist", "Parental leave policy update", "L&D budget"]) expect(hrFit(t).fit, t).toBe("hr");
  });
  it("never auto-reads webinars, classes or outside calls, even about HR", () => {
    for (const t of ["Benefits trends webinar", "HR Tech Summit keynote", "Outskill cohort class 4", "Investor update", "AI podcast recording", "Sales call: Acme"]) {
      expect(hrFit(t).fit, t).toBe("not");
      expect(autoReadable(t), t).toBe(false);
    }
  });
  it("leaves unclear titles for the person", () => {
    for (const t of ["Weekly sync", "1:1 Dana", "Project Falcon standup", "", "Untitled meeting"]) expect(hrFit(t).fit, t).toBe("maybe");
    expect(autoReadable("Weekly sync")).toBe(false);
  });
  it("does not take ordinary business titles for HR", () => {
    for (const t of ["Customer onboarding kickoff", "Customer retention review", "Incident investigation", "Sales debrief", "Security policy review"]) expect(hrFit(t).fit, t).toBe("not");
    for (const t of ["Launch debrief", "Holiday promotion planning", "Refund policy", "Model calibration", "Product benefits", "24 hr outage review"]) {
      expect(hrFit(t).fit, t).toBe("maybe");
      expect(autoReadable(t), t).toBe(false);
    }
  });
  it("reads a weaker HR word as HR next to a word about staff", () => {
    for (const t of ["Employee benefits renewal", "Manager onboarding", "Staff leave policy", "New hire cohort onboarding"]) expect(hrFit(t).fit, t).toBe("hr");
  });
  it("keeps real HR titles that use event words", () => {
    for (const t of ["HR office hours", "Course correction on hiring plan", "Manager bootcamp for new hires"]) expect(hrFit(t).fit, t).toBe("hr");
    expect(hrFit("Interview panel debrief").fit).toBe("maybe");
    expect(hrFit("Outskill cohort class 4").fit).toBe("not");
  });
  it("copes with spacing and hyphens", () => {
    for (const t of ["L & D budget", "401(k) match", "Re-org planning", "Off-boarding checklist"]) expect(hrFit(t).fit, t).toBe("hr");
  });
  it("matches whole words only", () => {
    expect(hrFit("Chrome extension review").fit).toBe("maybe");
    expect(hrFit("Classic cars").fit).toBe("maybe");
    expect(hrFit("Leaver process").fit).toBe("maybe");
  });
  it("sorts HR first, then unsure, then not HR, newest first within each", () => {
    const rows = [
      { title: "Webinar", date: "2026-12-05" },
      { title: "Weekly sync", date: "2026-12-04" },
      { title: "Hiring plan", date: "2026-12-01" },
      { title: "Payroll review", date: "2026-12-03" },
    ];
    expect(byFit(rows).map((r) => r.title)).toEqual(["Payroll review", "Hiring plan", "Weekly sync", "Webinar"]);
  });
});
