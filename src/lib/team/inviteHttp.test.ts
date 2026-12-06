import { describe, it, expect } from "vitest";
import { handleInvite, type Deps } from "./inviteHttp";
import { cleanEmail, cleanInviteTitle, inviteMessage, landingUrl, newInviteToken, TOKEN } from "./invite";

function fakes(opts: { createErr?: { errors: { code: string }[] }[]; convexErr?: string } = {}) {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const provider: string[] = [];
  const errs = [...(opts.createErr ?? [])];
  const d: Deps = {
    origin: "https://desk.example",
    convex: {
      mutation: async (fn, args) => {
        calls.push({ fn, args });
        if (opts.convexErr) throw Object.assign(new Error("x"), { data: { code: opts.convexErr } });
        if (fn === "team:startInvite") return { id: "abc123", token: "inv_TOKEN", email: "nia@example.com" };
        if (fn === "team:restartInvite") return { id: "abc123", token: "inv_NEW", email: "nia@example.com", oldClerkId: "inv_old" };
        if (fn === "team:revokeInvite") return { clerkId: "inv_old" };
        return null;
      },
    },
    provider: {
      create: async (p) => { provider.push(`create:${p.ignoreExisting}:${p.redirectUrl}`); const e = errs.shift(); if (e) throw e; return { id: "inv_2x", url: "https://accounts.example/sign-up?__clerk_ticket=t" }; },
      revoke: async (id) => { provider.push(`revoke:${id}`); },
    },
  };
  return { d, calls, provider };
}

describe("handleInvite", () => {
  it("create: starts in Convex, asks the provider with our landing link, attaches the provider's link", async () => {
    const f = fakes();
    const r = await handleInvite({ op: "create", email: "nia@example.com", name: "Nia", role: "owner", title: null }, f.d);
    expect(r).toEqual({ status: 200, body: { id: "abc123", link: "https://accounts.example/sign-up?__clerk_ticket=t", emailed: true, existing: false } });
    expect(f.provider).toEqual(["create:false:https://desk.example/join?invite=inv_TOKEN"]);
    expect(f.calls.map((c) => c.fn)).toEqual(["team:startInvite", "team:attachInvite"]);
    expect(f.calls[0].args.role).toBe("owner");
  });
  it("any role other than owner is sent as member", async () => {
    const f = fakes();
    await handleInvite({ op: "create", email: "a@b.co", name: "A", role: "superadmin" }, f.d);
    expect(f.calls[0].args.role).toBe("member");
  });
  it("someone with an account already gets our own link and no email", async () => {
    const f = fakes({ createErr: [{ errors: [{ code: "form_identifier_exists" }] }] });
    const r = await handleInvite({ op: "create", email: "a@b.co", name: "A" }, f.d);
    expect(r.body).toMatchObject({ emailed: false, existing: true, link: "https://desk.example/join?invite=inv_TOKEN" });
  });
  it("an older provider invitation is replaced by a fresh one", async () => {
    const f = fakes({ createErr: [{ errors: [{ code: "duplicate_record" }] }] });
    const r = await handleInvite({ op: "create", email: "a@b.co", name: "A" }, f.d);
    expect(r.status).toBe(200);
    expect(f.provider.map((p) => p.split(":")[1])).toEqual(["false", "true"]);
  });
  it("a provider failure marks the invite failed and says so", async () => {
    const f = fakes({ createErr: [{ errors: [{ code: "boom" }] }] });
    const r = await handleInvite({ op: "create", email: "a@b.co", name: "A" }, f.d);
    expect(r).toEqual({ status: 502, body: { error: "provider" } });
    expect(f.calls.map((c) => c.fn)).toContain("team:failInvite");
  });
  it("resend revokes the old provider invitation; revoke revokes it too", async () => {
    const f = fakes();
    await handleInvite({ op: "resend", id: "abc123" }, f.d);
    await handleInvite({ op: "revoke", id: "abc123" }, f.d);
    expect(f.provider).toEqual(["revoke:inv_old", "create:false:https://desk.example/join?invite=inv_NEW", "revoke:inv_old"]);
  });
  it("a provider that fails to revoke is reported, not hidden", async () => {
    const f = fakes();
    f.d.provider.revoke = async () => { throw new Error("down"); };
    const r = await handleInvite({ op: "revoke", id: "abc123" }, f.d);
    expect(r.body).toMatchObject({ revoked: true, providerOk: false });
  });
  it("maps Convex refusals to HTTP codes and never calls the provider", async () => {
    for (const [code, status] of [["AccessDenied", 403], ["RateLimited", 429], ["Invalid", 400], ["Conflict", 409]] as const) {
      const f = fakes({ convexErr: code });
      expect((await handleInvite({ op: "create", email: "a@b.co", name: "A" }, f.d)).status).toBe(status);
      expect(f.provider).toEqual([]);
    }
  });
  it("refuses unknown ops and odd ids", async () => {
    const f = fakes();
    expect((await handleInvite({ op: "drop" }, f.d)).status).toBe(400);
    expect((await handleInvite({ op: "revoke", id: "../x" }, f.d)).status).toBe(400);
    expect((await handleInvite(null, f.d)).status).toBe(400);
  });
});

describe("invite helpers", () => {
  it("tokens are url-safe and match the pattern", () => {
    const t = newInviteToken();
    expect(TOKEN.test(t)).toBe(true);
    expect(newInviteToken()).not.toBe(t);
  });
  it("emails and titles", () => {
    expect(cleanEmail(" A.B+hr@Example.co.uk ")).toBe("a.b+hr@example.co.uk");
    expect(cleanEmail("a@b")).toBeNull();
    expect(cleanInviteTitle("")).toBeNull();
    expect(cleanInviteTitle("<>")).toBe("bad");
    expect(cleanInviteTitle("<b>")).toBe("b");
  });
  it("the chat message names the desk, role and link", () => {
    const msg = inviteMessage({ name: "Nia Brooks", role: "member" }, "People team", "https://x.example/a", "Mo");
    expect(msg).toContain("Hi Nia");
    expect(msg).toContain("https://x.example/a");
    expect(msg).not.toMatch(/[\u2013\u2014]/);
    expect(landingUrl("https://d.example/", "inv_a")).toBe("https://d.example/join?invite=inv_a");
  });
});
