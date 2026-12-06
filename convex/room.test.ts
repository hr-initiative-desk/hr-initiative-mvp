/// <reference types="vite/client" />
// R-Tier 1 tests for convex/room.ts (contract R1 to R5 in its header).
import { describe, it, expect } from "vitest";
import { convexTest } from "convex-test";
import { makeFunctionReference } from "convex/server";
import { ConvexError } from "convex/values";
import schema from "./schema";
import { CALLS_PER_HOUR, OPEN_PER_PERSON } from "./room";

process.env.CLERK_JWT_ISSUER_DOMAIN = "https://brazen-cat-1.clerk.accounts.dev";
const modules = import.meta.glob("./**/*.ts");
const newT = () => convexTest(schema, modules);
type T = ReturnType<typeof newT>;
type Id = { subject: string; name?: string; email?: string; emailVerified?: boolean };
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

describe("R3b no stacking on one person", () => {
  it("asking the same person again refreshes one invite", async () => {
    const t = newT(); await desk(t);
    await m(t, ANA, "room:invite", { to: ["ben"] });
    await m(t, ANA, "room:invite", { to: ["ben"] });
    expect(await q(t, BEN, "room:mine")).toHaveLength(1);
  });
  it("one person holds at most OPEN_PER_PERSON open invites from everyone", async () => {
    const t = newT(); await desk(t);
    const many = Array.from({ length: OPEN_PER_PERSON }, (_, i) => ({ subject: `p${i}`, name: `P${i}` }));
    for (const p of many) { await m(t, p, "desk:joinDemo"); await m(t, p, "room:invite", { to: ["ben"] }); }
    expect(await codeOf(m(t, ANA, "room:invite", { to: ["ben"] }))).toBe("RateLimited");
  });
  it("one sender can keep at most two invites waiting with one person", async () => {
    const t = newT(); await desk(t);
    await m(t, ANA, "room:invite", { to: ["ben"], startsAt: Date.now() + 3_600_000 });
    await m(t, ANA, "room:invite", { to: ["ben"], startsAt: Date.now() + 7_200_000 });
    expect(await codeOf(m(t, ANA, "room:invite", { to: ["ben"], startsAt: Date.now() + 10_800_000 }))).toBe("RateLimited");
  });
  it("invites past their window never block a person, and are closed", async () => {
    const t = newT(); await desk(t);
    await t.run(async (ctx) => {
      const ws = (await ctx.db.query("workspaces").collect())[0];
      for (let i = 0; i < 15; i++) await ctx.db.insert("roomCalls", { workspaceId: ws._id, from: `old${i}`, fromName: "Old", to: "ben", at: Date.now() - 5 * 3_600_000, startsAt: null, answeredAt: null });
    });
    expect(await q(t, BEN, "room:mine")).toEqual([]);
    expect(await codeOf(m(t, ANA, "room:invite", { to: ["ben"] }))).toBeNull();
    const open = await t.run(async (ctx) => (await ctx.db.query("roomCalls").collect()).filter((r) => r.answeredAt === null));
    expect(open.map((r) => r.from)).toEqual(["ana"]);
  });
  it("a list with one outsider inserts nothing", async () => {
    const t = newT(); await desk(t);
    expect(await codeOf(m(t, ANA, "room:invite", { to: ["ben", "eve"] }))).toBe("Invalid");
    expect(await t.run((ctx) => ctx.db.query("roomCalls").collect())).toEqual([]);
  });
  it("odd input is Invalid, and the audit row holds a count only", async () => {
    const t = newT(); await desk(t);
    expect(await codeOf(m(t, ANA, "room:invite", { to: ["ben"], startsAt: Number.NaN }))).toBe("Invalid");
    expect(await codeOf(m(t, ANA, "room:invite", { to: ["x".repeat(201)] }))).toBe("Invalid");
    await m(t, ANA, "room:invite", { to: ["ben", "cy"] });
    const log = (await t.run((ctx) => ctx.db.query("auditLog").collect())).filter((r) => r.action === "room.invite");
    expect(log.map((r) => [r.actor, r.ref])).toEqual([["ana", "2"]]);
  });
});

describe("R3 rate limit", () => {
  it("stops a sender after the hourly cap", async () => {
    const t = newT(); await desk(t);
    // Resends refresh one row, but they still count toward the hourly limit.
    for (let i = 0; i < CALLS_PER_HOUR; i++) await m(t, ANA, "room:invite", { to: ["ben"] });
    expect(await codeOf(m(t, ANA, "room:invite", { to: ["ben"] }))).toBe("RateLimited");
    expect(await codeOf(m(t, BEN, "room:invite", { to: ["ana"] }))).toBeNull();
  });
});

