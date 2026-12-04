import { describe, expect, it } from "vitest";
import { dayPart, firstName, greeting, todayLabel } from "./greeting";

describe("dayPart", () => {
  it.each([
    [5, "morning"], [11, "morning"], [12, "afternoon"], [17, "afternoon"],
    [18, "evening"], [23, "evening"], [0, "evening"], [4, "evening"],
  ] as const)("hour %i is %s", (h, part) => expect(dayPart(h)).toBe(part));
  it("wraps odd input", () => { expect(dayPart(29)).toBe("morning"); expect(dayPart(-1)).toBe("evening"); });
});

describe("firstName", () => {
  it("takes the first word", () => expect(firstName("Mohales Deis")).toBe("Mohales"));
  it("ignores blanks and emails", () => {
    expect(firstName("")).toBeNull();
    expect(firstName("   ")).toBeNull();
    expect(firstName(undefined)).toBeNull();
    expect(firstName("someone@example.com")).toBeNull();
  });
});

describe("greeting", () => {
  it("greets by first name", () => expect(greeting(19, "Mohales Deis")).toBe("Good evening, Mohales"));
  it("greets without a name", () => expect(greeting(9)).toBe("Good morning"));
  it("never contains a dash", () => { const g = greeting(14, "Ana"); expect([0x2013, 0x2014].some((c) => g.includes(String.fromCharCode(c)))).toBe(false); });
});

describe("todayLabel", () => {
  it("formats weekday, month and day", () => expect(todayLabel(new Date(2026, 11, 4))).toBe("Friday, December 4"));
});
