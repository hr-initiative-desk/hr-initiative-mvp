import { describe, it, expect } from "vitest";
import { runExtraction } from "@/lib/ai/extract";
import { localProvider, resolveDue } from "@/lib/ai/local";
import { SEED_MEETING } from "@/lib/data/seed";

describe("built-in reader on the seeded meeting", () => {
  it("seals the onboarding buddy item because its line mentions medical leave", async () => {
    const r = await runExtraction({ notes: SEED_MEETING.notes, meetingDate: SEED_MEETING.meetingDate }, localProvider, "");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const buddy = r.proposals.find((p) => /pick one/.test(p.title));
    expect(buddy?.sensitivity.level).toBe("sealed");
    const faq = r.proposals.find((p) => /FAQ/.test(p.title));
    expect(faq?.sensitivity.level).toBe("standard");
    expect(faq?.due.date).toBe("2026-12-12");
  });
});

describe("resolveDue", () => {
  it("resolves a weekday after the meeting date", () => {
    expect(resolveDue("by Friday", "2026-12-03")).toEqual({ date: "2026-12-04", raw: "by Friday", status: "relative_resolved" });
  });
  it("leaves dates unresolved without a meeting date", () => {
    expect(resolveDue("by Dec 12", null).date).toBeNull();
  });
});

describe("built-in reader on messy real-style notes", () => {
  const read = async (notes: string, meetingDate: string) => {
    const r = await runExtraction({ notes, meetingDate }, localProvider, "");
    expect(r.ok).toBe(true);
    return r.ok ? r.proposals : [];
  };

  it("transcript: a speaker's own 'I'll' makes them the owner; 'Name, can you' names the person asked; chit chat makes no card", async () => {
    const notes = [
      "Sam Okafor: ok so um can everyone hear me? yeah. cool. check check.",
      "Sam Okafor: great so first thing, the enrollment reminder. I think, uh, Jordan, can you send that to all managers by Tuesday?",
      "Jordan Kim: yeah I can do that, Tuesday works.",
      "Dana Reyes: so I'm basically blocked until Priya sends me the deduction table, once I have it I'll finish the FAQ, figure end of next week.",
      "Sam Okafor: ok. somebody should probably also look at the vendor contract renewal at some point, not urgent.",
      "Dana Reyes: haha yeah. anyway my dog is barking sorry.",
    ].join("\n");
    const ps = await read(notes, "2026-12-03");
    const reminder = ps.find((p) => /send that to all managers/i.test(p.title));
    expect(reminder?.owner.name).toBe("Jordan Kim");
    expect(reminder?.due.date).toBe("2026-12-08");
    const faq = ps.find((p) => /FAQ/.test(p.title));
    expect(faq?.title).toBe("Finish the FAQ");
    expect(faq?.owner.name).toBe("Dana Reyes");
    expect(faq?.due.date).toBe("2026-12-11");
    const vendor = ps.find((p) => /vendor contract/i.test(p.title));
    expect(vendor?.owner.name).toBeNull();
    expect(ps.some((p) => /dog|hear me/i.test(p.title))).toBe(false);
    for (const p of ps) expect(p.title).not.toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+:/);
  });

  it("shorthand bullets: 'X posting', 'X owns', 'X to publish', numeric dates and EOW", async () => {
    const notes = [
      "HR leads wkly 12/1",
      "- Q1 reqs: Elena posting 3 support roles by 12/9",
      "- onboarding: first wk schedule needs refresh, Jordan owns, by 12/17",
      "- laptops for Jan starts?? no one took it",
      "- reviews timeline -> Sam to publish to mgrs EOW",
      "- AOB: holiday party venue, TBD",
    ].join("\n");
    const ps = await read(notes, "2026-12-01");
    const roles = ps.find((p) => /support roles/.test(p.title));
    expect(roles?.owner.name).toBe("Elena");
    expect(roles?.due.date).toBe("2026-12-09");
    const sched = ps.find((p) => /schedule/.test(p.title));
    expect(sched?.owner.name).toBe("Jordan");
    expect(sched?.due.date).toBe("2026-12-17");
    const laptops = ps.find((p) => /laptops/.test(p.title));
    expect(laptops).toBeDefined();
    expect(laptops?.owner.name).toBeNull();
    const timeline = ps.find((p) => /timeline/.test(p.title));
    expect(timeline?.owner.name).toBe("Sam");
    expect(timeline?.due.date).toBe("2026-12-04");
    expect(ps.some((p) => /HR leads wkly/.test(p.title))).toBe(false);
  });
});

describe("built-in reader: review fixes (no invented owners or dates)", () => {
  const read = async (notes: string, meetingDate = "2026-12-03") => {
    const r = await runExtraction({ notes, meetingDate }, localProvider, "");
    return r.ok ? r.proposals : [];
  };
  it("pronouns, verbs and labels are never owners", async () => {
    const ps = await read(["We'll send the enrollment reminder by Friday.", "- Needs to go to legal before launch", "Action: I'll circulate the draft by Tuesday."].join("\n"));
    for (const p of ps) expect(p.owner.name).toBeNull();
  });
  it("two speakers with one first name: 'Sam, can you' keeps just Sam", async () => {
    const ps = await read(["Sam Okafor: hi.", "Sam Lee: hi.", "Dana Reyes: Sam, can you send the guide by Friday?"].join("\n"));
    expect(ps.find((p) => /guide/.test(p.title))?.owner.name).toBe("Sam");
  });
  it("a weekday or a fraction that is not a deadline gives no date", async () => {
    const ps = await read(["Dana will prep the Friday report for the board.", "Jordan will make sure 3/4 of managers complete training."].join("\n"));
    for (const p of ps) expect(p.due.date).toBeNull();
  });
  it("keeps a real commitment that starts with ok", async () => {
    const ps = await read("Sam Okafor: ok so we need to ship the FAQ by Friday.");
    expect(ps.some((p) => /FAQ/.test(p.title))).toBe(true);
  });
});
