import { describe, expect, it } from "vitest";
import type { Item } from "@/lib/data/types";
import { cardsForGoogle, googleEventId, nextDay, parseSyncCards, parseSyncOptions } from "./googleIds";

const item = (o: Partial<Item>): Item => ({ id: "i", workspaceId: "w", createdBy: "u", proposalId: null, title: "T", detail: null, status: "open", ownerName: null, dueDate: "2026-12-09", hrFunction: "benefits", sealed: false, sourceQuote: "q", project: "P", ...o });

describe("googleEventId", () => {
  it("is stable, base32hex and long enough", async () => {
    const a = await googleEventId("card-1");
    expect(a).toBe(await googleEventId("card-1"));
    expect(a).not.toBe(await googleEventId("card-2"));
    expect(a).toMatch(/^[a-v0-9]{5,1024}$/);
  });
});

describe("cardsForGoogle", () => {
  it("sends open, dated, standard cards only; never a sealed one", () => {
    const out = cardsForGoogle([item({ id: "a", ownerName: "Elena" }), item({ id: "s", sealed: true, title: "Secret" }), item({ id: "d", status: "done" }), item({ id: "n", dueDate: null })]);
    expect(out.map((c) => c.uid)).toEqual(["card-a"]);
    expect(JSON.stringify(out)).not.toContain("Secret");
    expect(out[0].description).toContain("Owner: Elena");
    expect(JSON.stringify(out)).not.toContain("q");
  });
});

describe("parseSyncCards", () => {
  it("accepts a clean list and refuses junk", () => {
    expect(parseSyncCards({ cards: [{ uid: "card-a", title: "x", date: "2026-12-09" }] })).toHaveLength(1);
    expect(parseSyncCards({ cards: [{ uid: "a b", title: "x", date: "2026-12-09" }] })).toBeNull();
    expect(parseSyncCards({ cards: [{ uid: "a", title: "x", date: "tomorrow" }] })).toBeNull();
    expect(parseSyncCards({})).toBeNull();
    expect(parseSyncCards(null)).toBeNull();
  });
  it("nextDay rolls months and years", () => {
    expect(nextDay("2026-12-31")).toBe("2027-01-01");
  });
});

describe("parseSyncOptions", () => {
  it("keeps a sane reminder lead, allows none, and defaults otherwise", () => {
    expect(parseSyncOptions({ options: { alarm: 900, force: true } })).toEqual({ alarm: 900, force: true });
    expect(parseSyncOptions({ options: { alarm: null } })).toEqual({ alarm: null, force: false });
    expect(parseSyncOptions({ options: { alarm: -5 } }).alarm).toBe(900);
    expect(parseSyncOptions({ options: { alarm: 99999999 } }).alarm).toBe(900);
    expect(parseSyncOptions(null)).toEqual({ alarm: 900, force: false });
  });
});
