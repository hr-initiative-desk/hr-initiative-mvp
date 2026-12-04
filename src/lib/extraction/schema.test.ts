import { describe, it, expect } from "vitest";
import { Extraction, type ItemT, type ExtractionT } from "@/lib/extraction/schema";

function item(over: Partial<ItemT> = {}): ItemT {
  return {
    temp_id: "i1",
    title: "Send benefits guide to managers",
    detail: null,
    source_quote: "Priya will send the benefits guide to managers by Friday.",
    hr_function: "TR",
    owner: { name: "Priya", status: "stated", evidence: "Priya will send" },
    due: { date: null, raw: "by Friday", status: "relative_unresolved" },
    sensitivity: { level: "standard", categories: [], reason: "Team logistics only." },
    rasci: { responsible: "Priya", approve: null, consult: [], support: [], inform: [], basis: "stated" },
    ...over,
  };
}

function extraction(over: Partial<ExtractionT> = {}): ExtractionT {
  return {
    schema_version: "1",
    meeting: { title: "Open enrollment kickoff", date_stated: null },
    items: [item()],
    warnings: [],
    ...over,
  };
}

describe("Extraction schema", () => {
  it("parses a valid fixture", () => {
    expect(Extraction.safeParse(extraction()).success).toBe(true);
  });

  it("parses an empty item list", () => {
    expect(Extraction.safeParse(extraction({ items: [], warnings: ["No action items found"] })).success).toBe(true);
  });

  it("rejects extra keys at the top level", () => {
    expect(Extraction.safeParse({ ...extraction(), extra: true }).success).toBe(false);
  });

  it("rejects extra keys on meeting", () => {
    const e = extraction();
    expect(Extraction.safeParse({ ...e, meeting: { ...e.meeting, location: "Room 4" } }).success).toBe(false);
  });

  it("rejects a score field on an item", () => {
    expect(Extraction.safeParse(extraction({ items: [{ ...item(), score: 3 } as ItemT] })).success).toBe(false);
  });

  it("rejects a rating field on an item", () => {
    expect(Extraction.safeParse(extraction({ items: [{ ...item(), rating: "low" } as ItemT] })).success).toBe(false);
  });

  it("rejects a schema_version other than 1", () => {
    expect(Extraction.safeParse({ ...extraction(), schema_version: "2" }).success).toBe(false);
    expect(Extraction.safeParse({ ...extraction(), schema_version: 1 }).success).toBe(false);
  });

  it("accepts 40 items and rejects 41", () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => item({ temp_id: `i${i + 1}` }));
    expect(Extraction.safeParse(extraction({ items: many(40) })).success).toBe(true);
    expect(Extraction.safeParse(extraction({ items: many(41) })).success).toBe(false);
  });

  it("accepts a 90 char title and rejects 91", () => {
    expect(Extraction.safeParse(extraction({ items: [item({ title: "a".repeat(90) })] })).success).toBe(true);
    expect(Extraction.safeParse(extraction({ items: [item({ title: "a".repeat(91) })] })).success).toBe(false);
  });

  it("rejects an unknown hr_function", () => {
    expect(Extraction.safeParse(extraction({ items: [{ ...item(), hr_function: "XX" } as unknown as ItemT] })).success).toBe(false);
  });

  it("rejects an unknown sensitivity category", () => {
    const bad = { ...item(), sensitivity: { level: "sealed", categories: ["performance_risk"], reason: "x" } };
    expect(Extraction.safeParse(extraction({ items: [bad as unknown as ItemT] })).success).toBe(false);
  });

  it("rejects an unknown sensitivity level", () => {
    const bad = { ...item(), sensitivity: { level: "high", categories: [], reason: "x" } };
    expect(Extraction.safeParse(extraction({ items: [bad as unknown as ItemT] })).success).toBe(false);
  });
});
