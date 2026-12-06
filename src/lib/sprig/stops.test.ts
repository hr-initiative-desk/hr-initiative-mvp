import { describe, expect, it } from "vitest";
import { gapsLeft, judgeProposal, stopMode, waitCounts } from "./stops";
import type { Proposal } from "@/lib/extraction/postpass";
import { sprigDo } from "@/ui/copy/sprigDo";
import { speakable } from "@/lib/voice/script";

const card = (o: Partial<Proposal> = {}): Proposal => ({
  temp_id: "t1", title: "Send benefits enrollment reminder", detail: null, source_quote: "Priya will send the reminder by Friday",
  hr_function: "TR", owner: { name: "Priya Shah", status: "stated", evidence: "Priya will" }, due: { date: "2026-12-11", raw: "Friday", status: "stated" },
  sensitivity: { level: "standard", categories: [], reason: "" },
  rasci: { responsible: null, approve: null, consult: [], support: [], inform: [], basis: "inferred" }, flags: [], ...o,
} as Proposal);
const ok = { owner: "Priya Shah", due: "2026-12-11", filled: false, outside: false };

describe("a stop follows the AI help level", () => {
  it("does it at Auto, gets it ready at Fill in, walks at Suggest", () => {
    expect(stopMode("lineup")).toBe("do");
    expect(stopMode("fill")).toBe("confirm");
    expect(stopMode("suggest")).toBe("walk");
  });
});

describe("which proposals Sprig approves", () => {
  it("approves a routine, stated card at Auto", () => expect(judgeProposal("lineup", card(), ok)).toEqual({ go: true }));
  it("approves one whose owner or date the desk filled (a guess is medium, which Auto runs)", () => {
    expect(judgeProposal("lineup", card(), { ...ok, filled: true })).toEqual({ go: true });
  });
  it("never approves sealed work or work about one person", () => {
    expect(judgeProposal("lineup", card({ sensitivity: { level: "sealed", categories: ["medical"], reason: "" } as Proposal["sensitivity"] }), ok)).toEqual({ go: false, why: "sealed" });
    expect(judgeProposal("lineup", card({ sensitivity: { level: "standard", categories: ["performance"], reason: "" } as Proposal["sensitivity"] }), ok)).toEqual({ go: false, why: "person" });
  });
  it("leaves flagged, blank, ambiguous and other-app cards to the person", () => {
    expect(judgeProposal("lineup", card({ flags: ["quote_not_found"] }), ok)).toEqual({ go: false, why: "flagged" });
    expect(judgeProposal("lineup", card(), { ...ok, owner: "" })).toEqual({ go: false, why: "blank" });
    expect(judgeProposal("lineup", card({ owner: { name: "Priya Shah", status: "ambiguous", evidence: "" } } as Partial<Proposal>), ok)).toEqual({ go: false, why: "unclear" });
    expect(judgeProposal("lineup", card(), { ...ok, outside: true })).toEqual({ go: false, why: "outside" });
  });
  it("does not run a routine card where the level would not (Suggest), so only a person's own confirm lifts it", () => {
    expect(judgeProposal("suggest", card(), ok)).toEqual({ go: false, why: "level" });
  });
  it("counts why cards were left, in a steady order", () => {
    expect(waitCounts(["blank", "sealed", "blank", "person"])).toEqual([{ why: "sealed", n: 1 }, { why: "person", n: 1 }, { why: "blank", n: 2 }]);
  });
});

describe("the gaps left after the dates are filled", () => {
  it("counts open, shareable cards with no owner or a past date", () => {
    const list = [
      { ownerName: null, dueDate: "2026-12-10", status: "open", sealed: false },
      { ownerName: "Ana", dueDate: "2026-12-01", status: "in_progress", sealed: false },
      { ownerName: null, dueDate: null, status: "open", sealed: true },
      { ownerName: null, dueDate: null, status: "done", sealed: false },
    ];
    expect(gapsLeft(list, "2026-12-06")).toEqual({ noOwner: 1, late: 1 });
  });
});

describe("Sprig's working copy", () => {
  it("speaks nothing a person could take for a judgment, and every spoken line passes the voice net", () => {
    for (const line of sprigDo.spoken) expect(speakable(line).ok, line).toBe(true);
  });
});
