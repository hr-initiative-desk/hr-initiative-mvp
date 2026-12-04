// Graceful degradation for every AI read: retry a flaky reader, reroute to the built-in reader, and retest a failed reader
// after a cooldown. Written before chain.ts and watched to fail.
import { describe, it, expect, vi } from "vitest";
import { createBreaker, readWithFallback, type Named } from "@/lib/ai/chain";
import type { Provider } from "@/lib/ai/extract";
import { localExtract, localProvider } from "@/lib/ai/local";

const NOTES = "Priya will send the benefits guide to managers by Friday.";
const GOOD = localExtract(NOTES);
const ok: Provider = async () => ({ stop: "ok", output: GOOD });
const boom: Provider = async () => { throw new Error("503"); };
const garbage: Provider = async () => ({ stop: "ok", output: { nope: true } });
const refuses: Provider = async () => ({ stop: "refusal", output: null });
const noSleep = async () => {};
const input = { notes: NOTES, meetingDate: null };

describe("readWithFallback", () => {
  it("returns the first reader's answer when it works", async () => {
    const r = await readWithFallback(input, [{ name: "claude", provider: ok }], "sys", { sleep: noSleep });
    expect(r.ok).toBe(true);
    expect(r.reader).toBe("claude");
    expect(r.fellBack).toBe(false);
  });

  it("retries a reader that throws once, then succeeds without rerouting", async () => {
    let n = 0;
    const flaky: Provider = async (s, u) => { n++; if (n === 1) throw new Error("timeout"); return ok(s, u); };
    const r = await readWithFallback(input, [{ name: "claude", provider: flaky }], "sys", { sleep: noSleep });
    expect(r.ok).toBe(true);
    expect(r.reader).toBe("claude");
    expect(n).toBe(2);
  });

  it("reroutes to the built-in reader when the model keeps failing", async () => {
    const r = await readWithFallback(input, [{ name: "claude", provider: boom }], "sys", { sleep: noSleep });
    expect(r.ok).toBe(true);
    expect(r.reader).toBe("local");
    expect(r.fellBack).toBe(true);
    expect(r.tried.map((t) => t.reader)).toEqual(["claude", "claude", "local"]);
  });

  it("reroutes when the model's output fails the schema", async () => {
    const r = await readWithFallback(input, [{ name: "openai", provider: garbage }], "sys", { sleep: noSleep });
    expect(r.reader).toBe("local");
    expect(r.fellBack).toBe(true);
  });

  it("never reroutes around a refusal", async () => {
    const spy = vi.fn(localProvider);
    const r = await readWithFallback(input, [{ name: "claude", provider: refuses }, { name: "local", provider: spy }], "sys", { sleep: noSleep });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("refused");
    expect(spy).not.toHaveBeenCalled();
  });

  it("returns input problems at once without trying another reader", async () => {
    const spy = vi.fn(ok);
    const r = await readWithFallback({ notes: "   " }, [{ name: "claude", provider: spy }], "sys", { sleep: noSleep });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("empty");
  });

  it("times out a hung reader and reroutes", async () => {
    const hang: Provider = () => new Promise(() => {});
    const r = await readWithFallback(input, [{ name: "claude", provider: hang }], "sys", { sleep: noSleep, timeoutMs: 10, retries: 0 });
    expect(r.reader).toBe("local");
  });

  it("does not send notes to a second paid vendor unless asked", async () => {
    const other = vi.fn(ok);
    const readers: Named[] = [{ name: "claude", provider: boom }, { name: "openai", provider: other }];
    const r = await readWithFallback(input, readers, "sys", { sleep: noSleep });
    expect(other).not.toHaveBeenCalled();
    expect(r.reader).toBe("local");
    const r2 = await readWithFallback(input, readers, "sys", { sleep: noSleep, crossVendor: true });
    expect(other).toHaveBeenCalled();
    expect(r2.reader).toBe("openai");
  });
});

describe("breaker: skip a failing reader, retest it after the cooldown", () => {
  it("skips a reader that just failed, then tries it again after the cooldown", async () => {
    let t = 0;
    const breaker = createBreaker({ cooldownMs: 1000, now: () => t });
    const calls = vi.fn(boom);
    await readWithFallback(input, [{ name: "claude", provider: calls }], "sys", { sleep: noSleep, breaker });
    const first = calls.mock.calls.length;
    const skipped = await readWithFallback(input, [{ name: "claude", provider: calls }], "sys", { sleep: noSleep, breaker });
    expect(calls.mock.calls.length).toBe(first);
    expect(skipped.reader).toBe("local");
    expect(skipped.tried[0]).toEqual({ reader: "claude", outcome: "skipped" });
    t = 1001;
    const healthy = await readWithFallback(input, [{ name: "claude", provider: ok }], "sys", { sleep: noSleep, breaker });
    expect(healthy.reader).toBe("claude");
    expect(breaker.isOpen("claude")).toBe(false);
  });

  it("the built-in reader is never skipped", async () => {
    const breaker = createBreaker({ cooldownMs: 1000, now: () => 0 });
    breaker.fail("local");
    expect(breaker.isOpen("local")).toBe(false);
  });
});
