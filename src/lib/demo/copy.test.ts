// The Settings demo panel's numbers must match what loading the demo makes (counts shown everywhere agree with lists).
import { describe, expect, it } from "vitest";
import { copy } from "@/ui/copy";
import { DEMO_MEETINGS, DEMO_PROFILES } from "./script";
import { demoProposals } from "./load";

describe("demo panel numbers", () => {
  it("match the script", () => {
    const steps = DEMO_MEETINGS.flatMap((m) => m.plan);
    const cards = steps.filter((s) => s.to !== "review").length;
    const waiting = steps.length - cards;
    const sealed = DEMO_MEETINGS.flatMap((m) => demoProposals(m).filter((p) => p.sensitivity.level === "sealed" && m.plan.some((s) => s.temp_id === p.temp_id && s.to !== "review"))).length;
    const people = new Set(DEMO_MEETINGS.flatMap((m) => demoProposals(m).flatMap((p) => [p.owner.name, p.rasci.responsible, p.rasci.approve, ...p.rasci.consult, ...p.rasci.support, ...p.rasci.inform]).filter(Boolean))).size;
    expect(copy.settings.demoInside).toEqual([`${DEMO_MEETINGS.length} projects`, `${cards} cards on the board`, `${sealed} sealed cards`, `${waiting} proposals to review`, `${people} fictional people`]);
    expect(people).toBeLessThanOrEqual(DEMO_PROFILES.length);
  });
});
