import { describe, expect, it } from "vitest";
import { cleanProfile, cleanProfiles, initials, profileFor, tenure, tintOf, upsertProfile } from "./profiles";

describe("profiles", () => {
  it("cleans a profile and drops what cannot be used", () => {
    expect(cleanProfile({ name: "  Dana   Reyes ", title: "Benefits <b>partner</b>", areas: ["tr", "TR", "Wellbeing week", "", "x".repeat(50)], startDate: "2021-02-30" }))
      .toEqual({ name: "Dana Reyes", title: "Benefits bpartner/b", areas: ["TR", "Wellbeing week"], startDate: null });
    expect(cleanProfile({ name: "   " })).toBeNull();
    expect(cleanProfile({ name: "Ann", areas: ["ON"], startDate: "2024-02-29", userId: "user_1" })).toEqual({ name: "Ann", title: null, areas: ["ON"], startDate: "2024-02-29", userId: "user_1" });
  });
  it("keeps one profile per name, the later one winning, sorted", () => {
    const list = cleanProfiles([{ name: "Zed" }, { name: "ann", title: "Old" }, { name: "Ann", title: "New" }]);
    expect(list.map((p) => [p.name, p.title])).toEqual([["Ann", "New"], ["Zed", null]]);
    expect(upsertProfile(list, { name: "ANN", title: "Newer", areas: [], startDate: null }).map((p) => p.title)).toEqual(["Newer", null]);
    expect(profileFor(list, " ann ")?.title).toBe("New");
  });
  it("works out initials, tint and tenure", () => {
    expect(initials("Ada Lovelace Byron")).toBe("AB");
    expect(initials("Madonna")).toBe("M");
    expect(tintOf("Dana Reyes")).toBe(tintOf("dana reyes"));
    expect(tenure("2021-08-16", "2026-12-05")).toEqual({ years: 5, months: 3 });
    expect(tenure("2026-11-20", "2026-12-05")).toEqual({ years: 0, months: 0 });
    expect(tenure("2027-01-01", "2026-12-05")).toBeNull();
    expect(tenure(null, "2026-12-05")).toBeNull();
  });
});

describe("team lead mark (R26)", () => {
  it("keeps lead only when it is exactly true, and leaves it out otherwise", () => {
    expect(cleanProfile({ name: "Nia Brooks", title: null, areas: [], startDate: null, lead: true })).toMatchObject({ lead: true });
    expect(cleanProfile({ name: "Nia Brooks", title: null, areas: [], startDate: null, lead: false })).not.toHaveProperty("lead");
    expect(cleanProfile({ name: "Nia Brooks", title: null, areas: [], startDate: null, lead: "yes" as unknown as boolean })).not.toHaveProperty("lead");
  });
});
