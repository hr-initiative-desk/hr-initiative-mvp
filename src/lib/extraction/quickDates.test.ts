import { describe, expect, it } from "vitest";
import { localToday, quickDates } from "./quickDates";

describe("quick date picks", () => {
  it("on a Tuesday: today, tomorrow, this Friday, next Friday, end of month", () => {
    expect(quickDates("2026-12-08")).toEqual([
      { key: "today", date: "2026-12-08" }, { key: "tomorrow", date: "2026-12-09" }, { key: "friday", date: "2026-12-11" },
      { key: "nextFriday", date: "2026-12-18" }, { key: "endOfMonth", date: "2026-12-31" },
    ]);
  });
  it("drops a pick that repeats an earlier day, and stays in date order", () => {
    const q = quickDates("2026-12-30"); // tomorrow is the end of the month
    expect(q.map((x) => x.key)).toEqual(["today", "tomorrow", "friday", "nextFriday"]);
    expect([...q].sort((a, b) => a.date.localeCompare(b.date))).toEqual(q);
  });
  it("gives an empty list for a bad date and formats today in local time", () => {
    expect(quickDates("nope")).toEqual([]);
    expect(localToday(new Date(2026, 0, 5, 23, 30))).toBe("2026-01-05");
  });
});
