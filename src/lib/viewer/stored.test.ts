import { describe, it, expect } from "vitest";
import { readWho, saveWho, WHO_KEY } from "@/lib/viewer/stored";

/** A tiny stand-in for sessionStorage. */
function fakeStorage(start: Record<string, string> = {}) {
  const m = new Map(Object.entries(start));
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => { m.set(k, v); },
    removeItem: (k: string) => { m.delete(k); },
    dump: () => Object.fromEntries(m),
  };
}

describe("the guest viewer choice survives a refresh", () => {
  it("reads back 'colleague' after it was saved, as on a refresh in the same tab", () => {
    const s = fakeStorage();
    saveWho(s, "colleague");
    expect(readWho(s)).toBe("colleague");
  });
  it("starts as 'you' on a first visit", () => {
    expect(readWho(fakeStorage())).toBe("you");
  });
  it("forgets the choice when switched back to 'you'", () => {
    const s = fakeStorage();
    saveWho(s, "colleague");
    saveWho(s, "you");
    expect(readWho(s)).toBe("you");
    expect(s.dump()).toEqual({});
  });
  it("treats anything unexpected as 'you'", () => {
    expect(readWho(fakeStorage({ [WHO_KEY]: "admin" }))).toBe("you");
    expect(readWho(fakeStorage({ [WHO_KEY]: "" }))).toBe("you");
  });
  it("works with no storage or blocked storage", () => {
    expect(readWho(undefined)).toBe("you");
    const blocked = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); }, removeItem: () => { throw new Error("blocked"); } };
    expect(readWho(blocked)).toBe("you");
    expect(() => saveWho(blocked, "colleague")).not.toThrow();
    expect(() => saveWho(undefined, "colleague")).not.toThrow();
  });
});
