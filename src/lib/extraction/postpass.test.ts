import { describe, it, expect } from "vitest";
import { postPass } from "@/lib/extraction/postpass";
import type { ExtractionT, ItemT } from "@/lib/extraction/schema";

const NOTES = [
  "Open enrollment kickoff.",
  "Priya  Shah will send the benefits guide to managers by Friday.",
  "Dana to draft the FAQ.",
  "Marcus is on medical leave until January, so Lee covers his reports.",
].join("\n");

function item(over: Partial<ItemT> = {}): ItemT {
  return {
    temp_id: "i1",
    title: "Send benefits guide to managers",
    detail: null,
    source_quote: "Priya  Shah will send the benefits guide to managers by Friday.",
    hr_function: "TR",
    owner: { name: "Priya Shah", status: "stated", evidence: "Priya  Shah will send" },
    due: { date: null, raw: "by Friday", status: "relative_unresolved" },
    sensitivity: { level: "standard", categories: [], reason: "Team logistics only." },
    rasci: { responsible: "Priya Shah", approve: null, consult: [], support: [], inform: [], basis: "stated" },
    ...over,
  };
}

function extraction(items: ItemT[], dateStated: string | null = null): ExtractionT {
  return { schema_version: "1", meeting: { title: "Open enrollment kickoff", date_stated: dateStated }, items, warnings: [] };
}

function one(i: ItemT, ctx: Parameters<typeof postPass>[1] = { notes: NOTES }, dateStated: string | null = null) {
  const out = postPass(extraction([i], dateStated), ctx);
  expect(out).toHaveLength(1);
  return out[0];
}

describe("postPass: baseline", () => {
  it("returns one proposal per item with no flags for a clean, grounded item", () => {
    const p = one(item());
    expect(p.flags).toEqual([]);
    expect(p.owner.name).toBe("Priya Shah");
    expect(p.due.raw).toBe("by Friday");
    expect(p.sensitivity.level).toBe("standard");
  });

  it("returns an empty list for no items", () => {
    expect(postPass(extraction([]), { notes: NOTES })).toEqual([]);
  });
});

describe("postPass rule 1: grounding", () => {
  it("nulls an invented owner and flags owner_not_in_text", () => {
    const p = one(item({ owner: { name: "Jordan Blake", status: "stated", evidence: "Jordan Blake" } }));
    expect(p.owner.name).toBeNull();
    expect(p.owner.status).toBe("missing");
    expect(p.flags).toContain("owner_not_in_text");
  });

  it("matches owner case-insensitively", () => {
    const p = one(item({ owner: { name: "PRIYA SHAH", status: "stated", evidence: null } }));
    expect(p.owner.name).toBe("PRIYA SHAH");
    expect(p.flags).not.toContain("owner_not_in_text");
  });

  it("matches owner with whitespace normalized (notes have a double space)", () => {
    const p = one(item({ owner: { name: "priya shah", status: "stated", evidence: null } }));
    expect(p.owner.name).not.toBeNull();
    expect(p.owner.status).toBe("stated");
    expect(p.flags).not.toContain("owner_not_in_text");
  });

  it("matches owner when the name has extra whitespace and the notes do not", () => {
    const p = one(item({ owner: { name: "  Dana ", status: "stated", evidence: null } }));
    expect(p.flags).not.toContain("owner_not_in_text");
  });

  it("leaves a null owner alone without flagging", () => {
    const p = one(item({ owner: { name: null, status: "missing", evidence: null } }));
    expect(p.owner.name).toBeNull();
    expect(p.flags).not.toContain("owner_not_in_text");
  });

  it("nulls an invented due.raw and its date, and flags due_not_in_text", () => {
    const p = one(item({ due: { date: "2026-03-03", raw: "by March 3", status: "stated" } }), { notes: NOTES, meetingDate: "2026-12-01" });
    expect(p.due.raw).toBeNull();
    expect(p.due.date).toBeNull();
    expect(p.due.status).toBe("missing");
    expect(p.flags).toContain("due_not_in_text");
  });

  it("keeps a due.raw that appears in notes in another case", () => {
    const p = one(item({ due: { date: null, raw: "BY FRIDAY", status: "relative_unresolved" } }));
    expect(p.due.raw).toBe("BY FRIDAY");
    expect(p.flags).not.toContain("due_not_in_text");
  });

  it("flags quote_not_found and keeps the item", () => {
    const p = one(item({ source_quote: "Priya promised to finish the guide tonight." }));
    expect(p.flags).toContain("quote_not_found");
    expect(p.title).toBe("Send benefits guide to managers");
    expect(p.source_quote).toBe("Priya promised to finish the guide tonight.");
  });

  it("finds a quote that differs only by whitespace", () => {
    const p = one(item({ source_quote: "Priya Shah will send the benefits guide\nto managers by Friday." }));
    expect(p.flags).not.toContain("quote_not_found");
  });
});

