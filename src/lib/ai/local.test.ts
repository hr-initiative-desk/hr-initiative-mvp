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
