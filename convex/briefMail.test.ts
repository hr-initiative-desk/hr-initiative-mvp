/// <reference types="vite/client" />
// R-Tier 1 tests for convex/briefMail.ts (contract B1 to B7 in its header). Written before the UI; the red lines first.
import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { convexTest } from "convex-test";
import { makeFunctionReference } from "convex/server";
import { ConvexError } from "convex/values";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");
const newT = () => convexTest(schema, modules);
type T = ReturnType<typeof newT>;
type Who = { subject: string; name?: string; email?: string };
const ANA: Who = { subject: "ana", name: "Ana Ortiz", email: "Ana@Example.com" }; // first in: owner
const BEN: Who = { subject: "ben", name: "Ben Okafor", email: "ben@example.com" }; // member
const as = (t: T, w: Who | null) => (w ? t.withIdentity(w) : t);
const m = (t: T, w: Who | null, fn: string, a: Record<string, unknown> = {}) => as(t, w).mutation(makeFunctionReference<"mutation">(fn), a);
const q = (t: T, w: Who | null, fn: string, a: Record<string, unknown> = {}) => as(t, w).query(makeFunctionReference<"query">(fn), a);
const act = (t: T, w: Who | null, fn: string, a: Record<string, unknown> = {}) => as(t, w).action(makeFunctionReference<"action">(fn), a);
const tick = (t: T) => t.action(makeFunctionReference<"action">("briefMail:tick"), {});

async function codeOf(p: Promise<unknown>): Promise<string | null> {
  try { await p; return null; } catch (e) {
    let data: unknown = e instanceof ConvexError ? e.data : (e as { data?: unknown })?.data;
    if (typeof data === "string") { try { data = JSON.parse(data); } catch { /* keep */ } }
    return ((data as { code?: unknown } | undefined)?.code as string) ?? `not a ConvexError: ${String(e)}`;
  }
}

type Setup = { owner: boolean; live?: boolean; myEmail?: string | null; setup?: { email: string; enabled: boolean; tz: string; next: string | null } | null; history?: { kind: string; status: string; cards: number; held: number; email: string }[] };

async function desk(t: T) {
  await m(t, ANA, "desk:joinDemo");
  await m(t, BEN, "desk:joinDemo");
  await t.run(async (ctx) => {
    const ws = (await ctx.db.query("workspaces").first())!;
    const base = { workspaceId: ws._id, createdBy: "ana", proposalId: null, detail: null, status: "open" as const, dueDate: "2026-12-08", hrFunction: "Onboarding", project: null };
    await ctx.db.insert("items", { ...base, title: "Send the new hire laptop list", ownerName: "Ana Ortiz", sealed: false, sourceQuote: "Ana will send the laptop list by Tuesday" });
    await ctx.db.insert("items", { ...base, title: "SEALEDTITLE plan for Ben", ownerName: "Ben Okafor", sealed: true, sourceQuote: "SEALEDQUOTE" });
    // Shared but the net flags it (medical leave): held, never named.
    await ctx.db.insert("items", { ...base, title: "FLAGGEDTITLE cover while Sam is on medical leave", ownerName: "Ben Okafor", sealed: false, sourceQuote: "FLAGGEDQUOTE" });
  });
}
const save = (t: T, w: Who | null, email = "brief@example.com", tz = "America/New_York", offsetMinutes = -300) => m(t, w, "briefMail:save", { email, tz, offsetMinutes });
const rows = (t: T) => t.run((ctx) => ctx.db.query("briefMail").collect());

let sent: { url: string; body: Record<string, unknown>; headers: Record<string, string> }[] = [];
beforeEach(() => {
  sent = [];
  delete process.env.RESEND_API_KEY;
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    sent.push({ url, body: JSON.parse(String(init.body)), headers: init.headers as Record<string, string> });
    return new Response(JSON.stringify({ id: "re_1" }), { status: 200 });
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); delete process.env.RESEND_API_KEY; });

describe("B1 owner only", () => {
  it("members, outsiders and signed-out callers cannot see or change it", async () => {
    const t = newT(); await desk(t);
    expect(await q(t, BEN, "briefMail:mySetup")).toEqual({ owner: false });
    expect(await q(t, null, "briefMail:mySetup")).toEqual({ owner: false });
    expect(await codeOf(save(t, BEN))).toBe("AccessDenied");
    expect(await codeOf(save(t, null))).toBe("AccessDenied");
    expect(await codeOf(m(t, BEN, "briefMail:turnOff"))).toBe("AccessDenied");
    expect(await codeOf(act(t, BEN, "briefMail:sendNow"))).toBe("AccessDenied");
    expect(await codeOf(act(t, null, "briefMail:sendNow"))).toBe("AccessDenied");
    expect(await rows(t)).toEqual([]);
  });
  it("a demoted owner loses it, a promoted member gains it", async () => {
    const t = newT(); await desk(t);
    await m(t, ANA, "admin:setRole", { userId: "ben", role: "owner" });
    expect(await codeOf(save(t, BEN))).toBeNull();
    await m(t, BEN, "admin:setRole", { userId: "ana", role: "member" });
    expect(await codeOf(save(t, ANA))).toBe("AccessDenied");
  });
});

