// Room controls: what the mic and dictation buttons mean in every combination. Written before controls.ts and watched to fail.
import { describe, it, expect } from "vitest";
import { dictationState, shouldListen } from "@/lib/room/controls";

describe("shouldListen", () => {
  it("listens only when dictation is wanted and the mic is not muted", () => {
    expect(shouldListen({ want: true, muted: false })).toBe(true);
    expect(shouldListen({ want: true, muted: true })).toBe(false);
    expect(shouldListen({ want: false, muted: false })).toBe(false);
    expect(shouldListen({ want: false, muted: true })).toBe(false);
  });
});

describe("dictationState", () => {
  it("is on, paused while muted, or off", () => {
    expect(dictationState({ want: true, muted: false })).toBe("on");
    expect(dictationState({ want: true, muted: true })).toBe("paused");
    expect(dictationState({ want: false, muted: true })).toBe("off");
    expect(dictationState({ want: false, muted: false })).toBe("off");
  });
});
