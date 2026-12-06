import { describe, expect, it } from "vitest";
import { creep, endRun, runSlow, runValue, startRun, stepRun } from "./run";

describe("runValue", () => {
  it("fills by finished steps and creeps inside the running one", () => {
    const v = startRun("Read", ["a", "b", "c", "d"], 10_000, 0);
    const at0 = runValue(v, 0)!;
    const at5 = runValue(v, 5_000)!;
    expect(at0).toBe(3);
    expect(at5).toBeGreaterThan(at0);
    expect(at5).toBeLessThan(25); // never past the end of step 1 while step 1 runs
    const s2 = stepRun(v, 2, {}, 6_000);
    expect(runValue(s2, 6_000)).toBe(50);
  });
  it("never reads full until done, and is full when done", () => {
    const v = startRun("Read", ["a"], 1_000, 0);
    expect(runValue(v, 10_000_000)).toBeLessThanOrEqual(99);
    expect(runValue(endRun(v, "done", null, 1), 1)).toBe(100);
  });
  it("is honest when nothing is known: no steps, no share, no expected time means indeterminate", () => {
    expect(runValue(startRun("Send"), 5_000)).toBeNull();
  });
  it("uses a reported share inside a step", () => {
    const v = stepRun(startRun("Read", ["a", "b"], null, 0), 0, { within: 0.5 }, 0);
    expect(runValue(v, 0)).toBe(25);
  });
  it("only moves forward", () => {
    const v = stepRun(startRun("x", ["a", "b", "c"], null, 0), 2, {}, 1);
    expect(stepRun(v, 1, {}, 2).step).toBe(2);
  });
  it("a finished run ignores later steps and ends", () => {
    const v = endRun(startRun("x", ["a", "b"], null, 0), "failed", "nope", 5);
    expect(stepRun(v, 1).step).toBe(0);
    expect(endRun(v, "done").state).toBe("failed");
  });
});

describe("creep and slow", () => {
  it("eases toward one", () => {
    expect(creep(0, 1000)).toBe(0);
    expect(creep(1000, 1000)).toBeCloseTo(0.632, 2);
    expect(creep(1000, 0)).toBe(0);
  });
  it("calls a step slow only well past its usual time", () => {
    const v = startRun("x", ["a"], 1_000, 0);
    expect(runSlow(v, 2_000)).toBe(false);
    expect(runSlow(v, 3_000)).toBe(true);
    expect(runSlow(endRun(v, "done", null, 1), 9_000)).toBe(false);
  });
});