describe("R4 and R5 reading and answering", () => {
  it("each person sees only their own invites, with the sender's name and nothing else", async () => {
    const t = newT(); await desk(t);
    expect(await m(t, ANA, "room:invite", { to: ["ben"] })).toEqual({ sent: 1, emailed: 0 });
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

  it("returns open scheduled invites with their start (the client decides when they show)", async () => {
    const t = newT(); await desk(t);
    const at = Date.now() + 7 * 86_400_000;
    await m(t, ANA, "room:invite", { to: ["ben"], startsAt: at });
    const got = await q(t, BEN, "room:mine");
    expect(got).toHaveLength(1);
    expect(got[0].startsAt).toBe(at);
  });

  it("a removed sender's invites stop showing", async () => {
    const t = newT(); await desk(t);
    await m(t, ANA, "room:invite", { to: ["ben"] });
    await t.run(async (ctx) => { const r = (await ctx.db.query("members").collect()).find((x) => x.userId === "ana"); if (r) await ctx.db.delete(r._id); });
    expect(await q(t, BEN, "room:mine")).toEqual([]);
  });

  it("many answered invites never hide an open one", async () => {
    const t = newT(); await desk(t);
    await m(t, ANA, "room:invite", { to: ["ben"], startsAt: Date.now() + 86_400_000 });
    await t.run(async (ctx) => {
      const ws = (await ctx.db.query("workspaces").collect())[0];
      for (let i = 0; i < 120; i++) await ctx.db.insert("roomCalls", { workspaceId: ws._id, from: "cy", fromName: "Cy", to: "ben", at: Date.now() + i, startsAt: null, answeredAt: Date.now() });
    });
    expect(await q(t, BEN, "room:mine")).toHaveLength(1);
  });

  it("answering twice changes nothing", async () => {
    const t = newT(); await desk(t);
    await m(t, ANA, "room:invite", { to: ["ben"] });
    const [call] = await q(t, BEN, "room:mine");
    await m(t, BEN, "room:answer", { id: call.id });
    const first = await t.run(async (ctx) => (await ctx.db.query("roomCalls").collect())[0].answeredAt);
    await m(t, BEN, "room:answer", { id: call.id });
    expect(await t.run(async (ctx) => (await ctx.db.query("roomCalls").collect())[0].answeredAt)).toBe(first);
  });

  it("someone removed from the desk stops seeing invites", async () => {
    const t = newT(); await desk(t);
    await m(t, ANA, "room:invite", { to: ["ben"] });
    await t.run(async (ctx) => { const r = (await ctx.db.query("members").collect()).find((x) => x.userId === "ben"); if (r) await ctx.db.delete(r._id); });
    expect(await q(t, BEN, "room:mine")).toEqual([]);
  });
});

describe("R6 email", () => {
  const BENV = { ...BEN, email: "ben@example.com", emailVerified: true };
  const emails = (t: T) => t.run(async (ctx) => (await ctx.db.query("auditLog").collect()).filter((r) => r.action === "room.email"));

  it("emails only people who signed in with a verified email, and only when asked", async () => {
    const t = newT(); await desk(t);
    await m(t, ANA, "room:invite", { to: ["ben"], email: true });
    expect(await emails(t)).toHaveLength(0); // Ben never said hello: no address on file
    const [first] = await q(t, BEN, "room:mine");
    await m(t, BEN, "room:answer", { id: first.id });
    await m(t, { ...BEN, email: "ben@example.com", emailVerified: false }, "room:hello");
    expect(await t.run((ctx) => ctx.db.query("roomEmails").collect())).toEqual([]);
    await m(t, BENV, "room:hello");
    await m(t, ANA, "room:invite", { to: ["cy"], email: true });
    await m(t, ANA, "room:invite", { to: ["ben"], startsAt: Date.now() + 3_600_000 });
    expect(await emails(t)).toHaveLength(0); // Cy has no address; the second send did not ask for email
    await m(t, ANA, "room:invite", { to: ["ben"], startsAt: Date.now() + 7_200_000, email: true });
    const log = await emails(t);
    expect(log.map((r) => [r.actor, r.ref])).toEqual([["ana", "queued"]]);
  });

  it("a sign-in with no email_verified claim is not kept, nor is someone off the desk", async () => {
    const t = newT(); await desk(t);
    await m(t, { ...BEN, email: "ben@example.com" }, "room:hello");
    await m(t, { ...EVE, email: "eve@example.com", emailVerified: true }, "room:hello");
    expect(await t.run((ctx) => ctx.db.query("roomEmails").collect())).toEqual([]);
  });

  it("one email per person per 15 minutes, from everyone; the in-app invite still goes", async () => {
    const t = newT(); await desk(t);
    await m(t, BENV, "room:hello");
    expect(await m(t, ANA, "room:invite", { to: ["ben"], email: true })).toEqual({ sent: 1, emailed: 1 });
    expect(await m(t, CY, "room:invite", { to: ["ben"], email: true })).toEqual({ sent: 1, emailed: 0 });
    expect(await q(t, BEN, "room:mine")).toHaveLength(2);
  });

  it("a resend refreshes without emailing again", async () => {
    const t = newT(); await desk(t);
    await m(t, BENV, "room:hello");
    await m(t, ANA, "room:invite", { to: ["ben"], email: true });
    await m(t, ANA, "room:invite", { to: ["ben"], email: true });
    expect(await emails(t)).toHaveLength(1);
  });

  it("the link in the email turns it off, and only that", async () => {
    const t = newT(); await desk(t);
    await m(t, BENV, "room:hello");
    const [row] = await t.run((ctx) => ctx.db.query("roomEmails").collect());
    expect(await m(t, null, "room:unsubscribe", { token: "x" })).toEqual({ ok: false });
    expect(await m(t, null, "room:unsubscribe", { token: row.token })).toEqual({ ok: true });
    await m(t, BENV, "room:hello"); // same address: stays off
    await m(t, ANA, "room:invite", { to: ["ben"], email: true });
    expect(await emails(t)).toHaveLength(0);
    expect(await q(t, BEN, "room:mine")).toHaveLength(1); // the in-app invite still arrives
  });
});
