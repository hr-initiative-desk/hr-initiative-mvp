import { describe, expect, it } from "vitest";
import { routeTeam, teamMembers, teamOf } from "./teams";
import type { Profile } from "./profiles";

const P = (name: string, title: string | null, areas: string[] = [], lead = false): Profile => ({ name, title, areas, startDate: null, ...(lead ? { lead: true } : {}) });

describe("teamOf", () => {
  it("names a team from how people say it", () => {
    expect(teamOf("payroll")).toBe("Payroll");
    expect(teamOf("the Payroll team")).toBe("Payroll");
    expect(teamOf("HR team")).toBe("HR");
    expect(teamOf("IT")).toBe("IT");expect(teamOf("the IT team")).toBe("IT");
    expect(teamOf("our legal team")).toBe("Legal");
  });
  it("is null for people, tools and vague groups", () => {
    for (const n of ["It", "it", "Nia Brooks", "Claude", "Slack", "everyone", "the team", "we", "", null, undefined]) expect(teamOf(n as string)).toBeNull();
  });
});

describe("routeTeam", () => {
  const nia = P("Nia Brooks", "Payroll lead", ["PY"]);
  const sam = P("Sam Ortiz", "Payroll analyst", ["PY"]);
  const ana = P("Ana Ruiz", "Recruiter", ["TA"]);
  it("finds people by title word or by the area the team maps to", () => {
    expect(teamMembers("Payroll", [nia, sam, ana]).map((p) => p.name)).toEqual(["Nia Brooks", "Sam Ortiz"]);
    expect(teamMembers("Payroll", [P("Kai Moss", null, ["PY"])]).map((p) => p.name)).toEqual(["Kai Moss"]);
  });
  it("suggests the one person marked lead, ignoring the word lead in a title", () => {
    expect(routeTeam("Payroll", [nia, P("Sam Ortiz", "Payroll analyst", ["PY"], true), ana])).toEqual({ kind: "lead", team: "Payroll", name: "Sam Ortiz" });
  });
  it("suggests the only member when no lead is marked", () => {
    expect(routeTeam("Recruiting", [nia, ana])).toEqual({ kind: "member", team: "Recruiting", name: "Ana Ruiz" });
  });
  it("lists everyone and picks no one when several fit and none is lead (or two are)", () => {
    expect(routeTeam("Payroll", [nia, sam])).toEqual({ kind: "any", team: "Payroll", names: ["Nia Brooks", "Sam Ortiz"] });
    expect(routeTeam("Payroll", [P("Nia Brooks", null, ["PY"], true), P("Sam Ortiz", null, ["PY"], true)]).kind).toBe("any");
  });
  it("says so when no one on the desk belongs to the team", () => {
    expect(routeTeam("Legal", [nia, ana])).toEqual({ kind: "none", team: "Legal" });
  });
  it("never reads anything but title, areas and the lead mark", () => {
    const a = routeTeam("Payroll", [{ ...nia, startDate: "2010-01-01" }, { ...sam, startDate: "2025-01-01" }]);
    expect(a.kind).toBe("any");
  });
});
