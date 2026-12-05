import { describe, expect, it } from "vitest";
import type { Proposal } from "@/lib/extraction/postpass";
import { THRESHOLD, canGraduate, decline, offers, parse, quickEligible, record, streak, turnOff, turnOn, type Ledger } from "./ledger";

const p = (over: Partial<Proposal> = {}): Proposal => ({
  temp_id: "t1", title: "Send the benefits FAQ", detail: null, source_quote: "Priya will send it", hr_function: "TR",
  owner: { name: "Priya", status: "stated", evidence: "Priya will" }, due: { date: "2026-12-11", raw: "Friday", status: "relative_resolved" },
  sensitivity: { level: "standard", categories: [], reason: "" },
  rasci: { responsible: "Priya", approve: null, consult: [], support: [], inform: [], basis: "stated" },
  flags: [], ...over,
});
const many = (l: Ledger, area: string, n: number, o: "clean" | "edited" | "rejected" = "clean") => {
  for (let i = 0; i < n; i++) l = record(l, area, o).ledger;
  return l;
};

describe("earned autonomy ledger", () => {
  it("starts with nothing on and no offer", () => {
    expect(offers({})).toEqual([]);
    expect(quickEligible(p(), {})).toBe(false);
  });

  it("offers a quick yes only after a full clean streak", () => {
    const almost = many({}, "TR", THRESHOLD - 1);
    expect(offers(almost)).toEqual([]);
    expect(offers(record(almost, "TR", "clean").ledger)).toEqual(["TR"]);
  });

  it("an edit or a rejection breaks the streak", () => {
    let l = many({}, "TR", THRESHOLD - 1);
    l = record(l, "TR", "edited").ledger;
    expect(streak(l.TR)).toBe(0);
    l = many(l, "TR", THRESHOLD - 1);
    l = record(l, "TR", "rejected").ledger;
    expect(offers(l)).toEqual([]);
  });

  it("never offers by itself: the area stays off until the person turns it on", () => {
    const l = many({}, "TR", THRESHOLD * 2);
    expect(l.TR.on).toBe(false);
    expect(quickEligible(p(), l)).toBe(false);
    expect(quickEligible(p(), turnOn(l, "TR"))).toBe(true);
  });

  it("trust is per area: one area never graduates another", () => {
    const l = turnOn(many({}, "TR", THRESHOLD), "TR");
    expect(quickEligible(p({ hr_function: "PY" }), l)).toBe(false);
  });

  it("sealed work and work about one named person never graduate", () => {
    const l = turnOn({}, "TR");
    expect(canGraduate(p({ sensitivity: { level: "sealed", categories: ["medical"], reason: "x" } }))).toBe(false);
    expect(quickEligible(p({ sensitivity: { level: "sealed", categories: [], reason: "x" } }), l)).toBe(false);
    expect(quickEligible(p({ sensitivity: { level: "standard", categories: ["individual_employee"], reason: "x" } }), l)).toBe(false);
  });

  it("a blank owner or date still needs a person's eyes", () => {
    const l = turnOn({}, "TR");
    expect(quickEligible(p({ owner: { name: null, status: "missing", evidence: null } }), l)).toBe(false);
    expect(quickEligible(p({ due: { date: null, raw: null, status: "missing" } }), l)).toBe(false);
  });

  it("a grounding flag keeps a proposal out of the quick list", () => {
    const l = turnOn({}, "TR");
    expect(quickEligible(p({ flags: ["quote_not_found"] }), l)).toBe(false);
  });

  it("two rejections while on switch the area off by itself", () => {
    let l = turnOn(many({}, "TR", THRESHOLD), "TR");
    const first = record(l, "TR", "rejected");
    expect(first.dropped).toBe(false);
    l = record(first.ledger, "TR", "clean").ledger;
    const second = record(l, "TR", "rejected");
    expect(second.dropped).toBe(true);
    expect(second.ledger.TR.on).toBe(false);
  });

  it("rejections from before it was turned on do not count as strikes", () => {
    let l = many({}, "TR", 1, "rejected");
    l = turnOn(many(l, "TR", THRESHOLD), "TR");
    expect(record(l, "TR", "rejected").dropped).toBe(false);
  });

  it("turning off is one call and starts the area over", () => {
    const l = turnOff(turnOn(many({}, "TR", THRESHOLD), "TR"), "TR");
    expect(l.TR.on).toBe(false);
    expect(offers(l)).toEqual([]);
  });

  it("not now waits for another full streak", () => {
    let l = decline(many({}, "TR", THRESHOLD), "TR");
    expect(offers(l)).toEqual([]);
    l = many(l, "TR", THRESHOLD - 1);
    expect(offers(l)).toEqual([]);
    l = record(l, "TR", "clean").ledger;
    expect(offers(l)).toEqual(["TR"]);
  });

  it("reads a stored ledger defensively", () => {
    expect(parse("not json")).toEqual({});
    expect(parse(JSON.stringify({ TR: { outcomes: ["clean", "bogus"], on: "yes" } }))).toEqual({ TR: { outcomes: ["clean"], on: false, strikes: 0 } });
  });
});
