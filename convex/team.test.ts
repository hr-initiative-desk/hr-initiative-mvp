/// <reference types="vite/client" />
// R-Tier 1 tests for convex/team.ts (contract T1 to T6 in its header). Focus: privilege escalation and invite abuse.
import { describe, it, expect } from "vitest";
import { convexTest } from "convex-test";
import { makeFunctionReference } from "convex/server";
import { ConvexError } from "convex/values";
import schema from "./schema";
import { INVITES_PER_HOUR } from "@/lib/team/invite";

const modules = import.meta.glob("./**/*.ts");
const newT = () => convexTest(schema, modules);
type T = ReturnType<typeof newT>;
type Id = { subject: string; name?: string; email?: string; emailVerified?: boolean };

const ANA: Id = { subject: "ana", name: "Ana Ortiz", email: "ana@example.com" }; // first in: owner
const BEN: Id = { subject: "ben", name: "Ben Okafor", email: "ben@example.com" }; // plain member
const NEW: Id = { subject: "new", email: "nia@example.com", emailVerified: true }; // invited, no name in the sign-in
const EVE: Id = { subject: "eve", name: "Eve", email: "eve@example.com" }; // signed in, not invited

const as = (t: T, who: Id | null) => (who ? t.withIdentity(who) : t);
const m = (t: T, who: Id | null, fn: string, args: Record<string, unknown> = {}) => as(t, who).mutation(makeFunctionReference<"mutation">(fn), args);
const q = (t: T, who: Id | null, fn: string, args: Record<string, unknown> = {}) => as(t, who).query(makeFunctionReference<"query">(fn), args);

async function codeOf(p: Promise<unknown>): Promise<string | null> {
  try { await p; return null; } catch (e) {
    let data: unknown = e instanceof ConvexError ? e.data : (e as { data?: unknown })?.data;
    if (typeof data === "string") { try { data = JSON.parse(data); } catch { /* keep */ } }
    const code = (data as { code?: unknown } | undefined)?.code;
    expect(typeof code, `expected ConvexError with data.code, got: ${String(e)}`).toBe("string");
    return code as string;
  }
}

type Started = { id: string; token: string; email: string };
const start = (t: T, who: Id | null, a: Partial<{ email: string; name: string; role: string; title: string | null }> = {}) =>
  m(t, who, "team:startInvite", { email: "nia@example.com", name: "Nia Brooks", role: "member", title: "Benefits partner", ...a }) as Promise<Started>;
const roleOf = (t: T, subject: string) => t.run(async (ctx) => (await ctx.db.query("members").collect()).find((r) => r.userId === subject)?.role ?? null);
const audit = (t: T) => t.run((ctx) => ctx.db.query("auditLog").collect());

async function desk(t: T) {
  await m(t, ANA, "desk:joinDemo");
  await m(t, BEN, "desk:joinDemo");
}

describe("T1 only owners manage invites", () => {
  it("members, outsiders and signed-out callers cannot start, list, resend or revoke", async () => {
    const t = newT(); await desk(t);
    expect(await codeOf(start(t, BEN))).toBe("AccessDenied");
    expect(await codeOf(start(t, EVE))).toBe("AccessDenied");
    expect(await codeOf(start(t, null))).toBe("AccessDenied");
    const inv = await start(t, ANA);
    for (const fn of ["team:restartInvite", "team:revokeInvite", "team:failInvite"]) {
      expect(await codeOf(m(t, BEN, fn, { id: inv.id }))).toBe("AccessDenied");
    }
    expect(await codeOf(m(t, BEN, "team:attachInvite", { id: inv.id, clerkId: null, link: "https://evil.example/x", emailed: false }))).toBe("AccessDenied");
    expect(await q(t, BEN, "team:listInvites")).toEqual([]);
    expect(await q(t, null, "team:listInvites")).toEqual([]);
    expect((await q(t, ANA, "team:listInvites") as unknown[]).length).toBe(1);
  });

  it("owner power comes from the members role: a promoted member can invite, a demoted owner cannot", async () => {
    const t = newT(); await desk(t);
    await m(t, ANA, "admin:setRole", { userId: "ben", role: "owner" });
    expect(await codeOf(start(t, BEN, { email: "x@example.com" }))).toBeNull();
    await m(t, BEN, "admin:setRole", { userId: "ana", role: "member" });
    expect(await codeOf(start(t, ANA, { email: "y@example.com" }))).toBe("AccessDenied");
  });

  it("the list never carries the token or its hash", async () => {
    const t = newT(); await desk(t);
    const inv = await start(t, ANA);
    const text = JSON.stringify(await q(t, ANA, "team:listInvites"));
    expect(text).not.toContain(inv.token);
    expect(text).not.toContain("tokenHash");
  });
});

