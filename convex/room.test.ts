/// <reference types="vite/client" />
// R-Tier 1 tests for convex/room.ts (contract R1 to R5 in its header).
import { describe, it, expect } from "vitest";
import { convexTest } from "convex-test";
import { makeFunctionReference } from "convex/server";
import { ConvexError } from "convex/values";
import schema from "./schema";
import { CALLS_PER_HOUR } from "./room";

process.env.CLERK_JWT_ISSUER_DOMAIN = "https://brazen-cat-1.clerk.accounts.dev";
const modules = import.meta.glob("./**/*.ts");
const newT = () => convexTest(schema, modules);
type T = ReturnType<typeof newT>;
type Id = { subject: string; name?: string };
const ANA: Id = { subject: "ana", name: "Ana Ortiz" };
const BEN: Id = { subject: "ben", name: "Ben Okafor" };
const CY: Id = { subject: "cy", name: "Cy Moss" };
const EVE: Id = { subject: "eve", name: "Eve" }; // signed in, not on the desk

const as = (t: T, w: Id | null) => (w ? t.withIdentity(w) : t);
const m = (t: T, w: Id | null, fn: string, a: Record<string, unknown> = {}) => as(t, w).mutation(makeFunctionReference<"mutation">(fn), a);
const q = (t: T, w: Id | null, fn: string, a: Record<string, unknown> = {}) => as(t, w).query(makeFunctionReference<"query">(fn), a) as Promise<{ id: string; from: string; at: number; startsAt: number | null }[]>;
async function codeOf(p: Promise<unknown>): Promise<string | null> {
  try { await p; return null; } catch (e) {
    let data: unknown = e instanceof ConvexError ? e.data : (e as { data?: unknown })?.data;
    if (typeof data === "string") { try { data = JSON.parse(data); } catch { /* keep */ } }
    return ((data as { code?: string } | undefined)?.code) ?? String(e);
  }
}
async function desk(t: T) { for (const p of [ANA, BEN, CY]) await m(t, p, "desk:joinDemo"); }

describe("R1 only desk members invite, only desk members", () => {
  it("signed out, outsiders and invites to outsiders are refused", async () => {
    const t = newT(); await desk(t);
    expect(await codeOf(m(t, null, "room:invite", { to: ["ben"] }))).toBe("AccessDenied");
    expect(await codeOf(m(t, EVE, "room:invite", { to: ["ben"] }))).toBe("AccessDenied");
    expect(await codeOf(m(t, ANA, "room:invite", { to: ["eve"] }))).toBe("Invalid");
    expect(await q(t, EVE, "room:mine")).toEqual([]);
  });
});

describe("R2 the invite list is sane", () => {
  it("refuses empty, self, duplicates, too many and silly start times", async () => {
    const t = newT(); await desk(t);
    expect(await codeOf(m(t, ANA, "room:invite", { to: [] }))).toBe("Invalid");
    expect(await codeOf(m(t, ANA, "room:invite", { to: ["ana"] }))).toBe("Invalid");
    expect(await codeOf(m(t, ANA, "room:invite", { to: ["ben", "ben"] }))).toBe("Invalid");
    expect(await codeOf(m(t, ANA, "room:invite", { to: Array.from({ length: 21 }, (_, i) => `x${i}`) }))).toBe("Invalid");
    expect(await codeOf(m(t, ANA, "room:invite", { to: ["ben"], startsAt: Date.now() - 3_600_000 }))).toBe("Invalid");
    expect(await codeOf(m(t, ANA, "room:invite", { to: ["ben"], startsAt: Date.now() + 90 * 86_400_000 }))).toBe("Invalid");
  });
});

describe("R3 rate limit", () => {
  it("stops a sender after the hourly cap", async () => {
    const t = newT(); await desk(t);
    for (let i = 0; i < CALLS_PER_HOUR / 2; i++) await m(t, ANA, "room:invite", { to: ["ben", "cy"] });
    expect(await codeOf(m(t, ANA, "room:invite", { to: ["ben"] }))).toBe("RateLimited");
    expect(await codeOf(m(t, BEN, "room:invite", { to: ["ana"] }))).toBeNull();
  });
});

describe("R4 and R5 reading and answering", () => {
  it("each person sees only their own invites, with the sender's name and nothing else", async () => {
    const t = newT(); await desk(t);
    expect(await m(t, ANA, "room:invite", { to: ["ben"] })).toEqual({ sent: 1 });
    const ben = await q(t, BEN, "room:mine");
    expect(ben).toHaveLength(1);
    expect(Object.keys(ben[0]).sort()).toEqual(["at", "from", "id", "startsAt"]);
    expect(ben[0].from).toBe("Ana Ortiz");
    expect(await q(t, CY, "room:mine")).toEqual([]);
    expect(await q(t, ANA, "room:mine")).toEqual([]);
  });

  it("only the invitee can answer, and an answered invite is gone", async () => {
    const t = newT(); await desk(t);
    await m(t, ANA, "room:invite", { to: ["ben"] });
    const [call] = await q(t, BEN, "room:mine");
    expect(await codeOf(m(t, CY, "room:answer", { id: call.id }))).toBe("NotFound");
    expect(await codeOf(m(t, EVE, "room:answer", { id: call.id }))).toBe("NotFound");
    expect(await codeOf(m(t, BEN, "room:answer", { id: "nonsense" }))).toBe("NotFound");
    await m(t, BEN, "room:answer", { id: call.id });
    expect(await q(t, BEN, "room:mine")).toEqual([]);
  });

  it("a scheduled invite shows from a day before, not a week before", async () => {
    const t = newT(); await desk(t);
    await m(t, ANA, "room:invite", { to: ["ben"], startsAt: Date.now() + 7 * 86_400_000 });
    expect(await q(t, BEN, "room:mine")).toEqual([]);
    await m(t, ANA, "room:invite", { to: ["ben"], startsAt: Date.now() + 3_600_000 });
    const got = await q(t, BEN, "room:mine");
    expect(got).toHaveLength(1);
    expect(got[0].startsAt).toBeGreaterThan(Date.now());
  });

  it("someone removed from the desk stops seeing invites", async () => {
    const t = newT(); await desk(t);
    await m(t, ANA, "room:invite", { to: ["ben"] });
    await t.run(async (ctx) => { const r = (await ctx.db.query("members").collect()).find((x) => x.userId === "ben"); if (r) await ctx.db.delete(r._id); });
    expect(await q(t, BEN, "room:mine")).toEqual([]);
  });
});
