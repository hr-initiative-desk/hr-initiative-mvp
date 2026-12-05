import { describe, it, expect } from "vitest";
import { resolveRelative } from "./relative";

// 2026-12-01 is a Tuesday; 2026-12-03 a Thursday; 2026-12-04 a Friday.
describe("resolveRelative: the code does the date arithmetic, not the model", () => {
  it("end of week phrases mean the Friday of the meeting's week", () => {
    for (const raw of ["EOW", "eow", "by EOW", "end of the week", "end of week", "by the end of this week", "this week"]) expect(resolveRelative(raw, "2026-12-01"), raw).toBe("2026-12-04");
  });
  it("next week phrases mean the Friday of the following week", () => {
    expect(resolveRelative("end of next week", "2026-12-03")).toBe("2026-12-11");
    expect(resolveRelative("next week", "2026-12-03")).toBe("2026-12-11");
  });
  it("a bare weekday is the next one after the meeting day", () => {
    expect(resolveRelative("Tuesday", "2026-12-03")).toBe("2026-12-08");
    expect(resolveRelative("by Friday", "2026-12-03")).toBe("2026-12-04");
    expect(resolveRelative("on Monday", "2026-12-03")).toBe("2026-12-07");
    expect(resolveRelative("Friday", "2026-12-04")).toBe("2026-12-11");
  });
  it("next <weekday> is that day in the following week", () => {
    expect(resolveRelative("next Tuesday", "2026-12-03")).toBe("2026-12-08");
    expect(resolveRelative("next Friday", "2026-12-01")).toBe("2026-12-11");
  });
  it("today, tomorrow, EOD and end of month", () => {
    expect(resolveRelative("today", "2026-12-03")).toBe("2026-12-03");
    expect(resolveRelative("EOD", "2026-12-03")).toBe("2026-12-03");
    expect(resolveRelative("tomorrow", "2026-12-31")).toBe("2027-01-01");
    expect(resolveRelative("end of the month", "2026-12-03")).toBe("2026-12-31");
    expect(resolveRelative("EOM", "2027-02-10")).toBe("2027-02-28");
  });
  it("month and day without a year take the meeting's year, or the next year when that is long past", () => {
    expect(resolveRelative("by 12/9", "2026-12-01")).toBe("2026-12-09");
    expect(resolveRelative("Dec 18", "2026-12-01")).toBe("2026-12-18");
    expect(resolveRelative("by Jan 5", "2026-12-01")).toBe("2027-01-05");
    expect(resolveRelative("1/15", "2026-12-01")).toBe("2027-01-15");
    expect(resolveRelative("November 30", "2026-12-01")).toBe("2026-11-30");
  });
  it("returns null for anything it cannot be sure about", () => {
    for (const raw of ["soon", "mid January", "in a couple of weeks", "Q1", "after the launch", "13/40", ""]) expect(resolveRelative(raw, "2026-12-01"), raw).toBeNull();
    expect(resolveRelative("Tuesday", "not a date")).toBeNull();
  });
});

describe("resolveRelative: review fixes", () => {
  it("week phrases on a weekend are too ambiguous to date", () => {
    expect(resolveRelative("EOW", "2026-12-06")).toBeNull();
    expect(resolveRelative("this week", "2026-12-05")).toBeNull();
  });
  it("a month and day far ahead of a meeting is not guessed", () => {
    expect(resolveRelative("12/20", "2027-01-10")).toBeNull();
  });
});
