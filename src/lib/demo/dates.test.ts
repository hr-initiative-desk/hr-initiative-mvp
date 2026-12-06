// Demo dates follow the load day (Mo, Dec 6): a fresh demo desk never opens buried in overdue work or follow-ups.
import { describe, expect, it } from "vitest";
import { createLocalRepo } from "@/lib/data/local";
import { pickFollowups } from "@/lib/followups/rules";
import { DEMO_ANCHOR, demoGoalsFor, demoMeetingsFor, demoOffset, shiftText } from "./dates";
import { DEMO_GOALS, DEMO_MEETINGS } from "./script";
import { demoProposals, loadDemo } from "./load";
import { ME } from "./suite";

const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

describe("demo dates", () => {
  it("moves ISO and short dates by whole days, across months and years", () => {
    expect(demoOffset(DEMO_ANCHOR)).toBe(0);
    expect(shiftText("by Dec 8 (2026-12-08)", 0)).toBe("by Dec 8 (2026-12-08)");
    expect(shiftText("by Dec 8 (2026-12-08)", 30)).toBe("by Jan 7 (2027-01-07)");
    expect(shiftText("on Nov 30, then Dec 1", -3)).toBe("on Nov 27, then Nov 28");
    // Names and other words are left alone.
    expect(shiftText("Open enrollment 2027, Q1, January starts", 40)).toBe("Open enrollment 2027, Q1, January starts");
  });

  it("keeps keys and temp ids, and every shifted meeting still passes the real post-pass", () => {
    for (const today of ["2026-12-06", "2027-01-19", "2027-03-02"]) {
      const ms = demoMeetingsFor(DEMO_MEETINGS, today);
      expect(ms.map((m) => m.key)).toEqual(DEMO_MEETINGS.map((m) => m.key));
      for (const m of ms) {
        const ps = demoProposals(m);
        expect(ps.map((p) => p.temp_id)).toEqual(m.extraction.items.map((i) => i.temp_id));
        for (const p of ps) expect(p.flags.filter((f) => f !== "sealed_by_net"), `${today} ${m.key} ${p.temp_id}`).toEqual([]);
      }
      expect(demoGoalsFor(DEMO_GOALS, today).every((g) => days(today, g.date) >= 14)).toBe(true);
    }
  });

  it("whatever day it loads: nothing open is late, and only two cards are due within three days", async () => {
    for (const today of ["2026-12-06", "2026-12-25", "2027-02-14"]) {
      const repo = createLocalRepo();
      const w = await repo.createWorkspace(ME, "Demo");
      await loadDemo(repo, ME, w.id, undefined, today);
      const items = await repo.listItems(ME, w.id);
      const live = items.filter((i) => i.status !== "done" && i.dueDate);
      expect(live.filter((i) => i.dueDate! < today), today).toEqual([]);
      expect(live.filter((i) => days(today, i.dueDate!) <= 3).map((i) => i.title).sort(), today)
        .toEqual(["Write the dependent eligibility policy", "Write the interview process SOP for the Q1 support roles"]);
      const follow = pickFollowups(items, today);
      expect(follow.list.length, today).toBeLessThanOrEqual(2);
    }
  });
});
