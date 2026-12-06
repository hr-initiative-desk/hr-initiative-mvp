import { describe, expect, it } from "vitest";
import { MODEL_DEFAULTS, fallbackFor, modelFor } from "./models";
import { priceOf } from "./pricing";

describe("model per feature", () => {
  it("keeps Opus only where the safety eval needs it", () => {
    expect(modelFor("extract", {})).toBe("claude-opus-5-5");
    expect(modelFor("agent", {})).toBe("claude-sonnet-5-5");
    expect(["followup", "document", "polish"].map((f) => modelFor(f as "polish", {}))).toEqual(["claude-haiku-5-5", "claude-haiku-5-5", "claude-haiku-5-5"]);
  });
  it("takes a server override, Claude ids only", () => {
    expect(modelFor("extract", { AI_MODEL_EXTRACT: "claude-sonnet-5-5" })).toBe("claude-sonnet-5-5");
    expect(modelFor("extract", { AI_MODEL_EXTRACT: " claude-haiku-5-5 " })).toBe("claude-haiku-5-5");
    expect(modelFor("extract", { AI_MODEL_EXTRACT: "gpt-6.2-sol" })).toBe("claude-opus-5-5");
    expect(modelFor("agent", { AI_MODEL_AGENT: "claude-opus-5-5; drop" })).toBe("claude-sonnet-5-5");
  });
  it("sends the refusal fallback only to models that have it", () => {
    expect(fallbackFor("claude-opus-5-5")).toEqual({ betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" });
    expect(fallbackFor("claude-sonnet-5-5")).toHaveProperty("fallbacks", "default");
    expect(fallbackFor("claude-haiku-5-5")).toEqual({});
  });
  it("prices every default model", () => {
    for (const f of Object.values(MODEL_DEFAULTS)) expect(priceOf(f.model), f.model).not.toBeNull();
  });
});
