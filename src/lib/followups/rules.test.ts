import { describe, expect, it } from "vitest";
import {
  acceptDraft, changesSince, decisionKey, draftNudge, draftProblem, mailtoHref, nudgeable, pickFollowups, shouldPrep, snapshot,
  CHANNELS, TONES, type CardIn,
} from "./rules";

const T = "2026-12-05";
const card = (o: Partial<CardIn> & { id: string }): CardIn => ({
  title: `Card ${o.id}`, status: "open", ownerName: "Dana Reyes", dueDate: "2026-12-03", sealed: false,
  sourceQuote: `Dana will do card ${o.id}.`, project: "Open enrollment", ...o,
});

describe("pickFollowups", () => {
  it("keeps late work and work due within three days, and nothing further out or done", () => {
    const { list } = pickFollowups([
      card({ id: "late", dueDate: "2026-12-01" }),
      card({ id: "today", dueDate: T }),
      card({ id: "soon", dueDate: "2026-12-08" }),
      card({ id: "far", dueDate: "2026-12-09" }),
      card({ id: "done", dueDate: "2026-12-01", status: "done" }),
    ], T);
    expect(list.map((c) => c.id)).toEqual(["late", "today", "soon"]);
    expect(list[0]).toMatchObject({ kind: "overdue", days: -4 });
    expect(list[2]).toMatchObject({ kind: "soon", days: 3 });
  });

  it("never picks a sealed card, even one marked sealed by any truthy value", () => {
    const sealed = { ...card({ id: "s" }), sealed: true };
    expect(pickFollowups([sealed], T).list).toEqual([]);
    expect(pickFollowups([{ ...card({ id: "u" }), sealed: undefined as unknown as boolean }], T).list).toEqual([]);
  });

  it("leaves out a card whose notes touch sensitive matters, and counts it as held", () => {
    const r = pickFollowups([
      card({ id: "buddy", title: "Pick an onboarding buddy", sourceQuote: "Marcus is on medical leave until mid January, so his team needs a different onboarding buddy. Jordan will pick one by Friday." }),
      card({ id: "ok" }),
    ], T);
    expect(r.list.map((c) => c.id)).toEqual(["ok"]);
    expect(r.held).toBe(1);
  });

  it("needs a named owner, a date and a quote to nudge", () => {
    expect(nudgeable(card({ id: "a", ownerName: null }))).toBe(false);
    expect(nudgeable(card({ id: "b", dueDate: null }))).toBe(false);
    expect(nudgeable(card({ id: "c", sourceQuote: "  " }))).toBe(false);
    expect(nudgeable(card({ id: "d" }))).toBe(true);
  });

  it("orders by the date on the work, not by person, and caps the list", () => {
    const cards = Array.from({ length: 20 }, (_, k) => card({ id: `c${k}`, ownerName: k % 2 ? "Sam Okafor" : "Dana Reyes", dueDate: `2026-12-0${(k % 5) + 1}` }));
    const { list } = pickFollowups(cards, T);
    expect(list).toHaveLength(12);
    for (let k = 1; k < list.length; k++) expect(list[k].days).toBeGreaterThanOrEqual(list[k - 1].days);
    // No per-person tally anywhere in the output.
    expect(Object.keys(list[0]).sort()).toEqual(["days", "due", "id", "kind", "owner", "project", "quote", "title"]);
  });
});

describe("draftNudge", () => {
  const c = pickFollowups([card({ id: "x", title: "Finish the benefits FAQ.", sourceQuote: "Dana will finish the benefits FAQ by Dec 3 once Priya sends the payroll deduction table." })], T).list[0];
  const owners = ["Dana Reyes", "Priya Shah", "Sam Okafor"];

  it("every tone and channel quotes the source, greets the owner, and passes its own rules", () => {
    for (const tone of TONES) for (const ch of CHANNELS) {
      const d = draftNudge(c, tone, ch);
      expect(d.text).toContain(`"${c.quote}"`);
      expect(d.text).toMatch(/^(Hi|Hello) Dana/);
      expect(d.to).toBe("Dana Reyes");
      expect(draftProblem(d.text, c, owners)).toBeNull();
      expect(d.text).not.toMatch(/[\u2014\u2013]/);
      if (ch === "chat") expect(d.text).not.toContain("\n");
    }
  });

  it("says the date plainly", () => {
    expect(draftNudge(c, "brief", "chat").text).toContain("The date on the board was December 3");
    const soon = pickFollowups([card({ id: "t", dueDate: "2026-12-06" })], T).list[0];
    expect(draftNudge(soon, "warm", "email").text).toContain("It is due tomorrow");
  });

  it("opens mail with the subject and body filled in and no address", () => {
    const d = draftNudge(c, "warm", "email");
    const href = mailtoHref(d);
    expect(href.startsWith("mailto:?subject=")).toBe(true);
    expect(decodeURIComponent(href.split("body=")[1])).toBe(d.text);
  });

  it("decisions reset when the due date moves", () => {
    expect(decisionKey(c)).not.toBe(decisionKey({ ...c, due: "2026-12-10" }));
    expect(decisionKey(c)).not.toBe(decisionKey({ ...c, owner: "Sam Okafor" }));
  });
});

