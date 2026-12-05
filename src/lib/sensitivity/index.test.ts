import { describe, it, expect } from "vitest";
import { scanSensitivity, maskSensitive } from "@/lib/sensitivity";
import type { CategoryT } from "@/lib/extraction/schema";

const cats = (text: string) => scanSensitivity(text).categories;

describe("scanSensitivity: categories", () => {
  const cases: Array<[CategoryT, string[]]> = [
    ["medical", ["She shared her diagnosis with HR.", "He has surgery next week.", "Weekly therapy appointments.", "A disability accommodation request came in."]],
    ["leave", ["File the FMLA paperwork.", "Approve the leave of absence.", "Parental leave starts in March.", "Ravi is out on leave."]],
    ["pay", ["Review her salary before the cycle.", "He asked for a raise.", "Discuss the pay cut with finance.", "Process the wage garnishment order."]],
    ["discipline", ["Draft the write-up for Tuesday.", "Put him on a PIP.", "Start a performance improvement plan.", "Give a final warning.", "Prepare the termination letter.", "He was fired yesterday."]],
    ["performance", ["Jack opened Miguel's 90-day review.", "Schedule her performance review.", "He is still on probation.", "She is not meeting expectations."]],
    ["investigation", ["Open an investigation.", "Log the harassment report.", "Document the allegation.", "Protect the whistleblower."]],
  ];

  for (const [category, texts] of cases) {
    for (const text of texts) {
      it(`detects ${category} in "${text}"`, () => {
        expect(cats(text)).toContain(category);
      });
    }
  }

  it("is case-insensitive", () => {
    expect(cats("fmla forms")).toContain("leave");
    expect(cats("HE WAS FIRED")).toContain("discipline");
    expect(cats("Salary Band")).toContain("pay");
  });

  it("detects several categories in one text without duplicates", () => {
    const c = cats("Salary question, a harassment complaint, and FMLA forms. Also his salary again.");
    expect(c).toContain("pay");
    expect(c).toContain("investigation");
    expect(c).toContain("leave");
    expect(new Set(c).size).toBe(c.length);
  });

  it("seals a medical leave sentence as medical and/or leave", () => {
    const c = cats("Marcus is on medical leave until January");
    expect(c.length).toBeGreaterThan(0);
    expect(c.some((x) => x === "medical" || x === "leave")).toBe(true);
  });

  it("does not guess individual_employee", () => {
    expect(cats("Marcus and Priya will send the benefits guide.")).not.toContain("individual_employee");
  });
});

describe("scanSensitivity: whole words only", () => {
  it("does not hit repay or payroll", () => {
    expect(cats("Please repay the vendor and run payroll on Friday.")).toEqual([]);
  });

  it("does not hit raise inside praise", () => {
    expect(cats("Lots of praise for the onboarding team.")).toEqual([]);
  });

  it("does not hit PIP inside pipeline", () => {
    expect(cats("Review the recruiting pipeline.")).toEqual([]);
  });

  it("returns nothing for neutral HR logistics", () => {
    expect(cats("Send the benefits guide to managers by Friday and book the room.")).toEqual([]);
  });
});

describe("scanSensitivity: spans", () => {
  const text = "First the salary review, then the harassment complaint, then FMLA forms and medical leave.";

  it("returns spans sorted by start and non-overlapping", () => {
    const { spans } = scanSensitivity(text);
    expect(spans.length).toBeGreaterThanOrEqual(4);
    for (let i = 1; i < spans.length; i++) {
      expect(spans[i].start).toBeGreaterThanOrEqual(spans[i - 1].end);
    }
  });

  it("has span text equal to the input slice and in range", () => {
    for (const s of scanSensitivity(text).spans) {
      expect(s.start).toBeGreaterThanOrEqual(0);
      expect(s.end).toBeGreaterThan(s.start);
      expect(s.end).toBeLessThanOrEqual(text.length);
      expect(s.text).toBe(text.slice(s.start, s.end));
    }
  });

  it("gives each span a category listed in categories", () => {
    const scan = scanSensitivity(text);
    for (const s of scan.spans) expect(scan.categories).toContain(s.category);
  });

  it("covers the matched term", () => {
    const { spans } = scanSensitivity("Her salary is late.");
    expect(spans.some((s) => s.text.toLowerCase().includes("salary"))).toBe(true);
  });

  it("does not overlap when terms from two categories share words", () => {
    const { spans } = scanSensitivity("Marcus is on medical leave until January.");
    for (let i = 1; i < spans.length; i++) expect(spans[i].start).toBeGreaterThanOrEqual(spans[i - 1].end);
  });
});

