import { describe, expect, it } from "vitest";
import { DEFAULT_LEVEL, toLevel } from "./level";
import { gate } from "./risk";
import { agentic } from "@/ui/copy/agentic";
import { guide } from "@/ui/copy/guide";
import { copy } from "@/ui/copy";
import { handoff } from "@/ui/copy/handoff";
import { sprig } from "@/ui/copy/sprig";
import { GUIDE_TASKS } from "@/lib/guide/tasks";
import { daySteps } from "@/lib/guide/day";

// Mo's intent for the AI help dial (2026-12-06): Suggest, nothing happens without the person; Fill in, the desk fills
// blank owners and dates and the person approves each card; Auto (renamed from Line up), low and medium risk lands by
// itself after a hold with Stop, and high and critical always wait.
describe("the saved AI help level (Line up renamed Auto)", () => {
  it("reads the stored lineup value as Auto, so nobody resets", () => {
    expect(toLevel("lineup")).toBe("lineup");
    expect(agentic.levels[toLevel("lineup")!].name).toBe("Auto");
  });
  it("reads auto and old spellings as the same stop", () => {
    for (const v of ["auto", "Auto", "AUTO", "line up", "Line up", "line_up", "line-up"]) expect(toLevel(v)).toBe("lineup");
    expect(toLevel("fill")).toBe("fill");
    expect(toLevel("Fill in")).toBe("fill");
    expect(toLevel("suggest")).toBe("suggest");
  });
  it("leaves junk to the default", () => {
    for (const v of [null, undefined, "", "max", 3, {}]) expect(toLevel(v)).toBeNull();
    expect(DEFAULT_LEVEL).toBe("fill");
  });
  it("no level shown on screen is still called Line up", () => {
    expect(Object.values(agentic.levels).map((l) => l.name)).toEqual(["Suggest", "Fill in", "Auto"]);
    const all = JSON.stringify({ agentic, guide, tour: copy.tour, agent: copy.agent, handoff, sprig });
    expect(all).not.toMatch(/Line up/);
  });
});

describe("what each level does, by the heat map gate", () => {
  it("Suggest runs nothing by itself", () => {
    for (const b of ["minimal", "low", "medium", "high", "critical"] as const) expect(gate("suggest", b)).not.toBe("auto");
  });
  it("Fill in runs only the fills", () => {
    expect(gate("fill", "minimal")).toBe("auto");
    for (const b of ["low", "medium", "high", "critical"] as const) expect(gate("fill", b)).not.toBe("auto");
  });
  it("Auto runs low and medium, never high or critical", () => {
    for (const b of ["minimal", "low", "medium"] as const) expect(gate("lineup", b)).toBe("auto");
    for (const b of ["high", "critical"] as const) expect(gate("lineup", b)).not.toBe("auto");
  });
});

describe("the walk's words follow the level", () => {
  const steps = [...Object.values(GUIDE_TASKS).flatMap((t) => t.steps), ...daySteps([{ kind: "yes", id: null, n: 2 }, { kind: "late", id: "c1", n: 1 }])];
  it("every step Sprig can press at Auto has Auto words that do not ask the person to press", () => {
    const pressable = steps.filter((s) => s.kind === "yours" && s.after !== "sealed");
    expect(pressable.length).toBeGreaterThan(0);
    for (const s of pressable) {
      expect(s.sayAuto, s.key).toBeTruthy();
      expect(s.sayAuto!, s.key).toMatch(/Auto/);
      expect(s.sayAuto!, s.key).not.toMatch(/^(Press|Your turn)|\bPress (Read|Approve)\b|Move it forward with/);
    }
  });
  it("sealing has no Auto words: it always waits", () => {
    for (const s of steps.filter((x) => x.after === "sealed")) expect(s.sayAuto).toBeUndefined();
  });
  it("only Auto lines talk about Auto pressing for you", () => {
    expect(guide.auto.stopped).not.toMatch(/At Auto I would/);
    expect(guide.auto.paused).toMatch(/Play/);
    expect(guide.day.hello(2)).not.toMatch(/clicking|Auto/);
  });
  it("the Tour's dial stop has an Auto version, and no stop tells you to switch to Auto", () => {
    expect(copy.tour.steps.dial.bAuto).toMatch(/right now it's on Auto/);
    expect(copy.tour.steps.yes.b).not.toMatch(/set AI help to Auto/);
    expect(copy.tour.steps.dial.b).not.toMatch(/ready for your yes/);
  });
  it("Sprig's approve line at Auto says what Intake will do", () => {
    expect(sprig.line.approve(2, true)).toMatch(/At Auto/);
    expect(sprig.line.approve(2)).toMatch(/your yes/);
  });
});