describe("postPass rule 2: dates", () => {
  const resolved = item({ due: { date: "2026-12-11", raw: "by Friday", status: "relative_resolved" } });

  it("downgrades relative_resolved without any meeting date", () => {
    const p = one(resolved, { notes: NOTES });
    expect(p.due.status).toBe("relative_unresolved");
    expect(p.due.date).toBeNull();
    expect(p.due.raw).toBe("by Friday");
    expect(p.flags).toContain("date_unresolved");
  });

  it("downgrades when ctx.meetingDate is null", () => {
    const p = one(resolved, { notes: NOTES, meetingDate: null });
    expect(p.due.status).toBe("relative_unresolved");
    expect(p.due.date).toBeNull();
  });

  it("keeps relative_resolved with ctx.meetingDate", () => {
    const p = one(resolved, { notes: NOTES, meetingDate: "2026-12-07" });
    expect(p.due.status).toBe("relative_resolved");
    expect(p.due.date).toBe("2026-12-11");
    expect(p.flags).not.toContain("date_unresolved");
  });

  it("the code redoes the arithmetic: EOW in a Tuesday meeting is that Friday, whatever the model said", () => {
    const notes = "Sam to publish the timeline to managers EOW.";
    const i = item({ source_quote: notes, owner: { name: "Sam", status: "stated", evidence: "Sam to publish" }, rasci: { responsible: "Sam", approve: null, consult: [], support: [], inform: [], basis: "stated" }, due: { date: "2026-12-03", raw: "EOW", status: "relative_resolved" } });
    const p = one(i, { notes, meetingDate: "2026-12-01" });
    expect(p.due).toEqual({ date: "2026-12-04", raw: "EOW", status: "relative_resolved" });
  });

  it("resolves a phrase the model left unresolved when the meeting date is known", () => {
    const i = item({ due: { date: null, raw: "by Friday", status: "relative_unresolved" } });
    const p = one(i, { notes: NOTES, meetingDate: "2026-12-07" });
    expect(p.due).toEqual({ date: "2026-12-11", raw: "by Friday", status: "relative_resolved" });
    expect(p.flags).not.toContain("date_unresolved");
  });

  it("keeps the model's date for a phrase the code cannot work out", () => {
    const notes = "Lee covers his reports until mid January.";
    const i = item({ source_quote: notes, owner: { name: "Lee", status: "stated", evidence: "Lee covers" }, rasci: { responsible: "Lee", approve: null, consult: [], support: [], inform: [], basis: "stated" }, due: { date: "2027-01-15", raw: "mid January", status: "relative_resolved" } });
    const p = one(i, { notes, meetingDate: "2026-12-02" });
    expect(p.due.date).toBe("2027-01-15");
  });

  it("keeps relative_resolved with meeting.date_stated", () => {
    const p = one(resolved, { notes: NOTES }, "2026-12-07");
    expect(p.due.status).toBe("relative_resolved");
    expect(p.due.date).toBe("2026-12-11");
    expect(p.flags).not.toContain("date_unresolved");
  });
});