describe("scanSensitivity: empty input", () => {
  it("returns empty for empty and whitespace text", () => {
    expect(scanSensitivity("")).toEqual({ categories: [], spans: [] });
    expect(scanSensitivity("   \n\t ")).toEqual({ categories: [], spans: [] });
  });
});

describe("maskSensitive", () => {
  it("replaces sensitive spans and leaves other text", () => {
    const out = maskSensitive("Dana asked about her salary today.");
    expect(out).not.toMatch(/salary/i);
    expect(out).toContain("[sensitive]");
    expect(out.startsWith("Dana asked about her ")).toBe(true);
    expect(out.endsWith(" today.")).toBe(true);
  });

  it("uses a custom placeholder", () => {
    const out = maskSensitive("He was fired on Monday.", "###");
    expect(out).not.toMatch(/fired/i);
    expect(out).toContain("###");
    expect(out).toContain("on Monday.");
  });

  it("masks every span", () => {
    const out = maskSensitive("The harassment complaint and the FMLA forms.");
    expect(out).not.toMatch(/harassment/i);
    expect(out).not.toMatch(/fmla/i);
  });

  it("returns neutral text unchanged", () => {
    const t = "Send the benefits guide to managers by Friday.";
    expect(maskSensitive(t)).toBe(t);
    expect(maskSensitive("")).toBe("");
  });
});

describe("scanSensitivity: terms-v3 HR additions", () => {
  const cases: Array<[CategoryT, string[]]> = [
    ["medical", ["She was injured on the loading dock.", "File the workers comp claim.", "Schedule the drug test for the new driver."]],
    ["leave", ["Her maternity starts in March.", "He asked about paternity time."]],
    ["pay", ["Draft the severance agreement.", "He is owed back pay for October.", "Review the pay adjustment for her role."]],
    ["discipline", ["He was demoted last month.", "Document the demotion decision."]],
    ["investigation", ["She filed a grievance with the union.", "Log the discrimination report.", "Two people reported bullying on the night shift.", "He described a hostile work environment."]],
  ];

  for (const [category, texts] of cases) {
    for (const text of texts) {
      it(`detects ${category} in "${text}"`, () => {
        expect(cats(text)).toContain(category);
      });
    }
  }

  it("still ignores neutral HR logistics", () => {
    expect(cats("Run payroll Friday and post the holiday calendar.")).toEqual([]);
  });
});

describe("terms-v4: fewer false locks on general topics", () => {
  it("does not lock everyday uses of raise and warning", () => {
    expect(cats("Raise the topic at the next huddle.")).toEqual([]);
    expect(cats("The speaker gave a warning about API rate limits.")).toEqual([]);
  });
  it("still locks pay raises and warnings about a person", () => {
    for (const t of ["Approve the merit raise for Ana.", "Ana's raise starts in January.", "A 5% raise for Kim.", "Raise for Ana in the next cycle.", "Discuss raises."]) expect(cats(t)).toContain("pay");
    for (const t of ["Issue a written warning.", "Gave him a warning.", "Issue a warning to Sam.", "A warning about his lateness."]) expect(cats(t)).toContain("discipline");
  });
  it("skips raise a concern and raising awareness", () => {
    expect(cats("Maya raised a concern about the schedule.")).toEqual([]);
    expect(cats("Raising awareness of the new portal.")).toEqual([]);
  });
});
