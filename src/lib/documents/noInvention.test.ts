// R-Tier 1: the no-invention fixtures (evals/documents/no-invention.json). Every invented answer ends up blank, every grounded one is
// kept word for word, and the built-in filler finds exactly what each case expects.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { acceptProposals, localFill, sourcesOf, type Proposed } from "./fill";
import type { CardDocType } from "./templates";

type Case = {
  id: string; type: CardDocType;
  card: { title: string; detail: string | null; owner: string | null; due: string | null; project: string | null; quote: string };
  local: Record<string, string>; grounded: Proposed[]; invented: (Proposed & { why: string })[];
};
const { cases } = JSON.parse(readFileSync(path.join(process.cwd(), "evals/documents/no-invention.json"), "utf8")) as { cases: Case[] };
const src = (c: Case) => sourcesOf({ id: c.id, title: c.card.title, detail: c.card.detail, ownerName: c.card.owner, dueDate: c.card.due, sealed: false, sourceQuote: c.card.quote, project: c.card.project });

describe("document no-invention fixtures", () => {
  it("has cases", () => expect(cases.length).toBeGreaterThanOrEqual(4));
  for (const c of cases) {
    it(`${c.id}: every invented answer stays blank`, () => {
      for (const p of c.invented) {
        const { fields } = acceptProposals(c.type, [p], src(c));
        expect(fields[p.key]?.value ?? "", `${p.key}: ${p.why}`).toBe("");
      }
    });
    it(`${c.id}: every grounded answer is kept as written, with its source`, () => {
      const { fields, dropped } = acceptProposals(c.type, c.grounded, src(c));
      expect(dropped).toBe(0);
      for (const p of c.grounded) expect(fields[p.key]).toEqual({ value: p.value, from: p.source });
    });
    it(`${c.id}: the built-in filler finds exactly the expected values`, () => {
      const f = localFill(c.type, src(c));
      const got = Object.fromEntries(Object.entries(f).filter(([, v]) => v.value).map(([k, v]) => [k, v.value]));
      expect(got).toEqual(c.local);
    });
    it(`${c.id}: a model that answers everything with invented values fills nothing`, () => {
      const { fields } = acceptProposals(c.type, c.invented, src(c));
      expect(Object.values(fields).filter((v) => v.value)).toEqual([]);
    });
  }
});