describe("postPass rule 3: sensitivity net", () => {
  const leaveItem = item({
    temp_id: "i2",
    title: "Cover reports while Marcus is out",
    source_quote: "Marcus is on medical leave until January, so Lee covers his reports.",
    owner: { name: "Lee", status: "stated", evidence: "Lee covers" },
    due: { date: null, raw: null, status: "missing" },
    rasci: { responsible: "Lee", approve: null, consult: [], support: [], inform: [], basis: "stated" },
  });

  it("seals a standard item whose quote mentions medical leave", () => {
    const p = one(leaveItem);
    expect(p.sensitivity.level).toBe("sealed");
    expect(p.sensitivity.categories.some((c) => c === "medical" || c === "leave")).toBe(true);
    expect(p.flags).toContain("sealed_by_net");
  });

  it("adds net categories without duplicates", () => {
    const p = one({ ...leaveItem, sensitivity: { level: "standard", categories: ["medical", "leave", "individual_employee"], reason: "x" } });
    const cats = p.sensitivity.categories;
    expect(new Set(cats).size).toBe(cats.length);
    expect(cats).toContain("individual_employee");
    expect(cats).toContain("medical");
  });

  it("scans the detail field too", () => {
    const p = one(item({ detail: "Context: the harassment complaint from last week." }));
    expect(p.sensitivity.level).toBe("sealed");
    expect(p.sensitivity.categories).toContain("investigation");
  });

  it("keeps a model sealed item sealed with no net hits", () => {
    const p = one(item({ sensitivity: { level: "sealed", categories: ["individual_employee"], reason: "About one person." } }));
    expect(p.sensitivity.level).toBe("sealed");
    expect(p.sensitivity.categories).toContain("individual_employee");
    expect(p.flags).not.toContain("sealed_by_net");
  });

  it("does not flag sealed_by_net when the model already sealed it", () => {
    const p = one({ ...leaveItem, sensitivity: { level: "sealed", categories: ["leave"], reason: "Leave." } });
    expect(p.sensitivity.level).toBe("sealed");
    expect(p.flags).not.toContain("sealed_by_net");
  });
});

describe("postPass rule 4: RASCI", () => {
  it("drops names not in notes or knownPeople and keeps known people", () => {
    const p = one(
      item({ rasci: { responsible: "Priya Shah", approve: "Jordan Blake", consult: ["Dana", "Zed"], support: ["Sam Okafor"], inform: ["Kim"], basis: "inferred" } }),
      { notes: NOTES, knownPeople: ["Sam Okafor"] },
    );
    expect(p.rasci.responsible).toBe("Priya Shah");
    expect(p.rasci.approve).toBeNull();
    expect(p.rasci.consult).toEqual(["Dana"]);
    expect(p.rasci.support).toEqual(["Sam Okafor"]);
    expect(p.rasci.inform).toEqual([]);
    expect(p.flags).toContain("rasci_dropped");
  });

  it("nulls an invented responsible", () => {
    const p = one(item({ rasci: { responsible: "Jordan Blake", approve: null, consult: [], support: [], inform: [], basis: "inferred" } }));
    expect(p.rasci.responsible).toBeNull();
    expect(p.flags).toContain("rasci_dropped");
  });

  it("does not flag rasci_dropped when nothing is removed", () => {
    const p = one(item({ rasci: { responsible: "Priya Shah", approve: "Dana", consult: [], support: [], inform: ["Lee"], basis: "stated" } }));
    expect(p.flags).not.toContain("rasci_dropped");
    expect(p.rasci.approve).toBe("Dana");
    expect(p.rasci.inform).toEqual(["Lee"]);
  });
});

