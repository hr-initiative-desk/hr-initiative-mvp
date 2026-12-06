import { describe, expect, it } from "vitest";
import type { Entry } from "./activity";
import { computeTokenomics, money, sampleLog, sampleOnBoard, tokens, usageCsv } from "./tokenomics";
import { costOf, priceOf } from "./pricing";
import { cleanUsage } from "./usage";

const now = new Date("2026-12-06T12:00:00Z");
const e = (p: Partial<Entry>): Entry => ({ id: Math.random().toString(36), at: "2026-12-05T10:00:00Z", kind: "read", ok: true, ms: 1000, by: "claude", fellBack: false, ...p });

describe("pricing", () => {
  it("prices a known model per million tokens", () => {
    expect(costOf({ model: "claude-opus-5-5", input: 1_000_000, output: 1_000_000, cached: 0 })).toBeCloseTo(24);
    expect(costOf({ model: "claude-sonnet-5-5", input: 0, output: 0, cached: 1_000_000 })).toBeCloseTo(0.1);
  });
  it("matches a suffixed id to its base and leaves unknown models unpriced", () => {
    expect(priceOf("claude-sonnet-5-5-20261201")?.label).toBe("Claude Sonnet 5.5");
    expect(costOf({ model: "gpt-x", input: 10, output: 10, cached: 0 })).toBeNull();
  });
});

describe("cleanUsage", () => {
  it("merges per model and drops malformed rows", () => {
    expect(cleanUsage([{ model: "claude-opus-5-5", input: 10, output: 5 }, { model: "claude-opus-5-5", input: 1, output: 1, cached: 2 }, { model: "<script>", input: 1 }, null, { input: 4 }]))
      .toEqual([{ model: "claude-opus-5-5", input: 11, output: 6, cached: 2, calls: 2 }]);
  });
});

describe("computeTokenomics", () => {
  const log: Entry[] = [
    e({ kind: "read", usage: [{ model: "claude-opus-5-5", input: 100_000, output: 10_000, cached: 0, calls: 1 }], proposalIds: ["p1", "p2", "p3"] }),
    e({ kind: "agent", at: "2026-12-06T09:00:00Z", usage: [{ model: "claude-sonnet-5-5", input: 50_000, output: 5_000, cached: 50_000, calls: 3 }] }),
    e({ kind: "read", by: "local", fellBack: true }),
    e({ kind: "read", at: "2026-10-01T09:00:00Z", usage: [{ model: "claude-opus-5-5", input: 1_000_000, output: 0, cached: 0, calls: 1 }] }),
    e({ kind: "followup", usage: [{ model: "gpt-unknown", input: 7, output: 3, cached: 0, calls: 1 }] }),
  ];
  const t = computeTokenomics(log, { now, window: 7, onBoard: new Set(["p1", "p2"]) });

  it("keeps only the window and totals tokens and cost", () => {
    expect(t.total.calls).toBe(4);
    expect(t.total.input).toBe(150_007);
    expect(t.total.cost).toBeCloseTo(0.4 + 0.2 + 0.1 + 0.05 + 0.005);
    expect(t.total.unpriced).toBe(10);
    expect(t.total.free).toBe(1);
    expect(t.total.fellBack).toBe(1);
    expect(t.days).toHaveLength(7);
    expect(t.days.at(-1)?.day).toBe("2026-12-06");
  });
  it("splits spend by feature and model, biggest first", () => {
    expect(t.byKind.map((s) => s.key)).toEqual(["read", "agent", "followup"]);
    expect(t.byKind[0].share).toBeCloseTo(0.6 / 0.755);
    expect(t.byModel[0].key).toBe("claude-opus-5-5");
    expect(t.byModel.find((m) => m.key === "claude-sonnet-5-5")?.calls).toBe(3);
  });
  it("prices a card on the board and the cache share", () => {
    expect(t.cards.onBoard).toBe(2);
    expect(t.cards.costPerCard).toBeCloseTo(0.755 / 2);
    expect(t.cacheShare).toBeCloseTo(50_000 / 200_007);
  });
  it("filters to one feature when asked", () => {
    const a = computeTokenomics(log, { now, window: 7, kind: "agent" });
    expect(a.total.calls).toBe(1);
    expect(a.byKind.map((s) => s.key)).toEqual(["agent"]);
  });
  it("is all zeros for an empty log", () => {
    const z = computeTokenomics([], { now, window: 30 });
    expect(z.total.cost).toBe(0); expect(z.runRate).toBe(0); expect(z.cards.costPerCard).toBeNull(); expect(z.days).toHaveLength(30);
  });
});

describe("format and export", () => {
  it("formats money and tokens", () => {
    expect(money(0)).toBe("$0"); expect(money(0.0042)).toBe("$0.0042"); expect(money(3.5)).toBe("$3.50"); expect(money(1234)).toBe("$1,234");
    expect(tokens(950)).toBe("950"); expect(tokens(1500)).toBe("1.5K"); expect(tokens(25_000)).toBe("25K"); expect(tokens(2_500_000)).toBe("2.5M"); expect(tokens(999_999)).toBe("1.0M"); expect(money(1e-8)).toBe("<$0.000001");
  });
  it("exports counts only", () => {
    const csv = usageCsv([e({ usage: [{ model: "claude-opus-5-5", input: 1, output: 2, cached: 0, calls: 1 }] })]);
    expect(csv.split("\n")).toHaveLength(2);
    expect(csv).toContain("claude-opus-5-5,1,2,0");
  });
  it("makes a stable sample month", () => {
    const a = sampleLog(now), b = sampleLog(now);
    expect(a.length).toBeGreaterThan(40);
    expect(a).toEqual(b);
    const t = computeTokenomics(a, { now, window: 30, onBoard: sampleOnBoard(a) });
    expect(t.total.cost).toBeGreaterThan(0);
    expect(t.cards.costPerCard).toBeGreaterThan(0);
  });
});
