import { describe, expect, it } from "vitest";
import { KEEP, append, outcomes, parseLog, totals, type Entry } from "./activity";

const e = (over: Partial<Entry> = {}): Entry => ({ id: "a", at: "2026-12-05T10:00:00Z", kind: "read", ok: true, ms: 900, by: "openai", fellBack: false, found: 3, sealed: 1, proposalIds: ["p1", "p2", "p3"], ...over });

describe("AI activity log", () => {
  it("keeps the newest first and caps the list", () => {
    let l: Entry[] = [];
    for (let i = 0; i < KEEP + 5; i++) l = append(l, e({ id: `e${i}` }));
    expect(l).toHaveLength(KEEP);
    expect(l[0].id).toBe(`e${KEEP + 4}`);
  });

  it("never counts one proposal twice when a meeting is read again", () => {
    const l = append(append([], e({ id: "a" })), e({ id: "b" }));
    expect(l[0].proposalIds).toEqual([]);
    expect(l[1].proposalIds).toEqual(["p1", "p2", "p3"]);
  });

  it("drops malformed rows and unknown fields when reading", () => {
    const raw = JSON.stringify([{ ...e(), notes: "Ana is on medical leave", title: "secret" }, { id: 1 }, "x", { ...e({ id: "b" }), kind: "hack" }]);
    const l = parseLog(raw);
    expect(l).toHaveLength(1);
    expect(JSON.stringify(l)).not.toContain("medical");
    expect(JSON.stringify(l)).not.toContain("secret");
    expect(parseLog("{bad")).toEqual([]);
  });

  it("works out what people did with each reading", () => {
    expect(outcomes(e(), new Set(["p1"]), new Set(["p2"]))).toEqual({ waiting: 1, onBoard: 1, gone: 1 });
    expect(outcomes(e({ proposalIds: undefined }), new Set(), new Set())).toEqual({ waiting: 0, onBoard: 0, gone: 0 });
  });

  it("totals calls, failures, fallbacks and sealed catches", () => {
    expect(totals([e(), e({ id: "b", ok: false, fellBack: true, sealed: 2 })])).toEqual({ calls: 2, failed: 1, fellBack: 1, sealed: 3 });
  });
});
