import { describe, expect, it } from "vitest";
import { welcome } from "@/ui/copy/welcome";
import { LEVELS, LINE_LAST, LINE_MS, START, approve, counts, land, lineClass, press, sprigLine, startsHold, stop, turn, type Play, type Which } from "./play";

describe("the playable desk on /welcome", () => {
  it("lets only the routine card start landing by itself, and only at Auto", () => {
    for (const level of LEVELS) {
      for (const which of ["routine", "blank", "sealed"] as Which[]) {
        const after = press(START, which, level)[which];
        expect(after).toBe(which === "routine" && level === "auto" ? "holding" : "proposed");
      }
    }
  });

  it("never lands blank or sealed work when the hold runs out", () => {
    let p: Play = START;
    for (const which of ["routine", "blank", "sealed"] as Which[]) p = press(p, which, "auto");
    p = land(p);
    expect(p).toEqual({ routine: "approved", blank: "proposed", sealed: "proposed" });
  });

  it("Stop puts the held card back to waiting, and a late land does nothing", () => {
    const stopped = stop(press(START, "routine", "auto"));
    expect(stopped.routine).toBe("proposed");
    expect(land(stopped).routine).toBe("proposed");
  });

  it("cancels the hold when the dial leaves Auto, and leaves it alone when it stays", () => {
    const held = press(START, "routine", "auto");
    expect(turn(held, "suggest").routine).toBe("proposed");
    expect(turn(held, "fill").routine).toBe("proposed");
    expect(turn(held, "auto")).toBe(held);
    expect(land(turn(held, "suggest")).routine).toBe("proposed");
  });

  it("starts the countdown only for a press that starts a hold", () => {
    expect(startsHold(START, "routine", "auto")).toBe(true);
    expect(startsHold(START, "routine", "fill")).toBe(false);
    expect(startsHold(START, "blank", "auto")).toBe(false);
    expect(startsHold(press(START, "routine", "auto"), "routine", "auto")).toBe(false);
  });

  it("lets a person approve during the hold, and counts a held card as waiting", () => {
    const held = press(START, "routine", "auto");
    expect(counts(held)).toEqual({ board: 0, waiting: 1, sealed: 0 });
    expect(approve(held, "routine").routine).toBe("approved");
  });

  it("ignores a second press and an approve on a card that is not there", () => {
    const once = press(START, "blank", "fill");
    expect(press(once, "blank", "auto")).toBe(once);
    expect(approve(START, "sealed")).toBe(START);
  });

  it("counts cards, and keeps an approved sealed card off the shared board", () => {
    let p = press(press(press(START, "routine", "suggest"), "blank", "suggest"), "sealed", "suggest");
    expect(counts(p)).toEqual({ board: 0, waiting: 3, sealed: 1 });
    p = approve(approve(approve(p, "routine"), "blank"), "sealed");
    expect(counts(p)).toEqual({ board: 2, waiting: 0, sealed: 1 });
  });

  it("has Sprig speak to the most pressing thing first", () => {
    expect(sprigLine(START, "auto")).toBe("start");
    const held = press(START, "routine", "auto");
    expect(sprigLine(press(held, "sealed", "auto"), "auto")).toBe("holding");
    expect(sprigLine(press(START, "sealed", "auto"), "auto")).toBe("sealed");
    expect(sprigLine(press(START, "blank", "fill"), "fill")).toBe("blank");
    expect(sprigLine(press(START, "routine", "suggest"), "suggest")).toBe("suggest");
    expect(sprigLine(press(START, "routine", "fill"), "fill")).toBe("filled");
    expect(sprigLine(approve(press(START, "routine", "fill"), "routine"), "fill")).toBe("done");
  });
});

describe("the looping line", () => {
  it("names the step and every step passed, and clamps out of range steps", () => {
    expect(lineClass(0)).toBe("wl-s0 wl-p0");
    expect(lineClass(2)).toBe("wl-s2 wl-p0 wl-p1 wl-p2");
    expect(lineClass(99).startsWith(`wl-s${LINE_LAST} `)).toBe(true);
    expect(lineClass(-4)).toBe("wl-s0 wl-p0");
  });

  it("has one name for every step", () => {
    expect(welcome.line.steps.length).toBe(LINE_MS.length);
  });
});
