// Graceful degradation for every AI read. Pure apart from the providers it is given, so it is tested without a network.
// Order: the chosen reader, retried once on a throw or timeout; then, only if crossVendor is set, the other paid readers;
// then the free built-in reader, which never fails for outside reasons. A refusal is final: rerouting must never be a way
// around a model saying no. A breaker skips a reader that just failed and retests it after a cooldown.
import { runExtraction, type ExtractInput, type ExtractResult, type Provider } from "./extract";
import { localProvider } from "./local";
import type { Reader } from "./select";

export type Named = { name: Reader; provider: Provider };
export type Outcome = "ok" | "threw" | "invalid" | "skipped" | "refused" | "input";
export type ChainResult = ExtractResult & { reader: Reader; fellBack: boolean; tried: { reader: Reader; outcome: Outcome }[] };

export type Breaker = { isOpen(name: Reader): boolean; fail(name: Reader): void; ok(name: Reader): void };

/** Opens on a failure and stays open for cooldownMs; after that one call is let through (the retest). The built-in reader never opens. */
export function createBreaker(o: { cooldownMs?: number; now?: () => number } = {}): Breaker {
  const cooldown = o.cooldownMs ?? 60_000;
  const now = o.now ?? Date.now;
  const openedAt = new Map<Reader, number>();
  return {
    isOpen: (name) => name !== "local" && openedAt.has(name) && now() - openedAt.get(name)! < cooldown,
    fail: (name) => { if (name !== "local") openedAt.set(name, now()); },
    ok: (name) => { openedAt.delete(name); },
  };
}

/** One breaker per server instance. */
export const sharedBreaker = createBreaker();

const withTimeout = (p: Provider, ms: number): Provider => (system, user) =>
  new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    p(system, user).then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });

export async function readWithFallback(
  input: ExtractInput,
  readers: Named[],
  system: string,
  o: { retries?: number; timeoutMs?: number; sleep?: (ms: number) => Promise<void>; breaker?: Breaker; crossVendor?: boolean } = {},
): Promise<ChainResult> {
  const retries = o.retries ?? 1;
  const timeoutMs = o.timeoutMs ?? 90_000;
  const sleep = o.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const breaker = o.breaker ?? createBreaker();
  const paid = readers.filter((r) => r.name !== "local");
  const chain: Named[] = [...(o.crossVendor ? paid : paid.slice(0, 1)), { name: "local", provider: readers.find((r) => r.name === "local")?.provider ?? localProvider }];
  const tried: ChainResult["tried"] = [];
  const first = chain[0].name;
  let last: ExtractResult | null = null;

  for (const r of chain) {
    if (breaker.isOpen(r.name)) { tried.push({ reader: r.name, outcome: "skipped" }); continue; }
    const call = r.name === "local" ? r.provider : withTimeout(r.provider, timeoutMs);
    for (let attempt = 0; attempt <= retries; attempt++) {
      const res = await runExtraction(input, call, system);
      last = res;
      if (res.ok) {
        breaker.ok(r.name);
        tried.push({ reader: r.name, outcome: "ok" });
        return { ...res, reader: r.name, fellBack: r.name !== first, tried };
      }
      if (res.code === "too_long" || res.code === "empty" || res.code === "refused") {
        // Final answers, not outages: the notes are too long or hold no tasks, or the model said no. A refusal must never be routed around.
        tried.push({ reader: r.name, outcome: res.code === "refused" ? "refused" : "input" });
        return { ...res, reader: r.name, fellBack: r.name !== first, tried };
      }
      if (res.code === "invalid") { tried.push({ reader: r.name, outcome: "invalid" }); break; } // runExtraction already retried once
      tried.push({ reader: r.name, outcome: "threw" });
      if (attempt < retries) await sleep(400 * 2 ** attempt);
    }
    breaker.fail(r.name);
  }
  const fallback = last ?? { ok: false as const, code: "no_answer" as const, message: "No reader answered." };
  return { ...fallback, reader: chain[chain.length - 1].name, fellBack: true, tried };
}
