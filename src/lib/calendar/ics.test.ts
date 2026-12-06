import { describe, expect, it } from "vitest";
import { buildIcs, fold, icsFileName } from "./ics";

const now = new Date("2026-12-06T12:00:00Z");

describe("buildIcs", () => {
  it("writes an all-day event that ends the next day, with CRLF lines", () => {
    const t = buildIcs("Desk", [{ uid: "c1", title: "Send survey", date: "2026-12-31" }], now);
    expect(t.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(t).toContain("DTSTART;VALUE=DATE:20261231");
    expect(t).toContain("DTEND;VALUE=DATE:20270101");
    expect(t).toContain("UID:c1@hrinitiativedesk");
    expect(t).toContain("DTSTAMP:20261206T120000Z");
    expect(t.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(t.split("\r\n").every((l) => !l.includes("\n"))).toBe(true);
  });

  it("writes a timed event in UTC, with a URL, an alert and a default 30 minute length", () => {
    const t = buildIcs("Rooms", [{ uid: "r1", title: "Live room", start: "2026-12-07T15:00:00Z", url: "https://example.com/room", alarmMinutes: 90 }], now);
    expect(t).toContain("DTSTART:20261207T150000Z");
    expect(t).toContain("DTEND:20261207T153000Z");
    expect(t).toContain("URL:https://example.com/room");
    expect(t).toContain("TRIGGER:-PT1H30M");
  });

  it("escapes text, drops events with no usable date and refuses non http links", () => {
    const t = buildIcs("A, B; C", [
      { uid: "x", title: "Line one\nLine, two; three", date: "2026-12-10", url: "javascript:alert(1)" },
      { uid: "bad", title: "No date" },
      { uid: "bad2", title: "Bad date", start: "nope" },
    ], now);
    expect(t).toContain("X-WR-CALNAME:A\\, B\\; C");
    expect(t).toContain("SUMMARY:Line one\\nLine\\, two\\; three");
    expect(t).not.toContain("javascript");
    expect(t.match(/BEGIN:VEVENT/g)).toHaveLength(1);
  });

  it("marks private events and alerts before an all-day event", () => {
    const t = buildIcs("D", [{ uid: "s", title: "Sealed card due", date: "2026-12-10", private: true, alarmMinutes: 15 * 60 }], now);
    expect(t).toContain("CLASS:PRIVATE");
    expect(t).toContain("TRIGGER:-PT15H");
  });
});

describe("fold", () => {
  it("keeps every line within 75 octets", () => {
    const long = `SUMMARY:${"é".repeat(80)}`;
    for (const l of fold(long).split("\r\n")) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
  });
});

describe("icsFileName", () => {
  it("makes a safe name", () => {
    expect(icsFileName("Open enrollment 2027")).toBe("open-enrollment-2027.ics");
    expect(icsFileName("../../")).toBe("calendar.ics");
  });
});
