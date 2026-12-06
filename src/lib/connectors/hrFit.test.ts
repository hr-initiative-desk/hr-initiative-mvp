import { describe, expect, it } from "vitest";
import { autoReadable, byFit, hrFit } from "./hrFit";

describe("hrFit", () => {
  it("reads HR work titles as HR", () => {
    for (const t of ["Open enrollment kickoff", "Q1 hiring plan sync", "HR weekly", "Benefits vendor review", "Onboarding checklist review", "Parental leave policy update", "L&D budget"]) expect(hrFit(t).fit, t).toBe("hr");
  });
  it("never auto-reads webinars, classes or outside calls, even about HR", () => {
    for (const t of ["Benefits trends webinar", "HR Tech Summit keynote", "Outskill cohort class 4", "Investor update", "AI podcast recording", "Sales call: Acme", "Office hours"]) {
      expect(hrFit(t).fit, t).toBe("not");
      expect(autoReadable(t), t).toBe(false);
    }
  });
  it("leaves unclear titles for the person", () => {
    for (const t of ["Weekly sync", "1:1 Dana", "Project Falcon standup", "", "Untitled meeting"]) expect(hrFit(t).fit, t).toBe("maybe");
    expect(autoReadable("Weekly sync")).toBe(false);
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
      { title: "Benefits review", date: "2026-12-03" },
    ];
    expect(byFit(rows).map((r) => r.title)).toEqual(["Benefits review", "Hiring plan", "Weekly sync", "Webinar"]);
  });
});