describe("T2 validation, duplicates and rate limits", () => {
  it("cleans the email and refuses junk", async () => {
    const t = newT(); await desk(t);
    expect((await start(t, ANA, { email: "  Nia@Example.COM " })).email).toBe("nia@example.com");
    for (const email of ["", "nia", "a@b", "a b@example.com", "<x>@example.com", "x@example.com​", `${"a".repeat(250)}@example.com`]) {
      expect(await codeOf(start(t, ANA, { email }))).toBe("Invalid");
    }
    expect(await codeOf(start(t, ANA, { email: "ok@example.com", name: "  " }))).toBe("Invalid");
    expect(await codeOf(start(t, ANA, { email: "ok@example.com", title: "x".repeat(81) }))).toBe("Invalid");
    await expect(start(t, ANA, { email: "ok@example.com", role: "admin" })).rejects.toThrow(/Validator/);
  });

  it("a second open invite for the same email is Conflict; after revoke it can be sent again", async () => {
    const t = newT(); await desk(t);
    const a = await start(t, ANA);
    expect(await codeOf(start(t, ANA, { email: "NIA@example.com" }))).toBe("Conflict");
    await m(t, ANA, "team:revokeInvite", { id: a.id });
    expect(await codeOf(start(t, ANA))).toBeNull();
  });

  it("an owner can send at most INVITES_PER_HOUR new or resent invites an hour", async () => {
    const t = newT(); await desk(t);
    for (let i = 0; i < INVITES_PER_HOUR; i++) await start(t, ANA, { email: `p${i}@example.com` });
    expect(await codeOf(start(t, ANA, { email: "late@example.com" }))).toBe("RateLimited");
  });
});

describe("T3 accept", () => {
  it("joins with the invite's role and title, once", async () => {
    const t = newT(); await desk(t);
    const inv = await start(t, ANA, { role: "owner" });
    const r = (await m(t, NEW, "team:acceptInvite", { token: inv.token })) as { role: string };
    expect(r.role).toBe("owner");
    expect(await roleOf(t, "new")).toBe("owner");
    const profiles = await t.run(async (ctx) => (await ctx.db.query("workspaces").first())!.profiles ?? []);
    expect(profiles.find((p) => p.name === "Nia Brooks")).toMatchObject({ title: "Benefits partner", userId: "new" });
    const users = await t.run((ctx) => ctx.db.query("users").collect());
    expect(users.find((u) => u.subject === "new")?.name).toBe("Nia Brooks");
    expect(await codeOf(m(t, NEW, "team:acceptInvite", { token: inv.token }))).toBe("NotFound"); // single use
  });

  it("an unknown, malformed, revoked, resent-away or expired token is NotFound", async () => {
    const t = newT(); await desk(t);
    expect(await codeOf(m(t, NEW, "team:acceptInvite", { token: "nope" }))).toBe("NotFound");
    expect(await codeOf(m(t, NEW, "team:acceptInvite", { token: `inv_${"A".repeat(43)}` }))).toBe("NotFound");
    const a = await start(t, ANA);
    await m(t, ANA, "team:revokeInvite", { id: a.id });
    expect(await codeOf(m(t, NEW, "team:acceptInvite", { token: a.token }))).toBe("NotFound");
    const b = await start(t, ANA);
    await m(t, ANA, "team:restartInvite", { id: b.id });
    expect(await codeOf(m(t, NEW, "team:acceptInvite", { token: b.token }))).toBe("NotFound");
    const c = await start(t, ANA, { email: "late@example.com" });
    await t.run(async (ctx) => { const row = (await ctx.db.query("deskInvites").collect()).find((r) => r.email === "late@example.com")!; await ctx.db.patch(row._id, { expiresAt: "2000-01-01T00:00:00.000Z" }); });
    expect(await codeOf(m(t, { subject: "late", email: "late@example.com" }, "team:acceptInvite", { token: c.token }))).toBe("NotFound");
  });

  it("a forwarded link does not work for someone signed in with another email", async () => {
    const t = newT(); await desk(t);
    const inv = await start(t, ANA, { role: "owner" });
    expect(await codeOf(m(t, EVE, "team:acceptInvite", { token: inv.token }))).toBe("AccessDenied");
    expect(await roleOf(t, "eve")).toBeNull();
  });

  it("never demotes, and signed-out callers are refused", async () => {
    const t = newT(); await desk(t);
    const inv = await start(t, ANA, { email: "ana@example.com", role: "member" });
    await m(t, ANA, "team:acceptInvite", { token: inv.token });
    expect(await roleOf(t, "ana")).toBe("owner");
    expect(await codeOf(m(t, null, "team:acceptInvite", { token: inv.token }))).toBe("AccessDenied");
  });
});

