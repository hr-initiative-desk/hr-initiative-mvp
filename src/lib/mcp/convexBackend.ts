// The production Backend for the MCP server: Convex functions in convex/mcp.ts, called with the caller's token as the only
// credential (Convex checks it on every call), and the same extraction chain as /api/extract for propose_items.
import { ConvexHttpClient } from "convex/browser";
import { makeFunctionReference } from "convex/server";
import { readWithFallback, sharedBreaker, type Named } from "@/lib/ai/chain";
import { localProvider } from "@/lib/ai/local";
import { pickReader } from "@/lib/ai/select";
import type { Backend, BeginFail, BeginOk, PreviewOut, ProposeOut } from "./server";
import type { Caller } from "./http";

export function convexBackend(c: Caller, systemPrompt: () => Promise<string>): Backend {
  const cx = new ConvexHttpClient(c.convexUrl);
  const q = <T>(name: string, args: Record<string, unknown>) => cx.query(makeFunctionReference<"query">(`mcp:${name}`), { token: c.token, ...args }) as Promise<T>;
  const m = <T>(name: string, args: Record<string, unknown>) => cx.mutation(makeFunctionReference<"mutation">(`mcp:${name}`), { token: c.token, ...args }) as Promise<T>;
  return {
    check: () => q<boolean>("check", {}),
    begin: (tool, clientKey) => m<BeginOk | BeginFail>("begin", clientKey === undefined ? { tool } : { tool, clientKey }),
    propose: (a) => m<ProposeOut>("propose", { ...a }),
    preview: (a) => m<PreviewOut>("preview", { ...a }),
    finish: async (callId, ok, count) => { await m("finish", { callId, ok, count }); },
    extract: async (input) => {
      // The token's person is signed in, so they get the desk's default paid reader, retried once, then the built-in reader.
      const reader = pickReader({ signedIn: true, env: process.env });
      const readers: Named[] = [];
      if (reader === "claude") readers.push({ name: "claude", provider: (await import("@/lib/ai/claude")).claudeProvider() });
      if (reader === "openai") readers.push({ name: "openai", provider: (await import("@/lib/ai/openai")).openaiProvider() });
      readers.push({ name: "local", provider: localProvider });
      return readWithFallback(input, readers, await systemPrompt(), { breaker: sharedBreaker, timeoutMs: 90_000 });
    },
  };
}
