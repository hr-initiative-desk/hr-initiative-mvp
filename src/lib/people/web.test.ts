import { describe, it, expect } from "vitest";
import { buildWeb } from "./web";
import type { Item } from "@/lib/data/types";

const base: Item = { id: "x", workspaceId: "w", createdBy: "me", proposalId: null, title: "t", detail: null, status: "open", ownerName: null, dueDate: null, hrFunction: "TR", sealed: false, sourceQuote: "q", project: "P", roles: null };
const roles = (r: Partial<NonNullable<Item["roles"]>>) => ({ responsible: null, approve: null, consult: [], support: [], inform: [], ...r });

describe("accountability web", () => {
  it("links each named person to each card by role, people sorted by name", () => {
    const w = buildWeb([
      { ...base, id: "a", title: "FAQ", ownerName: "Dana", roles: roles({ responsible: "Dana", approve: "Sam", consult: ["Priya"] }) },
      { ...base, id: "b", title: "Table", ownerName: "Priya", roles: null },
    ]);
    expect(w.people.map((p) => p.name)).toEqual(["Dana", "Priya", "Sam"]);
    expect(w.cards.map((c) => c.id)).toEqual(["a", "b"]);
    expect(w.links).toEqual([
      { person: "Dana", card: "a", role: "responsible" },
      { person: "Sam", card: "a", role: "approve" },
      { person: "Priya", card: "a", role: "consult" },
      { person: "Priya", card: "b", role: "responsible" },
    ]);
    expect(w.people.find((p) => p.name === "Priya")!.cards).toBe(2);
  });

  it("leaves out done cards and names a person once per card, strongest role first", () => {
    const w = buildWeb([
      { ...base, id: "a", ownerName: "Dana", roles: roles({ responsible: "Dana", inform: ["Dana"] }) },
      { ...base, id: "d", status: "done", ownerName: "Lee", roles: roles({ responsible: "Lee" }) },
    ]);
    expect(w.links).toEqual([{ person: "Dana", card: "a", role: "responsible" }]);
    expect(w.people.map((p) => p.name)).toEqual(["Dana"]);
  });

  it("treats spacing and case variants of a name as one person", () => {
    const w = buildWeb([
      { ...base, id: "a", ownerName: "Dana Reyes" },
      { ...base, id: "b", ownerName: "dana  reyes" },
    ]);
    expect(w.people).toEqual([{ name: "Dana Reyes", cards: 2 }]);
  });

  it("names the card's owner as responsible, not a stale RASCI guess from the meeting", () => {
    const w = buildWeb([
      { ...base, id: "a", ownerName: "Fakhruddin Akbari", roles: roles({ responsible: null }) },
      { ...base, id: "b", ownerName: "Fakhruddin Akbari", status: "in_progress", roles: roles({ responsible: "Code" }) },
    ]);
    expect(w.people).toEqual([{ name: "Fakhruddin Akbari", cards: 2 }]);
    expect(w.links.every((l) => l.role === "responsible")).toBe(true);
  });

  it("falls back to the RASCI responsible only when a card has no owner", () => {
    const w = buildWeb([{ ...base, id: "a", ownerName: null, roles: roles({ responsible: "Dana" }) }]);
    expect(w.links).toEqual([{ person: "Dana", card: "a", role: "responsible" }]);
  });

  it("carries no score, rating or rank of anyone", () => {
    const w = buildWeb([{ ...base, id: "a", roles: roles({ responsible: "Dana" }) }]);
    expect(JSON.stringify(w).toLowerCase()).not.toMatch(/score|rating|rank|load/);
  });
});
