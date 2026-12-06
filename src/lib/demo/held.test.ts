// Thread "Fix demo desk loading empty": at Line up, Intake landed the demo's six waiting proposals after its hold, so
// "Needs your yes" emptied a few seconds after loading, and a second load said "0 proposals waiting".
import { describe, it, expect } from "vitest";
import { createLocalRepo } from "@/lib/data/local";
import { isDemoKey } from "@/lib/data/projects";
import { approveRisk, band, gate } from "@/lib/agentic/risk";
import { LEVELS } from "@/lib/agentic/level";
import { DEMO_MEETINGS } from "./script";
import { loadDemo } from "./load";
import { ME, MATE } from "./suite";

async function loaded() {
  const repo = createLocalRepo();
  const w = await repo.createWorkspace(ME, "Demo");
  await repo.addMember(ME, w.id, MATE);
  const r = await loadDemo(repo, ME, w.id);
  return { repo, ws: w.id, r };
}

describe("demo proposals wait for a person", () => {
  it("knows every demo key and nothing else", () => {
    for (const m of DEMO_MEETINGS) expect(isDemoKey(m.key)).toBe(true);
    for (const k of [undefined, null, "", "granola:abc", "tactiq:hrid-demo-v1", "mcp:x", "hrid-demo"]) expect(isDemoKey(k)).toBe(false);
  });

  it("marks the demo meetings, and not a meeting pasted with the same notes", async () => {
    const { repo, ws } = await loaded();
    const m = DEMO_MEETINGS[0];
    const pasted = await repo.saveMeeting(ME, ws, { title: m.title, notes: m.notes, meetingDate: m.meetingDate, project: m.project });
    const meetings = await repo.listMeetings(ME, ws);
    expect(meetings.filter((x) => x.demo)).toHaveLength(DEMO_MEETINGS.length);
    expect(meetings.find((x) => x.id === pasted.id)?.demo).toBeUndefined();
  });

  it("keeps six proposals open from demo meetings; Suggest and Fill in never land one, Line up would", async () => {
    const { repo, ws, r } = await loaded();
    expect(r.waiting).toBe(6);
    const meetings = await repo.listMeetings(ME, ws);
    const open = await repo.listProposals(ME, ws, { status: "open" });
    expect(open).toHaveLength(6);
    for (const p of open) expect(meetings.find((m) => m.id === p.meetingId)?.demo).toBe(true);
    for (const level of LEVELS) {
      const auto = open.filter((p) => gate(level, band(approveRisk(p.data, { owner: p.data.owner.name ?? "Someone", due: p.data.due.date ?? "2026-12-31", filled: !p.data.owner.name || !p.data.due.date }))) === "auto");
      // Line up would land some on its own: that is why Intake skips demo meetings (IntakePage autoList).
      if (level === "lineup") expect(auto.length).toBeGreaterThan(0);
      else expect(auto).toEqual([]);
    }
  });

  it("a second load still reports the six waiting", async () => {
    const { repo, ws } = await loaded();
    expect((await loadDemo(repo, ME, ws)).waiting).toBe(6);
  });
});
