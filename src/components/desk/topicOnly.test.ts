import { describe, it, expect } from "vitest";
import { nameLike, topicOnly } from "@/lib/sensitivity/topicOnly";
import { proposal } from "@/lib/data/contract";

const sealed = (title: string, over: Parameters<typeof proposal>[0] = {}) => proposal({
  title, source_quote: title, owner: { name: "Dana", status: "stated", evidence: "Dana" },
  rasci: { responsible: "Dana", approve: null, consult: [], support: [], inform: [], basis: "stated" },
  sensitivity: { level: "sealed", categories: ["medical"], reason: "x" }, flags: ["sealed_by_net"], ...over,
});

describe("topic-only seals", () => {
  it("offers approve as shared for a general topic done by the owner", () => {
    expect(topicOnly(sealed("Dana will send the harassment prevention training slides to all managers by Dec 12."))).toBe(true);
    expect(topicOnly(sealed("Book the room for the ADA accommodations workshop on Friday."))).toBe(true);
  });
  it("keeps it sealed when anyone else is named, or when edits name someone", () => {
    expect(topicOnly(sealed("Approve the merit raise for Ana."))).toBe(false);
    expect(topicOnly(sealed("Ana's raise starts in January."))).toBe(false);
    expect(topicOnly(sealed("Dana will log Kim's accommodation request."))).toBe(false);
    expect(topicOnly(sealed("Dana will send the training slides."), { title: "Dana will send Kim the training slides." })).toBe(false);
    expect(topicOnly(sealed("Dana will send the training slides."), { ownerName: "Lee" })).toBe(false);
  });
  it("never applies to a model seal, a review meeting, a missing quote or one person", () => {
    const t = "Send the training slides.";
    expect(topicOnly(sealed(t, { sensitivity: { level: "sealed", categories: ["individual_employee", "medical"], reason: "x" } }))).toBe(false);
    expect(topicOnly(sealed(t, { flags: [] }))).toBe(false);
    expect(topicOnly(sealed(t, { flags: ["sealed_by_net", "review_meeting"] }))).toBe(false);
    expect(topicOnly(sealed(t, { flags: ["sealed_by_net", "quote_not_found"] }))).toBe(false);
    expect(topicOnly(proposal())).toBe(false);
  });
  it("finds name-like words, skipping sentence starts that are not people", () => {
    expect(nameLike("Approve the raise for Ana on Monday.")).toEqual(["Ana"]);
    expect(nameLike("Dana will send it. Book the room.")).toEqual(["Dana"]);
  });
});

describe("name-like words across lines", () => {
  it("treats a new line as a sentence start", () => {
    expect(nameLike("Send slides by Dec 12\nHarassment prevention training for managers.")).toEqual([]);
  });
});
