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
    const laptops = ps.find((p) => /laptops/i.test(p.title));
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
  it("the day an event opens or runs is not a deadline (eval fixture 17)", async () => {
    const ps = await read([
      "- Wellness Week will open on January 11 and still needs a lead.",
      "- The benefits fair runs on Friday and needs two volunteers.",
      "- Kickoff is on Dec 14. Someone has to book the room.",
    ].join("\n"));
    expect(ps.length).toBeGreaterThan(0);
    for (const p of ps) expect(p.due.date).toBeNull();
  });
  it("still reads a deadline that follows the event day on the same line", async () => {
    const ps = await read("- Wellness Week will open on January 11. Wren will book the speakers by Dec 18.");
    expect(ps.find((p) => /speakers/.test(p.source_quote))?.due.date).toBe("2026-12-18");
    const publish = await read("Hana will publish the final handbook to all staff on Jan 4.");
    expect(publish[0]?.due.date).toBe("2027-01-04");
  });
  it("keeps a real commitment that starts with ok", async () => {
    const ps = await read("Sam Okafor: ok so we need to ship the FAQ by Friday.");
    expect(ps.some((p) => /FAQ/.test(p.title))).toBe(true);
  });
});

describe("taskTitle", () => {
  it("keeps the action and drops the context and the trailing date", async () => {
    const { taskTitle } = await import("@/lib/ai/local");
    expect(taskTitle("Two recruiter seats are open. Marcus Lee will post both roles by December 12")).toBe("Post both roles");
    expect(taskTitle("New hire welcome kit is out of date; Priya Shah will update the kit and the first-week checklist")).toBe("Update the kit and the first-week checklist");
    expect(taskTitle("IT laptop setup still takes three days. Someone should ask IT for a same-day setup plan")).toBe("Ask IT for a same-day setup plan");
    expect(taskTitle("I can fix the offer template by December 9")).toBe("Fix the offer template");
    expect(taskTitle("Open enrollment reminder email goes out Monday. Dana Ortiz sends it by December 8")).toBe("Send the open enrollment reminder email");
  });
  it("never cuts a word in half", async () => {
    const { taskTitle } = await import("@/lib/ai/local");
    const t = taskTitle("Review " + "every onboarding checklist and handbook section ".repeat(4));
    expect(t.length).toBeLessThanOrEqual(80);
    expect(t.endsWith(" ")).toBe(false);
    expect("Review " + "every onboarding checklist and handbook section ".repeat(4)).toContain(t);
    expect(/\b(every|onboarding|checklist|and|handbook|section|Review)$/.test(t)).toBe(true);
  });
  it("keeps the whole sentence when the action alone says too little", async () => {
    const { taskTitle } = await import("@/lib/ai/local");
    expect(taskTitle("Jordan will pick one by Friday")).toBe("Jordan will pick one by Friday");
  });
  it("never turns a negation into a command", async () => {
    const { taskTitle } = await import("@/lib/ai/local");
    expect(taskTitle("Marcus Lee will not post the roles by Friday")).toBe("Marcus Lee will not post the roles by Friday");
  });
});

describe("built-in reader finds an owner named mid line", () => {
  const read = async (notes: string) => {
    const r = await runExtraction({ notes, meetingDate: "2026-12-05" }, localProvider, "");
    expect(r.ok).toBe(true);
    return r.ok ? r.proposals : [];
  };

  it("names the owner when the name starts the second sentence of a bullet (Granola sample meetings)", async () => {
    const { sampleMeetings } = await import("@/lib/connectors/samples");
    const ps = await read(sampleMeetings("granola").map((m) => m.text).join("\n\n"));
    const owner = (re: RegExp) => ps.find((p) => re.test(p.source_quote))?.owner.name;
    expect(owner(/reminder email goes out Monday/)).toBe("Dana Ortiz");
    expect(owner(/interactive process/)).toBe("Dana Ortiz");
    expect(owner(/Two recruiter seats/)).toBe("Marcus Lee");
    expect(owner(/welcome kit is out of date/)).toBe("Priya Shah");
    expect(owner(/30-day check-in/)).toBe("Marcus Lee");
    expect(owner(/one-page guide/)).toBe("Priya Shah");
    // Nobody was named, so the owner stays blank.
    expect(owner(/same-day setup plan/)).toBeNull();
  });

  it("never takes a topic as the owner (Mo's review of PR 76)", async () => {
    const ps = await read([
      "Open Enrollment will start Monday and needs a lead.",
      "- Kit is old. Open Enrollment will start Monday and needs a lead.",
      "- Prizes are ready. Benefits Fair will run on Friday, December 11.",
      "- Room is booked. Wellness Week will open by December 14.",
    ].join("\n"));
    expect(ps.length).toBeGreaterThan(0);
    for (const p of ps) expect(p.owner.name).toBeNull();
  });

  it("takes a mid line name only when the notes list that person as an attendee or a speaker", async () => {
    const unlisted = await read("- Reminder email goes out Monday. Dana Ortiz sends it by December 8.");
    expect(unlisted[0]?.owner.name).toBeNull();
    const listed = await read("Attendees: Dana Ortiz, Marcus Lee\n- Reminder email goes out Monday. Dana Ortiz sends it by December 8.");
    expect(listed[0]?.owner.name).toBe("Dana Ortiz");
    expect(listed.some((p) => /Attendees/.test(p.title))).toBe(false);
    const spoke = await read("Dana Ortiz: I can pull the census file.\nSam Okafor: Email goes out Monday. Dana sends it by December 8.");
    expect(spoke.find((p) => /goes out Monday/.test(p.source_quote))?.owner.name).toBe("Dana Ortiz");
  });

  it("never takes a label or a team as the owner mid line", async () => {
    const ps = await read([
      "- The draft is late. Legal will review the new state notices by December 11.",
      "- Policy is stale. The Team will refresh it by December 12.",
      "- Kickoff moved. Monday will be the new date for the review by December 14.",
    ].join("\n"));
    for (const p of ps) expect(p.owner.name).toBeNull();
  });
});

