import { describe, expect, it } from "vitest";
import { canFill, fillFor, isLevel, ready, suggestDue } from "./level";
import type { Proposal } from "@/lib/extraction/postpass";
import type { Profile } from "@/lib/people/profiles";

const card = (o: Partial<Proposal> = {}): Proposal => ({
  temp_id: "t1", title: "Send benefits enrollment reminder", detail: null, source_quote: "someone should send the enrollment reminder",
  hr_function: "TR", owner: { name: null, status: "missing", evidence: null }, due: { date: null, raw: null, status: "missing" },
  sensitivity: { level: "standard", categories: [], reason: "" },
  rasci: { responsible: null, approve: null, consult: [], support: [], inform: [], basis: "inferred" }, flags: [], ...o,
});
const people: Profile[] = [
  { name: "Priya Shah", title: "Benefits partner", areas: ["TR"], startDate: null },
  { name: "Leo Park", title: "Recruiter", areas: ["TA"], startDate: null },
];
const at = { profiles: people, meetingDate: "2026-12-01", today: "2026-12-05" };

describe("the agentic dial", () => {
  it("knows its three levels and nothing else", () => {
    expect(isLevel("fill")).toBe(true);
    expect(isLevel("auto")).toBe(false);
    expect(isLevel(undefined)).toBe(false);
  });

  it("fills nothing at the suggest level", () => {
    expect(fillFor(card(), { ...at, level: "suggest" })).toEqual({});
  });

  it("fills a blank owner from the area and a blank date two working weeks out", () => {
    const f = fillFor(card(), { ...at, level: "fill" });
    expect(f.owner).toEqual({ name: "Priya Shah", why: { kind: "area", area: "TR" } });
    // Saturday Dec 5 is the later base; ten working days on is Friday Dec 18.
    expect(f.due).toEqual({ date: "2026-12-18", why: { kind: "none" }, days: 10 });
  });

  it("never fills a sealed card or a card about one person, at any level", () => {
    for (const level of ["fill", "lineup"] as const) {
      expect(fillFor(card({ sensitivity: { level: "sealed", categories: ["leave"], reason: "x" } }), { ...at, level })).toEqual({});
      expect(fillFor(card({ sensitivity: { level: "standard", categories: ["performance"], reason: "x" } }), { ...at, level })).toEqual({});
    }
    expect(canFill(card({ sensitivity: { level: "sealed", categories: [], reason: "x" } }))).toBe(false);
  });

  it("leaves an owner or date the notes already gave", () => {
    const f = fillFor(card({ owner: { name: "Dana", status: "stated", evidence: "Dana" }, due: { date: "2026-12-09", raw: "Wednesday", status: "relative_resolved" } }), { ...at, level: "fill" });
    expect(f).toEqual({});
  });

  it("picks no owner when two people own the area equally", () => {
    const tie = [...people, { name: "Ana Cruz", title: "Benefits analyst", areas: ["TR"], startDate: null }];
    expect(fillFor(card(), { ...at, profiles: tie, level: "fill" }).owner).toBeUndefined();
  });

  it("reads urgency words in an undated phrase, and never dates into the past", () => {
    expect(suggestDue("ASAP", "2026-12-01", "2026-12-05")).toEqual({ date: "2026-12-08", why: { kind: "asap", raw: "ASAP" }, days: 2 });
    expect(suggestDue("soon", "2026-12-07", "2026-12-05")?.date).toBe("2026-12-14");
    expect(suggestDue("next quarter", null, "2026-12-07")?.why).toEqual({ kind: "vague", raw: "next quarter" });
    expect(suggestDue(null, "2025-01-01", "2026-12-07")!.date >= "2026-12-07").toBe(true);
    expect(suggestDue(null, null, "bad")).toBeNull();
  });

  it("lines up only complete, safe, unflagged cards", () => {
    expect(ready(card(), "Priya Shah", "2026-12-18")).toBe(true);
    expect(ready(card(), "", "2026-12-18")).toBe(false);
    expect(ready(card(), "Priya Shah", "")).toBe(false);
    expect(ready(card({ flags: ["quote_not_found"] }), "Priya Shah", "2026-12-18")).toBe(false);
    expect(ready(card({ sensitivity: { level: "sealed", categories: [], reason: "x" } }), "Priya Shah", "2026-12-18")).toBe(false);
  });
});

describe("fill and the project goal date", () => {
  const base = { profiles: [] as Profile[], meetingDate: "2026-12-05", today: "2026-12-05", level: "fill" as const };
  it("uses the goal date when the default lands after it, and says so", () => {
    const f = fillFor(card(), { ...base, goal: { project: "Launch", date: "2026-12-10" } });
    expect(f.due?.date).toBe("2026-12-10");
    expect(f.due?.why).toEqual({ kind: "goal", project: "Launch", date: "2026-12-10" });
  });
  it("keeps the default when it fits, and ignores a goal in the past", () => {
    expect(fillFor(card(), { ...base, goal: { project: "Launch", date: "2027-01-30" } }).due?.why.kind).toBe("none");
    expect(fillFor(card(), { ...base, goal: { project: "Launch", date: "2026-12-01" } }).due?.why.kind).toBe("none");
  });
});
