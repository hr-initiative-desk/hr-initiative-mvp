import { describe, expect, it } from "vitest";
import { z } from "zod";
import { Item } from "./schema";
import { handNotes, handProposal } from "./hand";

const Proposal = Item.extend({ flags: z.array(z.string()) }).strict();

describe("hand items", () => {
  it("passes the same schema as AI proposals", () => {
    expect(Proposal.safeParse(handProposal({ title: "Book the benefits fair room", ownerName: "Sam Rivera", dueDate: "2026-12-10" })).success).toBe(true);
  });
  it("keeps blanks blank", () => {
    const p = handProposal({ title: "Draft the FAQ" });
    expect(p.owner).toEqual({ name: null, status: "missing", evidence: null });
    expect(p.due.date).toBeNull();
  });
  it("drops a date that is not ISO", () => expect(handProposal({ title: "x", dueDate: "next Friday" }).due.date).toBeNull());
  it("seals sensitive text through the net", () => {
    const p = handProposal({ title: "Schedule the FMLA paperwork review" });
    expect(p.sensitivity.level).toBe("sealed");
    expect(p.flags).toContain("sealed_by_net");
  });
  it("needs a title", () => expect(() => handProposal({ title: "   " })).toThrow());
  it("grounds owner and date in the saved notes", () => {
    const n = handNotes({ title: "Draft the FAQ", ownerName: "Dana Okafor", dueDate: "2026-12-09" });
    expect(n).toContain("Dana Okafor");
    expect(n).toContain("2026-12-09");
  });
  it("caps title length to the schema limit", () => expect(handProposal({ title: "a".repeat(200) }).title.length).toBe(90));
});
