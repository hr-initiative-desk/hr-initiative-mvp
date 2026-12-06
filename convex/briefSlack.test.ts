/// <reference types="vite/client" />
// R-Tier 1 tests for convex/briefSlack.ts (contract K1 to K7 in its header).
import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { convexTest } from "convex-test";
import { makeFunctionReference } from "convex/server";
import { ConvexError } from "convex/values";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");
const newT = () => convexTest(schema, modules);
type T = ReturnType<typeof newT>;
type Who = { subject: string; name?: string; email?: string };
const ANA: Who = { subject: "ana", name: "Ana Ortiz", email: "ana@example.com" };
const BEN: Who = { subject: "ben", name: "Ben Okafor", email: "ben@example.com" };
// A made-up webhook, assembled at run time so secret scanners do not mistake it for a real one.
const FAKE = ["https://hooks.slack", ".com/services/", "T0ABCDEF1/", "B0ABCDEF2/", "abcdefghij", "klmnopqrstuvwx"].join("");
const HOOK = FAKE;
const as = (t: T, w: Who | null) => (w ? t.withIdentity(w) : t);
const m = (t: T, w: Who | null, fn: string, a: Record<string, unknown> = {}) => as(t, w).mutation(makeFunctionReference<"mutation">(fn), a);
const q = (t: T, w: Who | null, fn: string, a: Record<string, unknown> = {}) => as(t, w).query(makeFunctionReference<"query">(fn), a);
const act = (t: T, w: Who | null, fn: string) => as(t, w).action(makeFunctionReference<"action">(fn), {});
const tick = (t: T) => t.action(makeFunctionReference<"action">("briefSlack:tick"), {});
const save = (t: T, w: Who | null, webhook = HOOK, label = "#people-team", tz = "America/New_York") => m(t, w, "briefSlack:save", { webhook, label, tz, offsetMinutes: -300 });
const rows = (t: T) => t.run((ctx) => ctx.db.query("briefSlack").collect());

async function codeOf(p: Promise<unknown>): Promise<string | null> {
  try { await p; return null; } catch (e) {
    let data: unknown = e instanceof ConvexError ? e.data : (e as { data?: unknown })?.data;
    if (typeof data === "string") { try { data = JSON.parse(data); } catch { /* keep */ } }
    return ((data as { code?: unknown } | undefined)?.code as string) ?? `not a ConvexError: ${String(e)}`;
  }
}

async function desk(t: T) {
  await m(t, ANA, "desk:joinDemo");
  await m(t, BEN, "desk:joinDemo");
  await t.run(async (ctx) => {
    const ws = (await ctx.db.query("workspaces").first())!;
    const base = { workspaceId: ws._id, createdBy: "ana", proposalId: null, detail: null, status: "open" as const, dueDate: "2026-12-08", hrFunction: "Onboarding", project: null };
    await ctx.db.insert("items", { ...base, title: "Send the <!channel> laptop list", ownerName: "Ana Ortiz", sealed: false, sourceQuote: "Ana will send the laptop list by Tuesday" });
    await ctx.db.insert("items", { ...base, title: "SEALEDTITLE plan for Ben", ownerName: "Ben Okafor", sealed: true, sourceQuote: "SEALEDQUOTE" });
    await ctx.db.insert("items", { ...base, title: "FLAGGEDTITLE cover while Sam is on medical leave", ownerName: "Ben Okafor", sealed: false, sourceQuote: "FLAGGEDQUOTE" });
  });
}