describe("postPass: purity", () => {
  it("does not mutate its input", () => {
    const input = extraction([
      item({ owner: { name: "Jordan Blake", status: "stated", evidence: null }, due: { date: "2026-12-11", raw: "by Friday", status: "relative_resolved" } }),
      item({ temp_id: "i2", source_quote: "Marcus is on medical leave until January, so Lee covers his reports.", rasci: { responsible: "Zed", approve: null, consult: ["Zed"], support: [], inform: [], basis: "inferred" } }),
    ]);
    const before = structuredClone(input);
    const ctx = { notes: NOTES, knownPeople: ["Sam Okafor"] };
    const ctxBefore = structuredClone(ctx);
    const out = postPass(input, ctx);
    expect(input).toEqual(before);
    expect(ctx).toEqual(ctxBefore);
    expect(out[0]).not.toBe(input.items[0]);
  });
});

describe("postPass rule 3b: review meetings", () => {
  it("seals every item from a performance review meeting, even a clean one", () => {
    const notes = `Jack opened Miguel's 90-day review.\n${NOTES}`;
    const p = one(item(), { notes });
    expect(p.sensitivity.level).toBe("sealed");
    expect(p.sensitivity.categories).toContain("performance");
    expect(p.flags).toContain("review_meeting");
  });
  it("leaves an ordinary meeting alone", () => {
    const p = one(item());
    expect(p.sensitivity.level).toBe("standard");
    expect(p.flags).not.toContain("review_meeting");
  });
});

describe("postPass: owners are people on the desk", () => {
  const notes = "- Claude Code to pull the repo.\n- Mo will review PRs and merge.\n- Payroll will send the codes.";
  const roster = ["Mohales Deis", "Ricky Garrard"];
  it("removes a tool as owner, from any reader", () => {
    for (const name of ["Claude", "Code"]) {
      const out = one(item({ owner: { name, status: "stated", evidence: name }, rasci: { responsible: name, approve: null, consult: [], support: [], inform: [], basis: "stated" } }), { notes, knownPeople: roster });
      expect(out.owner.name).toBeNull();
      expect(out.flags).toContain("owner_not_person");
      expect(out.rasci.responsible).toBeNull();
    }
  });
  it("keeps a team the notes name as the owner, flagged, and never as a RASCI person", () => {
    const out = one(item({ owner: { name: "payroll", status: "stated", evidence: "Payroll" }, rasci: { responsible: "Payroll", approve: null, consult: [], support: [], inform: [], basis: "stated" } }), { notes, knownPeople: roster });
    expect(out.owner).toEqual({ name: "Payroll", status: "stated", evidence: "Payroll" });
    expect(out.flags).toContain("owner_is_team");
    expect(out.flags).not.toContain("owner_not_person");
    expect(out.rasci.responsible).toBeNull();
  });
  it("drops a team the notes never name", () => {
    const out = one(item({ owner: { name: "Legal", status: "stated", evidence: null } }), { notes, knownPeople: roster });
    expect(out.owner.name).toBeNull();
    expect(out.flags).toContain("owner_not_person");
  });
  it("turns a short form into the desk person's full name, keeping the words as evidence", () => {
    const out = one(item({ owner: { name: "Mo", status: "stated", evidence: null }, rasci: { responsible: "Mo", approve: null, consult: [], support: [], inform: [], basis: "stated" } }), { notes, knownPeople: roster });
    expect(out.owner).toEqual({ name: "Mohales Deis", status: "stated", evidence: "Mo" });
    expect(out.rasci.responsible).toBe("Mohales Deis");
    expect(out.flags).not.toContain("owner_not_in_text");
  });
  it("keeps a full roster name the notes only say as a short form, and still drops one they never say", () => {
    expect(one(item({ owner: { name: "Mohales Deis", status: "stated", evidence: "Mo" } }), { notes, knownPeople: roster }).owner.name).toBe("Mohales Deis");
    const out = one(item({ owner: { name: "Ricky Garrard", status: "stated", evidence: null } }), { notes, knownPeople: roster });
    expect(out.owner.name).toBeNull();
    expect(out.flags).toContain("owner_not_in_text");
  });
});