describe("T4 joinDemo matches an open invite by verified email", () => {
  it("sets the chosen role without the link", async () => {
    const t = newT(); await desk(t);
    await start(t, ANA, { role: "owner" });
    await m(t, NEW, "desk:joinDemo");
    expect(await roleOf(t, "new")).toBe("owner");
  });
  it("an unverified email is ignored and the person joins as a member", async () => {
    const t = newT(); await desk(t);
    await start(t, ANA, { role: "owner" });
    await m(t, { ...NEW, emailVerified: false }, "desk:joinDemo");
    expect(await roleOf(t, "new")).toBe("member");
  });
  it("people without an invite still join as members, never owners", async () => {
    const t = newT(); await desk(t);
    await m(t, EVE, "desk:joinDemo");
    expect(await roleOf(t, "eve")).toBe("member");
  });
});

describe("T5 audit log", () => {
  it("logs ids and actions only", async () => {
    const t = newT(); await desk(t);
    const a = await start(t, ANA);
    await m(t, ANA, "team:attachInvite", { id: a.id, clerkId: "inv_2abc", link: "https://accounts.example.com/sign-up?__clerk_ticket=x", emailed: true });
    await m(t, ANA, "team:restartInvite", { id: a.id });
    await m(t, ANA, "team:revokeInvite", { id: a.id });
    const rows = await audit(t);
    expect(rows.map((r) => r.action)).toEqual(["invite.create", "invite.resend", "invite.revoke"]);
    const text = JSON.stringify(rows);
    expect(text).not.toContain("nia@");
    expect(text).not.toContain("Nia");
    expect(text).not.toContain("Benefits");
  });
});

describe("T6 attach", () => {
  it("refuses links that are not https and ids that are not the provider's shape", async () => {
    const t = newT(); await desk(t);
    const a = await start(t, ANA);
    expect(await codeOf(m(t, ANA, "team:attachInvite", { id: a.id, clerkId: null, link: "javascript:alert(1)", emailed: false }))).toBe("Invalid");
    expect(await codeOf(m(t, ANA, "team:attachInvite", { id: a.id, clerkId: "x y", link: "https://ok.example/a", emailed: false }))).toBe("Invalid");
    expect(await codeOf(m(t, ANA, "team:attachInvite", { id: "garbage", clerkId: null, link: "https://ok.example/a", emailed: false }))).toBe("NotFound");
    const list = (await q(t, ANA, "team:listInvites")) as Array<{ link: string | null }>;
    expect(list[0].link).toBeNull();
  });
});
