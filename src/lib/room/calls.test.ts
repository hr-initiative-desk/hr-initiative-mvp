import { beforeEach, describe, expect, it } from "vitest";
import { addSampleCall, dismissCall, getCalls, putCalls, resetCalls, subscribeCalls } from "./calls";
import { BEATS, clock, sceneAt, startOf, totalMs } from "./walkthrough";

describe("room calls store", () => {
  beforeEach(() => resetCalls());

  it("keeps server and sample invites side by side, newest first", () => {
    putCalls([{ id: "s1", from: "Dana", at: 10 }], "server");
    addSampleCall("Elena", 20);
    expect(getCalls().map((c) => c.id)).toEqual([expect.stringMatching(/^sample-20-/), "s1"]);
    putCalls([], "server");
    expect(getCalls()).toHaveLength(1);
    addSampleCall("Elena", 30);
    expect(getCalls().filter((c) => c.sample)).toHaveLength(1);
  });

  it("a dismissed invite does not come back on the next poll", () => {
    putCalls([{ id: "s1", from: "Dana", at: 10 }], "server");
    dismissCall("s1");
    putCalls([{ id: "s1", from: "Dana", at: 10 }], "server");
    expect(getCalls()).toEqual([]);
  });

  it("does not wake listeners when nothing changed, and caps at five", () => {
    let n = 0;
    const off = subscribeCalls(() => n++);
    const list = Array.from({ length: 8 }, (_, i) => ({ id: `c${i}`, from: "X", at: i }));
    putCalls(list, "server");
    putCalls(list, "server");
    off();
    expect(n).toBe(1);
    expect(getCalls()).toHaveLength(5);
    expect(getCalls()[0].id).toBe("c7");
  });
});

describe("room walkthrough script", () => {
  it("starts empty and ends with both cards on the board and nobody in the room", () => {
    expect(sceneAt(-1).people).toEqual([]);
    const end = sceneAt(BEATS.length - 1);
    expect(end.cards.every((c) => c.state === "board")).toBe(true);
    expect(end.people).toEqual([]);
    expect(end.b.boardNew).toBe(true);
    expect(end.lines).toHaveLength(2);
  });

  it("the invite reaches the second screen before the second person joins", () => {
    const inv = BEATS.findIndex((_, i) => sceneAt(i).b.invite);
    const both = BEATS.findIndex((_, i) => sceneAt(i).people.length === 2);
    expect(inv).toBeGreaterThan(-1);
    expect(both).toBeGreaterThan(inv);
  });

  it("times add up and the clock reads m:ss", () => {
    expect(startOf(BEATS.length)).toBe(totalMs());
    expect(clock(44_000)).toBe("0:44");
    expect(clock(61_000)).toBe("1:01");
    expect(sceneAt(999)).toEqual(sceneAt(BEATS.length - 1));
  });

  it("no caption uses a dash", () => {
    const dashes = new RegExp(`[${String.fromCharCode(0x2013)}${String.fromCharCode(0x2014)}]`);
    for (const b of BEATS) expect(b.caption).not.toMatch(dashes);
  });
});

describe("sample lines on the desk", () => {
  it("names a sample teammate as a sample", async () => {
    const { toDeskNotes } = await import("./transcript");
    const notes = toDeskNotes([{ id: "1", who: "s", name: "Jordan Kim", text: "I will order laptops.", at: 0, mine: false, typed: true, sample: true }]);
    expect(notes).toBe("Jordan Kim (sample): I will order laptops.");
  });
});