describe("B2 nothing goes out until an owner types an address", () => {
  it("send now without an address is refused and sends nothing", async () => {
    const t = newT(); await desk(t);
    expect(await codeOf(act(t, ANA, "briefMail:sendNow"))).toBe("Invalid");
    process.env.RESEND_API_KEY = "re_test";
    await tick(t);
    expect(sent).toEqual([]);
  });
  it("bad addresses and time zones are refused; good ones are cleaned", async () => {
    const t = newT(); await desk(t);
    for (const e of ["", "not an email", "a@b", "x@y.com, z@w.com", "<a@b.com>", "a b@c.com"]) expect(await codeOf(save(t, ANA, e))).toBe("Invalid");
    expect(await codeOf(save(t, ANA, "ok@example.com", "Bad Zone!"))).toBe("Invalid");
    expect(await codeOf(save(t, ANA, "ok@example.com", "UTC", 9999))).toBe("Invalid");
    expect(await save(t, ANA, "  Brief@Example.COM ")).toEqual({ email: "brief@example.com" });
    const s = (await q(t, ANA, "briefMail:mySetup")) as Setup;
    expect(s.setup).toMatchObject({ email: "brief@example.com", enabled: true, tz: "America/New_York" });
    expect(s.myEmail).toBe("ana@example.com");
  });
  it("a new address gets a new unsubscribe token; the same address keeps it", async () => {
    const t = newT(); await desk(t);
    await save(t, ANA, "a@example.com");
    const t1 = (await rows(t))[0].token;
    await save(t, ANA, "a@example.com");
    expect((await rows(t))[0].token).toBe(t1);
    await save(t, ANA, "b@example.com");
    expect((await rows(t))[0].token).not.toBe(t1);
    expect((await rows(t)).length).toBe(1);
  });
});

describe("B3 and B5 the email is shared cards only; without a key it is a dry run", () => {
  it("dry run logs counts and calls no one", async () => {
    const t = newT(); await desk(t);
    await save(t, ANA);
    expect(await act(t, ANA, "briefMail:sendNow")).toEqual({ status: "dry_run", cards: 1 });
    expect(sent).toEqual([]);
    const s = (await q(t, ANA, "briefMail:mySetup")) as Setup;
    expect(s.live).toBe(false);
    expect(s.history?.[0]).toMatchObject({ kind: "now", status: "dry_run", cards: 1, held: 1, email: "brief@example.com" });
    // The log is counts only: no card text anywhere in the stored rows.
    const all = JSON.stringify(await t.run((ctx) => ctx.db.query("briefMailLog").collect()));
    expect(all).not.toMatch(/laptop|SEALED|FLAGGED/);
  });
  it("with a key it sends one email to the typed address only, never sealed or flagged text", async () => {
    const t = newT(); await desk(t);
    await save(t, ANA);
    process.env.RESEND_API_KEY = "re_test";
    expect(await act(t, ANA, "briefMail:sendNow")).toEqual({ status: "sent", cards: 1 });
    expect(sent.length).toBe(1);
    const b = sent[0].body as { to: string[]; html: string; text: string; subject: string; headers: Record<string, string> };
    expect(sent[0].url).toBe("https://api.resend.com/emails");
    expect(b.to).toEqual(["brief@example.com"]);
    const all = b.html + b.text + b.subject;
    expect(all).toContain("Send the new hire laptop list");
    expect(all).not.toMatch(/SEALED|FLAGGED|medical/);
    expect(b.headers["List-Unsubscribe"]).toMatch(/\/api\/brief\/unsubscribe\?t=[A-Za-z0-9_-]{43}>$/);
    expect(JSON.stringify(sent[0].headers)).toContain("Bearer re_test");
  });
  it("a provider error is logged as failed with a short code, never thrown at the owner", async () => {
    const t = newT(); await desk(t);
    await save(t, ANA);
    process.env.RESEND_API_KEY = "re_test";
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ name: "validation_error", message: "You can only send testing emails to your own email address" }), { status: 403 })));
    expect(await act(t, ANA, "briefMail:sendNow")).toEqual({ status: "failed", cards: 1 });
    const s = (await q(t, ANA, "briefMail:mySetup")) as Setup;
    expect(s.history?.[0]).toMatchObject({ status: "failed" });
    const log = (await t.run((ctx) => ctx.db.query("briefMailLog").collect()))[0];
    expect(log.error).toBe("validation_error");
  });
});

