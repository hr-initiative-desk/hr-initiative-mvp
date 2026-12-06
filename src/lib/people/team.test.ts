import { describe, it, expect } from "vitest";
import { teamRows } from "./team";
import type { Item } from "@/lib/data/types";
import type { Profile } from "./profiles";

const base: Item = { id: "x", workspaceId: "w", createdBy: "me", proposalId: null, title: "t", detail: null, status: "open", ownerName: null, dueDate: null, hrFunction: "TA", sealed: false, sourceQuote: "q", project: "P", roles: null };
const roles = (r: Partial<NonNullable<Item["roles"]>>) => ({ responsible: null, approve: null, consult: [], support: [], inform: [], ...r });
const akbari: Profile = { name: "Fakhruddin Akbari", title: "Head of Employee Experience", areas: [], startDate: null, userId: "user_akbari" };

describe("team rows on People", () => {
  // The Dec 6 bug: both cards are his (owner set on Intake), but the meeting's RASCI named no one, so People said "On no open cards".
  it("counts cards a person owns even when the meeting's RASCI named someone else or no one", () => {
    const rows = teamRows([akbari], [
      { ...base, id: "a", ownerName: "Fakhruddin Akbari", status: "open", roles: roles({ responsible: null }) },
      { ...base, id: "b", ownerName: "Fakhruddin Akbari", status: "in_progress", hrFunction: "EX", roles: roles({ responsible: "Code" }) },
    ]);
    expect(rows.find((r) => r.name === "Fakhruddin Akbari")!.cards).toBe(2);
    // The stale RASCI name is not a person on the team.
    expect(rows.map((r) => r.name)).toEqual(["Fakhruddin Akbari"]);
  });

  it("matches a profile to card owners by case, spacing and width, the same rule as Today's Yours", () => {
    const rows = teamRows([akbari], [
      { ...base, id: "a", ownerName: "fakhruddin  akbari" },
      { ...base, id: "b", ownerName: "FAKHRUDDIN AKBARI " },
      { ...base, id: "c", ownerName: "\uFF26akhruddin Akbari" },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0].cards).toBe(3);
  });

  it("never counts sealed or done cards, and never adds a name seen only on a sealed card", () => {
    const rows = teamRows([akbari], [
      { ...base, id: "a", ownerName: "Fakhruddin Akbari", sealed: true },
      { ...base, id: "b", ownerName: "Fakhruddin Akbari", status: "done" },
      { ...base, id: "c", ownerName: "Lee Sealed", sealed: true, roles: roles({ approve: "Pat Hidden", consult: ["Quinn Hidden"] }) },
    ]);
    expect(rows).toEqual([{ name: "Fakhruddin Akbari", profile: akbari, cards: 0 }]);
  });

  it("still counts a person named in another role and lists people with no profile", () => {
    const rows = teamRows([akbari], [{ ...base, id: "a", ownerName: "Dana Reyes", roles: roles({ approve: "Fakhruddin Akbari" }) }]);
    expect(rows.map((r) => [r.name, r.cards])).toEqual([["Dana Reyes", 1], ["Fakhruddin Akbari", 1]]);
  });
});
