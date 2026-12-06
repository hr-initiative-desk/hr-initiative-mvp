import { vi } from "vitest";

vi.mock("server-only", () => ({}));
import { describe, expect, it } from "vitest";
import { MODEL_DEFAULTS, cleanPrefs, fallbackFor, modelFor } from "./models";
import { pickModel, prefsFromHeader } from "./modelScope";
import { priceOf } from "./pricing";

describe("model per feature", () => {
  it("uses no Opus by default", () => {
    expect(Object.values(MODEL_DEFAULTS).some((d) => /opus/.test(d.model))).toBe(false);
    expect(modelFor("extract", {})).toBe("claude-sonnet-5-5");
    expect(modelFor("agent", {})).toBe("claude-sonnet-5-5");
    expect(["followup", "document", "polish"].map((f) => modelFor(f as "polish", {}))).toEqual(["claude-haiku-5-5", "claude-haiku-5-5", "claude-haiku-5-5"]);
  });
  it("takes a server override, Claude ids only", () => {
    expect(modelFor("extract", { AI_MODEL_EXTRACT: "claude-sonnet-5-5" })).toBe("claude-sonnet-5-5");
    expect(modelFor("extract", { AI_MODEL_EXTRACT: " claude-haiku-5-5 " })).toBe("claude-haiku-5-5");
    expect(modelFor("extract", { AI_MODEL_EXTRACT: "gpt-6.2-sol" })).toBe("claude-sonnet-5-5");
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
  it("keeps only pickable models for known jobs from the browser", () => {
    expect(cleanPrefs({ extract: "claude-haiku-5-5", agent: "claude-opus-5-5", nope: "claude-haiku-5-5", polish: 7 })).toEqual({ extract: "claude-haiku-5-5" });
    expect(prefsFromHeader('{"followup":"claude-haiku-5-5","document":"gpt-6"}')).toEqual({ followup: "claude-haiku-5-5" });
    expect(prefsFromHeader("not json")).toEqual({});
    expect(prefsFromHeader(null)).toEqual({});
    expect(prefsFromHeader(`{"x":"${"a".repeat(700)}"}`)).toEqual({});
  });
  it("falls back to the default when nothing is picked", () => {
    expect(pickModel("extract")).toBe("claude-sonnet-5-5");
  });
});
