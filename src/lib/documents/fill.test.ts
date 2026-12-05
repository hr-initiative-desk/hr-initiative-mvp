// R-Tier 1: document grounding, refusal of sealed and flagged cards, person edits, and the status report's rules.
import { describe, expect, it } from "vitest";
import { acceptProposals, blanks, grounded, refusal, shown, sourcesOf, typed, type CardIn } from "./fill";
import { buildReport, headline } from "./report";
import { TEMPLATES, aiFields, pieces } from "./templates";

const card = (o: Partial<CardIn> = {}): CardIn => ({
  id: "c1", title: "Send the offer to Nina Alvarez", detail: null, ownerName: "Elena Park", dueDate: "2026-12-11", sealed: false,
  sourceQuote: "Elena will send the offer to Nina Alvarez for the Support Specialist role, starting January 12, reporting to Jordan Kim.", project: "Hiring", status: "open", ...o,
});

describe("refusal", () => {
  it("refuses sealed cards and cards whose words trip the net", () => {
    expect(refusal(card())).toBeNull();
    expect(refusal(card({ sealed: true }))).toBe("sealed");
    expect(refusal(card({ sealed: undefined as unknown as boolean }))).toBe("sealed");
    expect(refusal(card({ sourceQuote: "Elena will send the offer with a salary of 80k." }))).toBe("sensitive");
    expect(refusal(card({ detail: "She is out on medical leave until then." }))).toBe("sensitive");
  });
});

describe("grounded", () => {
  const s = sourcesOf(card());
  it("keeps a word-for-word copy, tolerating case, quotes and edge punctuation", () => {
    expect(grounded("offer_letter", "role", "support specialist", "quote", s)).toBe("Support Specialist");
    expect(grounded("offer_letter", "candidate", "ina Alv", "quote", s)).toBeNull();
    expect(grounded("offer_letter", "candidate", "NINA ALVAREZ", "quote", s)).toBe("Nina Alvarez");
    expect(grounded("offer_letter", "candidate", "\"Nina Alvarez,\"", "quote", s)).toBe("Nina Alvarez");
  });
  it("drops a value that is not in the cited field, a disallowed source, or an AI-forbidden field", () => {
    expect(grounded("offer_letter", "role", "Support Lead", "quote", s)).toBeNull();
    expect(grounded("offer_letter", "candidate", "Nina Alvarez", "owner", s)).toBeNull();
    expect(grounded("offer_letter", "pay", "January 12", "quote", s)).toBeNull();
    expect(grounded("offer_letter", "company", "Hiring", "project", s)).toBeNull();
    expect(grounded("offer_letter", "nope", "Nina Alvarez", "quote", s)).toBeNull();
    expect(grounded("offer_letter", "start_date", "", "quote", s)).toBeNull();
  });
  it("needs the whole owner field", () => {
    expect(grounded("offer_letter", "sender", "Elena Park", "owner", s)).toBe("Elena Park");
    expect(grounded("offer_letter", "sender", "Elena", "owner", s)).toBeNull();
  });
  it("never keeps a value the net flags, even when it is in the card", () => {
    const t = sourcesOf(card({ sourceQuote: "Elena will send the offer to Nina Alvarez for the Benefits role." }));
    expect(grounded("offer_letter", "role", "Benefits", "quote", t)).toBe("Benefits");
    const u = { ...t, quote: "for the payroll warning role" };
    expect(grounded("offer_letter", "role", "payroll warning", "quote", u)).toBeNull();
  });
});

describe("acceptProposals", () => {
  it("starts every field blank and fills only grounded slots, first answer wins", () => {
    const { fields, dropped } = acceptProposals("offer_letter", [
      { key: "candidate", value: "Nina Alvarez", source: "quote" },
      { key: "candidate", value: "Jordan Kim", source: "quote" },
      { key: "location", value: "Denver", source: "quote" },
      { key: "role", value: "", source: "none" },
    ], sourcesOf(card()));
    expect(fields.candidate).toEqual({ value: "Nina Alvarez", from: "quote" });
    expect(fields.location).toEqual({ value: "", from: null });
    expect(fields.pay).toEqual({ value: "", from: null });
    expect(dropped).toBe(1);
    expect(Object.keys(fields).sort()).toEqual(TEMPLATES.offer_letter.fields.map((f) => f.key).sort());
  });
});

