import { describe, expect, it } from "vitest";
import { buildIcs } from "@/lib/calendar/ics";
import { defaultStart, readSlot, roomEvent } from "./schedule";

const NOW = new Date(2026, 11, 6, 9, 10);

describe("schedule a live room", () => {
  it("defaults to the next half hour at least 15 minutes away", () => {
    expect(defaultStart(NOW)).toBe("2026-12-06T09:30");
    expect(defaultStart(new Date(2026, 11, 6, 9, 20))).toBe("2026-12-06T10:00");
  });

  it("refuses past, far-off and odd input", () => {
    expect(readSlot({ start: "", minutes: 30, title: "" }, NOW).ok).toBe(false);
    expect(readSlot({ start: "2026-12-05T09:00", minutes: 30, title: "" }, NOW).ok).toBe(false);
    expect(readSlot({ start: "2027-03-01T09:00", minutes: 30, title: "" }, NOW).ok).toBe(false);
    expect(readSlot({ start: "2026-12-07T09:00", minutes: 7, title: "" }, NOW).ok).toBe(false);
    const ok = readSlot({ start: "2026-12-07T09:00", minutes: 45, title: "  Benefits   sync " }, NOW);
    expect(ok.ok && ok.slot.title).toBe("Benefits sync");
  });

  it("builds one timed event that links back to the room, with an alert", () => {
    const r = readSlot({ start: "2026-12-07T09:00", minutes: 30, title: "" }, NOW);
    if (!r.ok) throw new Error(r.why);
    const ev = roomEvent(r.slot, "https://desk.example/", ["Jordan Kim"]);
    expect(ev.url).toBe("https://desk.example/room");
    expect(new Date(ev.end!).getTime() - new Date(ev.start!).getTime()).toBe(30 * 60_000);
    const ics = buildIcs("Live room", [ev], NOW);
    expect(ics).toContain("BEGIN:VEVENT");
    expect(ics).toContain("BEGIN:VALARM");
    expect(ics.replace(/\r\n /g, "")).toContain("https://desk.example/room");
    expect(ics).toContain("Jordan Kim");
  });
});
