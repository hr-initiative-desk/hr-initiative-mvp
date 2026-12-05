// Spend control: who may use which model. Written before the code and watched to fail.
import { describe, it, expect } from "vitest";
import { availableReaders, pickReader } from "@/lib/ai/select";

const both = { ANTHROPIC_API_KEY: "a", OPENAI_API_KEY: "o", OPENAI_MODEL: "m" };

describe("availableReaders", () => {
  it("lists only readers whose keys are set; OpenAI also needs a model name", () => {
    expect(availableReaders({})).toEqual([]);
    expect(availableReaders({ ANTHROPIC_API_KEY: "a" })).toEqual(["claude"]);
    expect(availableReaders({ OPENAI_API_KEY: "o" })).toEqual([]);
    expect(availableReaders(both)).toEqual(["claude", "openai"]);
  });
  it("lists nothing when the built-in reader is forced", () => {
    expect(availableReaders({ ...both, AI_PROVIDER: "local" })).toEqual([]);
  });
});

describe("pickReader", () => {
  it("uses the built-in reader when no key is set", () => {
    expect(pickReader({ signedIn: true, env: {} })).toBe("local");
    expect(pickReader({ signedIn: false, env: {} })).toBe("local");
  });
  it("gives guests Claude by default and never OpenAI, even if they ask", () => {
    expect(pickReader({ signedIn: false, env: both })).toBe("claude");
    expect(pickReader({ signedIn: false, requested: "openai", env: both })).toBe("claude");
  });
  it("lets a signed-in user pick OpenAI when it is set up", () => {
    expect(pickReader({ signedIn: true, requested: "openai", env: both })).toBe("openai");
    expect(pickReader({ signedIn: true, requested: "claude", env: both })).toBe("claude");
    expect(pickReader({ signedIn: true, env: both })).toBe("claude");
  });
  it("falls back to Claude when OpenAI is requested but not set up", () => {
    expect(pickReader({ signedIn: true, requested: "openai", env: { ANTHROPIC_API_KEY: "a", OPENAI_API_KEY: "o" } })).toBe("claude");
  });
  it("gives guests OpenAI when it is the only paid reader set up, so judges still see real AI", () => {
    expect(pickReader({ signedIn: false, env: { OPENAI_API_KEY: "o", OPENAI_MODEL: "m" } })).toBe("openai");
    expect(pickReader({ signedIn: false, requested: "claude", env: { OPENAI_API_KEY: "o", OPENAI_MODEL: "m" } })).toBe("openai");
    expect(pickReader({ signedIn: true, env: { OPENAI_API_KEY: "o", OPENAI_MODEL: "m" } })).toBe("openai");
  });
  it("AI_PROVIDER=local overrides everything", () => {
    expect(pickReader({ signedIn: true, requested: "openai", env: { ...both, AI_PROVIDER: "local" } })).toBe("local");
  });
});

describe("choosing the built-in reader", () => {
  it("anyone may ask for the free built-in reader", () => {
    expect(pickReader({ signedIn: false, requested: "local", env: both })).toBe("local");
    expect(pickReader({ signedIn: true, requested: "local", env: both })).toBe("local");
  });
});