describe("AI drafts are checked", () => {
  const c = pickFollowups([card({ id: "x", title: "Send the enrollment reminder", sourceQuote: "Sam will send the enrollment reminder email to all managers by Dec 9.", ownerName: "Sam Okafor", dueDate: "2026-12-04" })], T).list[0];
  const owners = ["Dana Reyes", "Sam Okafor", "Priya Shah"];

  it("takes a kind draft about the work and adds the quote back if the model dropped it", () => {
    const r = acceptDraft({ subject: "Enrollment reminder", text: "Hi Sam, how is the enrollment reminder coming along? Happy to help." }, c, "warm", "chat", owners);
    expect(r.fellBack).toBe(false);
    expect(r.draft.text).toContain(`"${c.quote}"`);
    expect(r.draft.subject).toBe("Enrollment reminder");
  });

  it.each([
    ["judging", "Hi Sam, you are falling behind on the reminder."],
    ["ranking", "Hi Sam, you have more late cards than anyone."],
    ["another person", "Hi Sam, Dana finished hers already."],
    ["a link", "Hi Sam, see https://example.com for the reminder."],
    ["sensitive", "Hi Sam, given your medical leave, no rush on the reminder."],
  ])("falls back to the built-in draft when the AI draft has %s", (_why, text) => {
    const r = acceptDraft({ text }, c, "brief", "email", owners);
    expect(r.fellBack).toBe(true);
    expect(r.draft).toEqual(draftNudge(c, "brief", "email"));
  });

  it("turns dashes into commas instead of throwing the draft away", () => {
    const r = acceptDraft({ text: `Hi Sam \u2014 quick check on the reminder. "${c.quote}"` }, c, "warm", "chat", owners);
    expect(r.fellBack).toBe(false);
    expect(r.draft.text).not.toMatch(/[\u2014\u2013]/);
  });

  it("drops a subject line the model repeated inside the text", () => {
    const r = acceptDraft({ subject: "Reminder", text: `Subject: Reminder\n\nHi Sam, checking in. "${c.quote}"` }, c, "warm", "chat", owners);
    expect(r.draft.text.startsWith("Hi Sam")).toBe(true);
  });

  it("an empty answer falls back", () => {
    expect(acceptDraft({ text: "  " }, c, "warm", "chat", owners).fellBack).toBe(true);
  });
});

describe("overnight desk", () => {
  it("runs once a day", () => {
    expect(shouldPrep(null, T)).toBe(true);
    expect(shouldPrep("2026-12-04", T)).toBe(true);
    expect(shouldPrep(T, T)).toBe(false);
  });

  it("reports work that went late, came due, finished or is new, and never sealed or sensitive cards", () => {
    const before = [
      card({ id: "late", dueDate: "2026-12-04" }),
      card({ id: "soon", dueDate: "2026-12-08" }),
      card({ id: "fin", dueDate: "2026-12-10", status: "in_progress" }),
      card({ id: "same", dueDate: "2026-12-20" }),
    ];
    const prev = snapshot([...before, { ...card({ id: "sealed" }), sealed: true }]);
    expect(Object.keys(prev)).not.toContain("sealed");
    expect(snapshot([card({ id: "f", title: "Route the FMLA paperwork" })]).f.t).toBe("");
    const now = [
      card({ id: "late", dueDate: "2026-12-04" }),
      card({ id: "soon", dueDate: "2026-12-08" }),
      card({ id: "fin", dueDate: "2026-12-10", status: "done" }),
      card({ id: "same", dueDate: "2026-12-20" }),
      card({ id: "fresh", dueDate: "2026-12-20" }),
      { ...card({ id: "sealed2" }), sealed: true },
      card({ id: "sens", title: "Route the FMLA paperwork" }),
    ];
    const ch = changesSince(prev, now, T, "2026-12-03");
    expect(ch.map((x) => `${x.id}:${x.what}`)).toEqual(["late:late", "soon:came_due", "fin:done", "fresh:new"]);
  });

  it("says nothing on the first ever pass", () => {
    expect(changesSince(null, [card({ id: "a" })], T, null)).toEqual([]);
  });
});
