import { describe, expect, it } from "vitest";
import { withDemoTitles, isDemoFill } from "./titles";
import { DEMO_MEETINGS, DEMO_PROFILES } from "./script";
import { demoProposals } from "./load";
import { suggestOwner } from "@/lib/people/suggest";
import type { Profile } from "@/lib/people/profiles";

const real: Profile = { name: "Fakhruddin Akbari", title: "Head of Employee Experience", areas: [], startDate: null };

describe("demo titles", () => {
  it("gives every demo person on the desk a title and areas, and nobody else", () => {
    const out = withDemoTitles([real, { name: "Ricky Garrard", title: null, areas: [], startDate: null }], ["Dana Reyes", "Jordan Kim", "Someone Real"]);
    expect(out.find((p) => p.name === "Dana Reyes")).toMatchObject({ title: "Benefits partner", areas: ["TR"] });
    expect(out.find((p) => p.name === "Jordan Kim")).toMatchObject({ title: "Onboarding coordinator", areas: ["ON"] });
    // With two demo names it is not yet a demo desk: no one else is added.
    expect(out.some((p) => p.name === "Sam Okafor")).toBe(false);
    // Three or more: the whole fictional team joins, including Noor, who no meeting names.
    expect(withDemoTitles([], ["Dana Reyes", "Jordan Kim", "Sam Okafor"]).map((p) => p.name)).toEqual(DEMO_PROFILES.map((p) => p.name).sort((a, b) => a.localeCompare(b)));
    // Real people keep exactly what the desk says, even when blank.
    expect(out.find((p) => p.name === "Fakhruddin Akbari")).toEqual(real);
    expect(out.find((p) => p.name === "Ricky Garrard")?.title).toBeNull();
    expect(out.some((p) => p.name === "Someone Real")).toBe(false);
    // Demo people not on the desk are not added.
    expect(out.some((p) => p.name === "Maya Chen")).toBe(false);
  });

  it("never overwrites a title or area someone set, and fills a bare claimed profile keeping its link", () => {
    const out = withDemoTitles([
      { name: "Dana Reyes", title: "Total rewards lead", areas: [], startDate: null },
      { name: "Priya Shah", title: null, areas: ["PY", "TR"], startDate: null },
      { name: "Jordan Kim", title: null, areas: [], startDate: null, userId: "user_1" },
    ], []);
    expect(out.find((p) => p.name === "Dana Reyes")?.title).toBe("Total rewards lead");
    expect(out.find((p) => p.name === "Priya Shah")).toMatchObject({ title: null, areas: ["PY", "TR"] });
    expect(out.find((p) => p.name === "Jordan Kim")).toMatchObject({ title: "Onboarding coordinator", areas: ["ON"], userId: "user_1" });
  });

  it("is deterministic and leaves an untouched list as it was", () => {
    const names = ["Elena Park", "Ravi Patel"];
    expect(withDemoTitles([], names)).toEqual(withDemoTitles([], [...names].reverse()));
    expect(withDemoTitles([real], [])).toEqual([real]);
  });

  it("marks filled profiles so the page can say where a title came from", () => {
    const out = withDemoTitles([real], ["Dana Reyes"]);
    expect(isDemoFill([real], out.find((p) => p.name === "Dana Reyes")!)).toBe(true);
    expect(isDemoFill([real], real)).toBe(false);
  });

  it("with only the filled titles, every unowned demo card gets a sensible suggestion", () => {
    const named = DEMO_MEETINGS.flatMap((m) => demoProposals(m)).flatMap((p) => [p.owner.name, p.rasci.responsible, ...p.rasci.consult]);
    const profiles = withDemoTitles([real], named);
    const got = Object.fromEntries(DEMO_MEETINGS.flatMap((m) => demoProposals(m)).filter((p) => !p.owner.name).map((p) => {
      const s = suggestOwner({ title: p.title, detail: p.detail, sourceQuote: p.source_quote, hrFunction: p.hr_function }, profiles);
      return [p.temp_id, s?.kind === "pick" ? s.name : null];
    }));
    expect(got).toEqual({ laptops: "Jordan Kim", cutover: "Priya Shah", training: "Noor Haddad", publish: "Noor Haddad" });
    expect(DEMO_PROFILES.every((p) => p.title && p.areas.length)).toBe(true);
  });
});