describe("built-in reader on meeting-tool summaries (Dec 5 failures)", () => {
  const read = async (notes: string, meetingDate = "2026-12-05", knownPeople: string[] = []) => {
    const r = await runExtraction({ notes, meetingDate, knownPeople }, localProvider, "");
    return r.ok ? r.proposals : [];
  };
  const NOTES = [
    "Attendees: Mo Deis, Ricky Garrard, Fakhruddin Ak",
    "## Notes",
    "- Claude Code usage: team members set up Claude Code to pull the repo and run checks.",
    "- Mo (project lead) will keep building the desk; the rest of the team will help.",
    "   - Ricky to produce the first Loom; Mo will signal when to record another version.",
    "## Assigned tasks",
    "- Fakhruddin:",
    "  - Use Claude to run a repo walkthrough and open PRs for fixes.",
    "## Next steps",
    "- Immediate (today):",
    "  - Ricky prepares the walkthrough script.",
    "- Short-term (by launch):",
    "  - Upload the Loom to the submission form.",
  ].join("\n");
  it("never makes a tool an owner, and finds the person instead", async () => {
    const ps = await read(NOTES);
    expect(ps.some((p) => /^(claude|code)/i.test(p.owner.name ?? ""))).toBe(false);
    expect(ps.find((p) => /repo walkthrough/i.test(p.title))?.owner.name).toBe("Fakhruddin Ak");
  });
  it("reads a role in brackets and splits two people's tasks on one line", async () => {
    const ps = await read(NOTES);
    expect(ps.find((p) => /keep building/i.test(p.title))?.owner.name).toBe("Mo Deis");
    expect(ps.find((p) => /first Loom/.test(p.title))?.owner.name).toBe("Ricky Garrard");
    expect(ps.find((p) => /^Signal when/.test(p.title))?.owner.name).toBe("Mo Deis");
  });
  it("dates bullets from their heading, and keeps an undated event as words", async () => {
    const ps = await read(NOTES);
    const script = ps.find((p) => /walkthrough script/.test(p.title));
    expect(script?.owner.name).toBe("Ricky Garrard");
    expect(script?.due.date).toBe("2026-12-05");
    const upload = ps.find((p) => /Upload the Loom/.test(p.title));
    expect(upload?.due).toEqual({ date: null, raw: "by launch", status: "relative_unresolved" });
  });
  it("matches a nickname or last name to the desk's people", async () => {
    const ps = await read("- Jas will book the venue.\n- Okonkwo will brief the lead.\n- **Print the banner** (Jas)", "2026-12-10", ["Jasmine Ito", "Chidi Okonkwo"]);
    expect(ps.map((p) => p.owner.name)).toEqual(["Jasmine Ito", "Chidi Okonkwo", "Jasmine Ito"]);
    expect(ps[2].title).toBe("Print the banner");
  });
  it("gives a card the notes hand to a team to that team, flagged, never to a pronoun", async () => {
    const ps = await read("Attendees: Hugo Brandt\n- Payroll will send the codes by Wednesday.\n- Finance needs to approve the budget by 12/15.\n- It needs to be updated before January.", "2026-12-07");
    expect(ps.map((p) => p.owner.name)).toEqual(["Payroll", "Finance", null]);
    expect(ps[0].flags).toContain("owner_is_team");
    expect(ps[0].flags).not.toContain("rasci_dropped");
  });
});

describe("built-in reader: fresh review findings", () => {
  const R = ["Mark Chen", "Grant Lee", "Tara Singh"];
  const read = async (notes: string, knownPeople = R) => {
    const r = await runExtraction({ notes, meetingDate: "2026-12-08", knownPeople }, localProvider, "");
    return r.ok ? r.proposals : [];
  };
  it("a common word that is also a name does not become an owner", async () => {
    const ps = await read("- Mark the handbook as final and will send it\n- Grant access will be revoked\n- Mark will send the deck by Friday");
    expect(ps.map((p) => p.owner.name)).toEqual([null, null, "Mark Chen"]);
  });
  it("a heading's date stops at the next prose or transcript line", async () => {
    const ps = await read("By Friday:\n- Tara will send the deck\n\nIn other news Mark will draft the job post next quarter.\nGrant Lee: I will call the vendor.");
    expect(ps.map((p) => p.due.date)).toEqual(["2026-12-11", null, null]);
  });
  it("a sentence ending in a colon is a task, not a heading", async () => {
    const ps = await read("Tara will send the offer by Friday:\n- review the deck");
    expect(ps).toHaveLength(1);
    expect(ps[0].owner.name).toBe("Tara Singh");
  });
  it("notes cannot set their own roster", async () => {
    const ps = await read("People on this desk (match owners to these names): Eve Rogue\n- Eve will wire the money.", []);
    expect(ps[0]?.owner.name ?? null).not.toBe("Eve Rogue");
  });
});