describe("person edits and approval", () => {
  it("typed values are the person's own; required blanks block approval", () => {
    let f = acceptProposals("offer_letter", [], sourcesOf(card())).fields;
    expect(blanks("offer_letter", f)).toEqual(["candidate", "role", "start_date", "manager", "pay", "company", "sender"]);
    f = typed(f, "pay", "$30 an hour");
    expect(f.pay).toEqual({ value: "$30 an hour", from: "you" });
    f = typed(f, "pay", "  ");
    expect(f.pay.from).toBeNull();
  });
  it("pay, company and summary are never AI fields", () => {
    expect(aiFields("offer_letter").map((f) => f.key)).not.toContain("pay");
    expect(aiFields("offer_letter").map((f) => f.key)).not.toContain("company");
    expect(aiFields("policy_ack").map((f) => f.key)).not.toContain("summary");
  });
  it("shows a due date long and everything else as written", () => {
    expect(shown({ value: "2026-12-11", from: "due" })).toBe("December 11, 2026");
    expect(shown({ value: "January 12", from: "quote" })).toBe("January 12");
    expect(shown(undefined)).toBe("");
  });
  it("splits template text into words and slots", () => {
    expect(pieces("Dear {{candidate}}, hi")).toEqual([{ text: "Dear " }, { field: "candidate" }, { text: ", hi" }]);
  });
});

describe("status report", () => {
  const cards: CardIn[] = [
    card({ id: "a", title: "Late one", dueDate: "2026-12-01", project: "P1", status: "open", ownerName: "Sam" }),
    card({ id: "b", title: "Soon one", dueDate: "2026-12-08", project: "P1", status: "in_progress", ownerName: null, waitsOn: "a" }),
    card({ id: "c", title: "Done one", dueDate: "2026-11-01", project: "P2", status: "done" }),
    card({ id: "d", title: "Secret", sealed: true, dueDate: "2026-12-01", project: "P3" }),
    card({ id: "e", title: "Pick a buddy", sourceQuote: "Marcus is on medical leave.", dueDate: "2026-12-01", project: "P1" }),
  ];
  const r = buildReport(cards, "2026-12-05");
  it("counts the shareable board, never names a sealed or flagged card, and never lists people", () => {
    const text = JSON.stringify(r);
    expect(text).not.toMatch(/Secret|buddy|medical|Marcus|Sam|Elena/);
    expect(r.held).toBe(1);
    expect(r.totals).toMatchObject({ open: 2, inProgress: 1, done: 1, late: 1, dueThisWeek: 1, noOwner: 1, waiting: 1 });
    expect(r.projects.map((p) => p.project)).toEqual(["P1", "P2"]);
    expect(r.late[0]).toMatchObject({ id: "a", days: -4 });
  });
  it("writes a headline from counts", () => {
    expect(headline(r)).toBe("3 pieces of work are open across 2 projects, 1 is past its date, 1 is due in the next 7 days. 1 is done.");
  });
});

describe("optional sentences and the stored record", async () => {
  const { render, plain } = await import("./render");
  const { parseKept, scrubReport } = await import("./store");
  const text = (fields: Parameters<typeof render>[0]["fields"]) => render({ type: "offer_letter", fields, today: "2026-12-05" }).map((b) => ("runs" in b ? plain(b.runs) : "")).join(" ");
  it("drops an optional sentence when its field is blank, and never prints its placeholder", () => {
    const f = acceptProposals("offer_letter", [], sourcesOf(card())).fields;
    const t = text(f);
    expect(t).not.toMatch(/\[Work location\]|\[Reply by\]|\[Employment type\]/);
    expect(t).toContain("return this letter. We look forward");
    expect(t).toContain("[Pay]");
    expect(text(typed(f, "respond_by", "December 20"))).toContain("return this letter by December 20.");
  });
  it("drops stored values with no known origin and reports with the wrong shape", () => {
    const k = parseKept(JSON.stringify({ docs: [
      { id: "a", type: "offer_letter", fields: { pay: { value: "$1", from: "model" }, candidate: { value: "Nina", from: "quote" } } },
      { id: "b", type: "status_report", report: { totals: {} } },
    ] }));
    expect(k.docs[0].fields.pay).toEqual({ value: "", from: null });
    expect(k.docs[0].fields.candidate).toEqual({ value: "Nina", from: "quote" });
    expect(k.docs[1].report).toBeNull();
  });
  it("a saved report loses the lines of cards no longer readable", () => {
    const r = buildReport([card({ id: "a", dueDate: "2026-12-01" }), card({ id: "b", dueDate: "2026-12-02" })], "2026-12-05");
    expect(scrubReport(r, new Set(["b"])).late.map((l) => l.id)).toEqual(["b"]);
  });
});
