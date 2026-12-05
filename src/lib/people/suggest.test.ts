import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { suggestOwner } from "./suggest";
import { cleanProfiles, type Profile } from "./profiles";

// The fixtures are a Markdown file HR reviewers can edit (evals/fixtures/owner-suggestions.md).
const md = readFileSync(resolve(process.cwd(), "evals/fixtures/owner-suggestions.md"), "utf8");
const table = (heading: string) => {
  const part = md.split(`## ${heading}`)[1].split("\n## ")[0];
  return part.split("\n").filter((l) => l.startsWith("|")).slice(2).map((l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim()));
};
const profiles: Profile[] = cleanProfiles(table("Profiles").map(([name, title, areas, start]) => ({ name, title, areas: areas ? areas.split(",").map((a) => a.trim()) : [], startDate: start || null })));
const cases = table("Cases").map(([n, card, area, owner, expected, why]) => ({ n, card, area, owner: owner || null, expected, why }));

describe("owner suggestion fixtures", () => {
  it("reads every profile and case", () => {
    expect(profiles).toHaveLength(9);
    expect(cases.length).toBeGreaterThanOrEqual(10);
  });
  it.each(cases)("case $n: $card -> $expected ($why)", ({ card, area, owner, expected }) => {
    const s = suggestOwner({ title: card, hrFunction: area, ownerName: owner }, profiles);
    if (expected === "none") expect(s).toBeNull();
    else if (expected.startsWith("tie:")) expect(s).toEqual({ kind: "tie", names: expected.slice(4).split(",").map((x) => x.trim()), area });
    else { expect(s?.kind).toBe("pick"); expect(s && s.kind === "pick" ? s.name : null).toBe(expected); }
  });
});

describe("suggestOwner rules", () => {
  it("never suggests when the desk has no profiles", () => {
    expect(suggestOwner({ title: "Order laptops", hrFunction: "ON" }, [])).toBeNull();
  });
  it("does not read anything but the role: two area owners with different start dates still tie", () => {
    const ps = cleanProfiles([{ name: "A One", title: null, areas: ["ER"], startDate: "2001-01-01" }, { name: "B Two", title: null, areas: ["ER"], startDate: "2025-01-01" }]);
    expect(suggestOwner({ title: "Draft the policy", hrFunction: "ER" }, ps)).toEqual({ kind: "tie", names: ["A One", "B Two"], area: "ER" });
  });
  it("ignores generic title words like lead, partner and people", () => {
    const ps = cleanProfiles([{ name: "Sam Okafor", title: "Head of People partner lead", areas: [], startDate: null }]);
    expect(suggestOwner({ title: "People team partner lead sync", hrFunction: "Other" }, ps)).toBeNull();
  });
  it("matches whole title words, not fragments", () => {
    const ps = cleanProfiles([{ name: "Ann Lee", title: "Payroll specialist", areas: [], startDate: null }]);
    expect(suggestOwner({ title: "Pay the vendor", hrFunction: "Other" }, ps)).toBeNull();
    expect(suggestOwner({ title: "Fix the payroll run", hrFunction: "Other" }, ps)).toMatchObject({ kind: "pick", name: "Ann Lee", because: "title", word: "payroll" });
  });
  it("treats a blank owner as no owner", () => {
    expect(suggestOwner({ title: "Order laptops", hrFunction: "ON", ownerName: "  " }, profiles)).toMatchObject({ name: "Jordan Kim", because: "area" });
  });
});