let posts: { url: string; body: string }[] = [];
let answer: () => Response = () => new Response("ok", { status: 200 });
beforeEach(() => {
  posts = []; answer = () => new Response("ok", { status: 200 });
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => { posts.push({ url, body: String(init.body) }); return answer(); }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("K1 owner only", () => {
  it("members and signed-out callers cannot see or change it", async () => {
    const t = newT(); await desk(t);
    expect(await q(t, BEN, "briefSlack:mySlack")).toEqual({ owner: false });
    expect(await q(t, null, "briefSlack:mySlack")).toEqual({ owner: false });
    expect(await codeOf(save(t, BEN))).toBe("AccessDenied");
    expect(await codeOf(save(t, null))).toBe("AccessDenied");
    expect(await codeOf(m(t, BEN, "briefSlack:turnOff"))).toBe("AccessDenied");
    expect(await codeOf(act(t, BEN, "briefSlack:postNow"))).toBe("AccessDenied");
    expect(await rows(t)).toEqual([]);
  });
});

describe("K2 and K3 only Slack webhooks, and the link never comes back", () => {
  it("refuses anything that is not a Slack incoming webhook", async () => {
    const t = newT(); await desk(t);
    for (const h of ["", FAKE.replace("https:", "http:"), FAKE.replace("slack.com", "slack.com.evil.com"), `https://evil.com/?${FAKE}`, "https://hooks.slack.com/workflows/T0ABCDEF1/A0/1/x", "https://169.254.169.254/latest"]) {
      expect(await codeOf(save(t, ANA, h))).toBe("Invalid");
    }
    expect(await codeOf(save(t, ANA, HOOK, "  "))).toBe("Invalid");
    expect(posts).toEqual([]);
  });
  it("mySlack shows the label and last 4 only", async () => {
    const t = newT(); await desk(t);
    await save(t, ANA);
    const s = await q(t, ANA, "briefSlack:mySlack");
    expect(JSON.stringify(s)).not.toContain("hooks.slack.com");
    expect(s).toMatchObject({ owner: true, setup: { label: "#people-team", last4: "uvwx", enabled: true } });
  });
  it("an empty link keeps the saved one (label change only)", async () => {
    const t = newT(); await desk(t);
    await save(t, ANA);
    await save(t, ANA, "", "#hr-leads");
    expect((await rows(t))[0]).toMatchObject({ webhook: HOOK, label: "#hr-leads" });
  });
});

describe("K4 shared cards only, escaped", () => {
  it("posts once to the saved webhook, never sealed or flagged text, mentions neutralised", async () => {
    const t = newT(); await desk(t);
    await save(t, ANA);
    expect(await act(t, ANA, "briefSlack:postNow")).toEqual({ status: "sent", cards: 1 });
    expect(posts.length).toBe(1);
    expect(posts[0].url).toBe(HOOK);
    expect(posts[0].body).not.toMatch(/SEALED|FLAGGED|medical/);
    expect(posts[0].body).toContain("&lt;!channel&gt;");
    expect(posts[0].body).not.toContain("<!channel>");
    const log = JSON.stringify(await t.run((ctx) => ctx.db.query("briefMailLog").collect()));
    expect(log).not.toMatch(/laptop|hooks\.slack|SEALED/);
    expect(await q(t, ANA, "briefSlack:mySlack")).toMatchObject({ history: [{ kind: "now", status: "sent", label: "#people-team", cards: 1, held: 1 }] });
    // The email panel's history does not show Slack rows.
    expect(await q(t, ANA, "briefMail:mySetup")).toMatchObject({ history: [] });
  });
});

describe("K5 schedule", () => {
  it("Monday 8 AM owner time, once, not when off", async () => {
    const t = newT(); await desk(t);
    await save(t, ANA);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-07T12:03:00Z"));
    expect(await tick(t)).toBe(0);
    vi.setSystemTime(new Date("2026-12-07T13:03:00Z"));
    expect(await tick(t)).toBe(1);
    expect(await tick(t)).toBe(0);
    vi.setSystemTime(new Date("2026-12-14T13:03:00Z"));
    await m(t, ANA, "briefSlack:turnOff");
    expect(await tick(t)).toBe(0);
    expect(posts.length).toBe(1);
  });
  it("stops when the person who set it up is no longer an owner", async () => {
    const t = newT(); await desk(t);
    await m(t, ANA, "admin:setRole", { userId: "ben", role: "owner" });
    await save(t, ANA);
    await m(t, BEN, "admin:setRole", { userId: "ana", role: "member" });
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-07T13:03:00Z"));
    expect(await tick(t)).toBe(0);
  });
});

describe("K6 post now limits", () => {
  it("not while off, and parallel posts cannot pass 3 per hour", async () => {
    const t = newT(); await desk(t);
    expect(await codeOf(act(t, ANA, "briefSlack:postNow"))).toBe("Invalid");
    await save(t, ANA);
    const out = await Promise.all(Array.from({ length: 5 }, () => codeOf(act(t, ANA, "briefSlack:postNow"))));
    expect(out.filter((x) => x === null).length).toBe(3);
    expect(out.filter((x) => x === "RateLimited").length).toBe(2);
    // Email limits are separate.
    await m(t, ANA, "briefMail:save", { email: "a@example.com", tz: "UTC", offsetMinutes: 0 });
    expect(await codeOf(act(t, ANA, "briefMail:sendNow"))).toBeNull();
  });
});

describe("K7 a removed link turns it off", () => {
  it("404 from Slack switches the setup off and logs the code", async () => {
    const t = newT(); await desk(t);
    await save(t, ANA);
    answer = () => new Response("no_service", { status: 404 });
    expect(await act(t, ANA, "briefSlack:postNow")).toEqual({ status: "failed", cards: 1 });
    expect((await rows(t))[0].enabled).toBe(false);
    const log = (await t.run((ctx) => ctx.db.query("briefMailLog").collect())).find((g) => g.kind === "now")!;
    expect(log).toMatchObject({ status: "failed", error: "no_service", channel: "slack" });
  });
  it("a 500 does not switch it off", async () => {
    const t = newT(); await desk(t);
    await save(t, ANA);
    answer = () => new Response("oops", { status: 500 });
    await act(t, ANA, "briefSlack:postNow");
    expect((await rows(t))[0].enabled).toBe(true);
  });
});
