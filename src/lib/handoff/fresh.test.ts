import { describe, expect, it } from "vitest";
import { arrivalOrder, arrivals } from "./fresh";

describe("arrivals", () => {
  it("treats the first snapshot and a new viewer as the baseline", () => {
    const a = arrivals(null, "ws:you", ["a", "b"]);
    expect(a.added).toEqual([]);
    const b = arrivals(a.next, "ws:colleague", ["c"]);
    expect(b.added).toEqual([]);
  });
  it("reports ids that were not there before", () => {
    const a = arrivals(null, "s", ["a", "b"]);
    const b = arrivals(a.next, "s", ["a", "b", "c", "d"]);
    expect(b.added).toEqual(["c", "d"]);
    const c = arrivals(b.next, "s", ["c"]);
    expect(c.added).toEqual([]);
  });
});

describe("arrivalOrder", () => {
  const list = ["a", "b", "c", "d", "e"].map((id) => ({ id }));
  it("puts new first (newest first), then ready, then the made order", () => {
    const fresh = new Map([["d", 1], ["e", 2]]);
    const out = arrivalOrder(list, fresh, new Set(["c"])).map((p) => p.id);
    expect(out).toEqual(["e", "d", "c", "a", "b"]);
  });
  it("keeps the made order when nothing is new or ready", () => {
    expect(arrivalOrder(list, new Map(), new Set()).map((p) => p.id)).toEqual(["a", "b", "c", "d", "e"]);
  });
  it("keeps same-batch arrivals in the order the notes gave", () => {
    const out = arrivalOrder(list, new Map([["b", 5], ["c", 5]]), new Set()).map((p) => p.id);
    expect(out).toEqual(["b", "c", "a", "d", "e"]);
  });
});
