import { describe, expect, it } from "vitest";
import { attentionOn, showPromo } from "./promo";

const base = { mode: "guest", dismissed: false, dismissedThisSession: false, demoParam: false } as const;

describe("showPromo", () => {
  it("shows for a fresh guest and a fresh signed-in person", () => {
    expect(showPromo(base)).toBe(true);
    expect(showPromo({ ...base, mode: "live" })).toBe(true);
  });
  it("waits while the desk is loading or joining", () => {
    expect(showPromo({ ...base, mode: "loading" })).toBe(false);
    expect(showPromo({ ...base, mode: "joining" })).toBe(false);
  });
  it("stays hidden once dismissed in this browser", () => {
    expect(showPromo({ ...base, dismissed: true })).toBe(false);
    expect(showPromo({ ...base, mode: "live", dismissed: true })).toBe(false);
  });
  it("comes back for a guest on ?demo=1 in a fresh session, even after an old dismissal", () => {
    expect(showPromo({ ...base, dismissed: true, demoParam: true })).toBe(true);
  });
  it("a dismissal in this session hides it even on ?demo=1", () => {
    expect(showPromo({ ...base, dismissed: true, dismissedThisSession: true, demoParam: true })).toBe(false);
  });
  it("?demo=1 does not bring it back for a signed-in person", () => {
    expect(showPromo({ ...base, mode: "live", dismissed: true, demoParam: true })).toBe(false);
  });
});

describe("attentionOn", () => {
  it("is on until seen", () => {
    expect(attentionOn("guest", false, false)).toBe(true);
    expect(attentionOn("guest", true, false)).toBe(false);
  });
  it("comes back for a guest on ?demo=1", () => {
    expect(attentionOn("guest", true, true)).toBe(true);
    expect(attentionOn("live", true, true)).toBe(false);
  });
  it("is off while loading", () => { expect(attentionOn("loading", false, false)).toBe(false); });
});
