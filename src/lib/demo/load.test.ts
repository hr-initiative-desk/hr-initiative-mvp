import { describe, it, expect } from "vitest";
import { createLocalRepo } from "@/lib/data/local";
import { DEMO_EXTRACTION, DEMO_PEOPLE } from "./script";
import { demoProposals } from "./load";
import { demoSuite, ME, MATE } from "./suite";


demoSuite("local", async () => {
  const repo = createLocalRepo();
  const w = await repo.createWorkspace(ME, "Demo");
  await repo.addMember(ME, w.id, MATE);
  return { repo, ws: w.id };
});

describe("demo script", () => {
  it("passes the real post-pass with no grounding flags", () => {
    const ps = demoProposals();
    expect(ps).toHaveLength(DEMO_EXTRACTION.items.length);
    for (const p of ps) expect(p.flags.filter((f) => f !== "sealed_by_net")).toEqual([]);
  });

  it("only names fictional demo people, and blanks stay blank", () => {
    const names = new Set<string>(DEMO_PEOPLE.map((p) => p.name));
    for (const p of demoProposals()) {
      const r = p.rasci;
      for (const n of [p.owner.name, r.responsible, r.approve, ...r.consult, ...r.support, ...r.inform]) if (n) expect(names.has(n)).toBe(true);
    }
    expect(demoProposals().filter((p) => p.owner.name === null).map((p) => p.temp_id)).toEqual(["laptops", "cutover"]);
  });

  it("the medical leave card is sealed even if the script said standard", () => {
    const buddy = demoProposals().find((p) => p.temp_id === "buddy")!;
    expect(buddy.sensitivity.level).toBe("sealed");
  });

  it("has no field that scores or rates a person", () => {
    const text = JSON.stringify(DEMO_EXTRACTION).toLowerCase();
    for (const w of ["score", "rating", "performance", "risk of"]) expect(text.includes(w)).toBe(false);
  });
});
