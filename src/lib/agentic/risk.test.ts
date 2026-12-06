import { describe, expect, it } from "vitest";
import { ACTIONS, LEVEL_GATES, approveRisk, band, gate, type Action, type Band } from "./risk";
import { LEVELS } from "./level";
import type { Proposal } from "@/lib/extraction/postpass";

const card = (o: Partial<Proposal> = {}): Proposal => ({
  temp_id: "t1", title: "Send benefits enrollment reminder", detail: null, source_quote: "Priya will send the reminder by Friday",
  hr_function: "TR", owner: { name: "Priya Shah", status: "stated", evidence: "Priya will" }, due: { date: "2026-12-11", raw: "Friday", status: "stated" },
  sensitivity: { level: "standard", categories: [], reason: "" },
  rasci: { responsible: null, approve: null, consult: [], support: [], inform: [], basis: "inferred" }, flags: [], ...o,
} as Proposal);

describe("the approval heat map", () => {
  it("bands each known action as the docs say", () => {
    const want: Record<Action, Band> = {
      fillField: "minimal", draftFollowUp: "minimal",
      approveStatedCard: "low", agentStep: "low", approveFollowUp: "low",
      approveFilledCard: "medium", approveMany: "medium", approveEditedFollowUp: "medium", draftDocument: "medium",
      approvePersonCard: "high", approveDoubtfulCard: "high", connectApp: "high",
      approveSealedCard: "critical", shareSealed: "critical", sendMessage: "critical", scheduleBrief: "critical",
    };
    for (const [k, b] of Object.entries(want)) expect(band(ACTIONS[k as Action]), k).toBe(b);
  });

  it("lets the worst axis win, so one hot axis is never averaged away", () => {
    expect(band({ reach: 0, reversibility: 1, sensitivity: 3 })).toBe("critical");
    expect(band({ reach: 0, reversibility: 3, sensitivity: 1 })).toBe("high");
    expect(band({ reach: 3, reversibility: 1, sensitivity: 1 })).toBe("high");
    expect(band({ reach: 0, reversibility: 1, sensitivity: 1, guess: true })).toBe("medium");
    expect(band({ reach: 0, reversibility: 1, sensitivity: 1, doubt: true })).toBe("high");
  });

  it("lets the desk agent apply its steps by itself only at Line up", () => {
    const b = band(ACTIONS.agentStep);
    expect(gate("lineup", b)).toBe("auto");
    expect(gate("fill", b)).toBe("batch");
    expect(gate("suggest", b)).toBe("batch");
  });

  it("approves follow-up drafts by itself only at Line up, and never sends one", () => {
    for (const a of ["approveFollowUp", "approveEditedFollowUp", "draftDocument"] as const) {
      expect(gate("lineup", band(ACTIONS[a])), a).toBe("auto");
      expect(gate("fill", band(ACTIONS[a])), a).toBe("batch");
      expect(gate("suggest", band(ACTIONS[a])), a).toBe("batch");
    }
    expect(gate("lineup", band(ACTIONS.sendMessage))).toBe("one");
  });

  it("runs nothing by itself at Suggest", () => {
    for (const b of ["minimal", "low", "medium"] as const) expect(gate("suggest", b)).toBe("batch");
  });

  it("runs only proposal fills by itself at Fill in", () => {
    expect(gate("fill", "minimal")).toBe("auto");
    expect(gate("fill", "low")).toBe("batch");
  });

  it("runs routine and medium board work by itself at Line up, and asks only for high and critical", () => {
    expect(gate("lineup", "minimal")).toBe("auto");
    expect(gate("lineup", "low")).toBe("auto");
    expect(gate("lineup", "medium")).toBe("auto");
  });

  it("never runs high or critical work by itself at any level", () => {
    for (const l of LEVELS) for (const b of ["high", "critical"] as const) expect(gate(l, b)).toBe("one");
  });

  it("publishes one gate table per level for the dial and the docs", () => {
    expect(LEVEL_GATES.lineup).toEqual({ minimal: "auto", low: "auto", medium: "auto", high: "one", critical: "one" });
    expect(LEVEL_GATES.suggest.minimal).toBe("batch");
  });
});

describe("putting a proposal on the board", () => {
  const stated = { owner: "Priya Shah", due: "2026-12-11", filled: false };
  it("is low for a complete, stated, unflagged standard card", () => {
    expect(band(approveRisk(card(), stated))).toBe("low");
  });
  it("is medium when the desk filled the owner or date", () => {
    expect(band(approveRisk(card(), { ...stated, filled: true }))).toBe("medium");
  });
  it("is high when a field is still blank or the grounding pass flagged it", () => {
    expect(band(approveRisk(card(), { ...stated, due: "" }))).toBe("high");
    expect(band(approveRisk(card({ flags: ["owner_not_in_text"] } as Partial<Proposal>), stated))).toBe("high");
  });
  it("is medium when the desk filled a blank owner", () => {
    expect(band(approveRisk(card({ owner: { name: null, status: "missing", evidence: null } } as Partial<Proposal>), { ...stated, filled: true }))).toBe("medium");
  });
  it("is high when the owner or date was ambiguous in the notes", () => {
    expect(band(approveRisk(card({ owner: { name: "Priya Shah", status: "ambiguous", evidence: null } } as Partial<Proposal>), stated))).toBe("high");
    expect(band(approveRisk(card({ due: { date: "2026-12-11", raw: "end of month?", status: "ambiguous" } } as Partial<Proposal>), stated))).toBe("high");
    expect(band(approveRisk(card({ due: { date: "2026-12-11", raw: "next Friday", status: "relative_resolved" } } as Partial<Proposal>), stated))).toBe("low");
  });
  it("is high when another app brought the notes in", () => {
    expect(band(approveRisk(card(), { ...stated, outside: true }))).toBe("high");
  });
  it("is high when it is about one person, and critical when sealed", () => {
    expect(band(approveRisk(card({ sensitivity: { level: "standard", categories: ["leave"], reason: "" } } as Partial<Proposal>), stated))).toBe("high");
    expect(band(approveRisk(card({ sensitivity: { level: "sealed", categories: ["pay"], reason: "" } } as Partial<Proposal>), stated))).toBe("critical");
  });
});