describe("B4 the schedule", () => {
  it("sends Monday 8 AM owner time once, not before, not twice, not when off", async () => {
    const t = newT(); await desk(t);
    await save(t, ANA); // America/New_York
    process.env.RESEND_API_KEY = "re_test";
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-07T12:02:00Z")); // Monday 7:02 AM in New York
    expect(await tick(t)).toBe(0);
    vi.setSystemTime(new Date("2026-12-07T13:02:00Z")); // 8:02 AM
    expect(await tick(t)).toBe(1);
    expect(sent.length).toBe(1);
    expect(sent[0].headers["Idempotency-Key"]).toMatch(/^brief-.+-2026-12-07$/);
    vi.setSystemTime(new Date("2026-12-07T14:02:00Z")); // 9:02 AM, already sent this week
    expect(await tick(t)).toBe(0);
    vi.setSystemTime(new Date("2026-12-14T13:02:00Z")); // next Monday
    await m(t, ANA, "briefMail:turnOff");
    expect(await tick(t)).toBe(0);
    expect(sent.length).toBe(1);
  });
  it("stops when the person who set it up is no longer an owner", async () => {
    const t = newT(); await desk(t);
    await m(t, ANA, "admin:setRole", { userId: "ben", role: "owner" });
    await save(t, ANA);
    await m(t, BEN, "admin:setRole", { userId: "ana", role: "member" });
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-07T13:02:00Z"));
    expect(await tick(t)).toBe(0);
  });
  it("a dry run also counts as this week's send", async () => {
    const t = newT(); await desk(t);
    await save(t, ANA, "brief@example.com", "Europe/London", 0);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-07T08:02:00Z"));
    expect(await tick(t)).toBe(1);
    expect(await tick(t)).toBe(0);
    expect(sent).toEqual([]);
  });
});

describe("B6 send now is rate limited", () => {
  it("not while the email is off", async () => {
    const t = newT(); await desk(t);
    await save(t, ANA);
    await m(t, ANA, "briefMail:turnOff");
    expect(await codeOf(act(t, ANA, "briefMail:sendNow"))).toBe("Invalid");
  });
  it("parallel sends cannot get past the limit", async () => {
    const t = newT(); await desk(t);
    await save(t, ANA);
    const out = await Promise.all(Array.from({ length: 6 }, () => codeOf(act(t, ANA, "briefMail:sendNow"))));
    expect(out.filter((x) => x === null).length).toBe(3);
    expect(out.filter((x) => x === "RateLimited").length).toBe(3);
  });
  it("3 per hour", async () => {
    const t = newT(); await desk(t);
    await save(t, ANA);
    for (let i = 0; i < 3; i++) expect(await codeOf(act(t, ANA, "briefMail:sendNow"))).toBeNull();
    expect(await codeOf(act(t, ANA, "briefMail:sendNow"))).toBe("RateLimited");
  });
});

describe("B7 the unsubscribe link", () => {
  it("turns it off and nothing else; junk tokens are ok: false", async () => {
    const t = newT(); await desk(t);
    await save(t, ANA);
    const token = (await rows(t))[0].token;
    expect(await m(t, null, "briefMail:unsubscribe", { token: "x".repeat(43) })).toEqual({ ok: false });
    expect(await m(t, null, "briefMail:unsubscribe", { token: "short" })).toEqual({ ok: false });
    expect(await m(t, null, "briefMail:unsubscribe", { token })).toEqual({ ok: true });
    const r = (await rows(t))[0];
    expect(r.enabled).toBe(false);
    expect(r.email).toBe("brief@example.com");
    expect(((await q(t, ANA, "briefMail:mySetup")) as Setup).history?.[0]).toMatchObject({ kind: "off" });
    // An owner cannot switch an opted-out address back on, and send now stops too.
    expect(await codeOf(save(t, ANA))).toBe("Conflict");
    expect(await codeOf(act(t, ANA, "briefMail:sendNow"))).toBe("Invalid");
    // Another address is fine, with a fresh token.
    await save(t, ANA, "other@example.com");
    expect((await rows(t))[0].token).not.toBe(token);
  });
  it("the person whose address it is can switch it back on, signed in with it", async () => {
    const t = newT(); await desk(t);
    await save(t, ANA, "ana@example.com");
    const token = (await rows(t))[0].token;
    await m(t, null, "briefMail:unsubscribe", { token });
    expect(await codeOf(save(t, ANA, "ana@example.com"))).toBeNull();
    const r = (await rows(t))[0];
    expect(r.enabled).toBe(true);
    expect(r.token).not.toBe(token);
  });
});
