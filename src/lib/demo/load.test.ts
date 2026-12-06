import { describe, it, expect } from "vitest";
import { createLocalRepo } from "@/lib/data/local";
import { DEMO_MEETINGS, DEMO_PEOPLE, DEMO_PROFILES } from "./script";
import { demoProposals, loadDemo } from "./load";
import { suggestOwner } from "@/lib/people/suggest";
import { demoSuite, ME, MATE } from "./suite";


demoSuite("local", async () => {
  const repo = createLocalRepo();
  const w = await repo.createWorkspace(ME, "Demo");
  await repo.addMember(ME, w.id, MATE);
  return { repo, ws: w.id };
});

describe("demo script", () => {
  const all = () => DEMO_MEETINGS.flatMap((m) => demoProposals(m));

  it("passes the real post-pass with no grounding flags, in every meeting", () => {
    for (const m of DEMO_MEETINGS) {
      const ps = demoProposals(m);
      expect(ps).toHaveLength(m.extraction.items.length);
      for (const p of ps) expect(p.flags.filter((f) => f !== "sealed_by_net"), `${m.key} ${p.temp_id}`).toEqual([]);
      for (const step of m.plan) expect(ps.some((p) => p.temp_id === step.temp_id)).toBe(true);
    }
  });

  it("uses one meeting key per project and keeps the first key from before projects", () => {
    expect(DEMO_MEETINGS[0].key).toBe("hrid-demo-v1");
    expect(new Set(DEMO_MEETINGS.map((m) => m.key)).size).toBe(DEMO_MEETINGS.length);
    expect(new Set(DEMO_MEETINGS.map((m) => m.project)).size).toBe(DEMO_MEETINGS.length);
  });

  it("only names fictional demo people, and blanks stay blank", () => {
    const names = new Set<string>(DEMO_PEOPLE.map((p) => p.name));
    for (const p of all()) {
      const r = p.rasci;
      for (const n of [p.owner.name, r.responsible, r.approve, ...r.consult, ...r.support, ...r.inform]) if (n) expect(names.has(n)).toBe(true);
    }
    expect(all().filter((p) => p.owner.name === null).map((p) => p.temp_id)).toEqual(["laptops", "cutover", "publish", "training"]);
  });

  it("only the medical leave and accommodation cards are sealed", () => {
    expect(all().filter((p) => p.sensitivity.level === "sealed").map((p) => p.temp_id).sort()).toEqual(["accommodation", "buddy"]);
  });

  it("the medical leave card is sealed even if the script said standard", () => {
    const buddy = demoProposals().find((p) => p.temp_id === "buddy")!;
    expect(buddy.sensitivity.level).toBe("sealed");
  });

  it("has no field that scores or rates a person", () => {
    const text = JSON.stringify(DEMO_MEETINGS.map((m) => m.extraction)).toLowerCase();
    for (const w of ["score", "rating", "performance", "risk of"]) expect(text.includes(w)).toBe(false);
  });

  it("loads the demo profiles for an owner, keeps edits, and gives a member none", async () => {
    const repo = createLocalRepo();
    const w = await repo.createWorkspace(ME, "Demo");
    await repo.addMember(ME, w.id, MATE);
    await repo.setProfiles(ME, w.id, [{ name: "Dana Reyes", title: "Total rewards lead", areas: ["TR"], startDate: null }]);
    await loadDemo(repo, ME, w.id);
    const ps = await repo.listProfiles(ME, w.id);
    expect(ps).toHaveLength(DEMO_PROFILES.length);
    expect(ps.find((p) => p.name === "Dana Reyes")?.title).toBe("Total rewards lead");
    const other = await repo.createWorkspace(ME, "Other");
    await repo.addMember(ME, other.id, MATE);
    await loadDemo(repo, MATE, other.id);
    expect(await repo.listProfiles(MATE, other.id)).toEqual([]);
  });

  it("every demo card nobody took gets a suggestion or an honest blank, from the profiles only", () => {
    const got = Object.fromEntries(all().filter((p) => !p.owner.name).map((p) => {
      const s = suggestOwner({ title: p.title, detail: p.detail, sourceQuote: p.source_quote, hrFunction: p.hr_function }, DEMO_PROFILES);
      return [p.temp_id, s?.kind === "pick" ? s.name : s?.kind ?? null];
    }));
    expect(got.laptops).toBe("Jordan Kim");
    expect(got.training).toBe("Noor Haddad");
    expect(got.publish).toBe("Noor Haddad");
  });
});

describe("demo company", () => {
  it("names the demo company on a desk with none, and never replaces one an owner set", async () => {
    const repo = createLocalRepo();
    const a = await repo.createWorkspace(ME, "Demo");
    await loadDemo(repo, ME, a.id);
    expect(await repo.getCompany(ME, a.id)).toBe("Outskill International");
    const b = await repo.createWorkspace(ME, "Mine");
    await repo.setCompany(ME, b.id, "Acme Corp");
    await loadDemo(repo, ME, b.id);
    expect(await repo.getCompany(ME, b.id)).toBe("Acme Corp");
  });
});
