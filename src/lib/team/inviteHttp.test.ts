import { describe, it, expect } from "vitest";
import { handleInvite, handleRedeem, REDEEM_TICKET_DAYS, type Deps, type RedeemDeps } from "./inviteHttp";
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

describe("handleRedeem (a link with no sign-up ticket, Dec 6 bug)", () => {
  const TOK = `inv_${"a".repeat(43)}`;
  type Opts = { open?: boolean; owner?: boolean; errs?: { errors: { code: string }[] }[]; url?: string | null; lookupThrows?: boolean; recordErr?: string };
  function redeemFakes(opts: Opts = {}) {
    const made: Parameters<RedeemDeps["provider"]["create"]>[0][] = [];
    const log: string[] = [];
    const errs = [...(opts.errs ?? [])];
    const d: RedeemDeps = {
      origin: "https://desk.example",
      lookup: async () => { if (opts.lookupThrows) throw new Error("down"); return opts.open === false ? { open: false } : { open: true, email: "nia@example.com", name: "Nia", emailOnly: Boolean(opts.owner) }; },
      record: async (token, id) => { log.push(`record:${id}`); if (opts.recordErr) throw Object.assign(new Error("x"), { data: { code: opts.recordErr } }); },
      provider: {
        create: async (p) => { made.push(p); const e = errs.shift(); if (e) throw e; log.push("create"); return { id: "inv_2x", url: opts.url === undefined ? "https://x.clerk.accounts.dev/v1/tickets/accept?ticket=t" : opts.url }; },
        revoke: async (id) => { log.push(`revoke:${id}`); },
      },
    };
    return { d, made, log };
  }
  it("open member invite: a fresh ticket for the invited email, no email sent, short-lived, recorded, back to /join with the token", async () => {
    const f = redeemFakes();
    expect(await handleRedeem({ token: TOK }, f.d)).toEqual({ status: 200, body: { next: "go", url: "https://x.clerk.accounts.dev/v1/tickets/accept?ticket=t" } });
    expect(f.made).toEqual([{ emailAddress: "nia@example.com", redirectUrl: `https://desk.example/join?invite=${TOK}`, expiresInDays: REDEEM_TICKET_DAYS, notify: false, ignoreExisting: false }]);
    expect(f.log).toEqual(["create", "record:inv_2x"]);
  });
  it("owner invites never get a ticket from a link: only the email opens them", async () => {
    const f = redeemFakes({ owner: true });
    expect(await handleRedeem({ token: TOK }, f.d)).toEqual({ status: 200, body: { next: "email_only", email: "nia@example.com" } });
    expect(f.made).toEqual([]);
  });
  it("the invite closed or hit its cap while the ticket was made: the ticket is cancelled at once", async () => {
    const closed = redeemFakes({ recordErr: "NotFound" });
    expect(await handleRedeem({ token: TOK }, closed.d)).toEqual({ status: 200, body: { next: "closed" } });
    expect(closed.log).toEqual(["create", "record:inv_2x", "revoke:inv_2x"]);
    const capped = redeemFakes({ recordErr: "RateLimited" });
    expect((await handleRedeem({ token: TOK }, capped.d)).status).toBe(429);
    expect(capped.log).toContain("revoke:inv_2x");
  });
  it("the email already has an account: sign in, email filled in, no ticket made", async () => {
    const f = redeemFakes({ errs: [{ errors: [{ code: "form_identifier_exists" }] }] });
    expect(await handleRedeem({ token: TOK }, f.d)).toEqual({ status: 200, body: { next: "sign_in", email: "nia@example.com" } });
  });
  it("the emailed invitation is still pending: makes a second one anyway, still without email", async () => {
    const f = redeemFakes({ errs: [{ errors: [{ code: "duplicate_record" }] }] });
    expect((await handleRedeem({ token: TOK }, f.d)).body.next).toBe("go");
    expect(f.made.map((p) => [p.ignoreExisting, p.notify])).toEqual([[false, false], [true, false]]);
  });
  it("closed, malformed or missing tokens never reach the provider", async () => {
    for (const body of [{ token: "nope" }, {}, null, "x", { token: `inv_${"a".repeat(44)}` }]) {
      const f = redeemFakes();
      expect(await handleRedeem(body, f.d)).toEqual({ status: 200, body: { next: "closed" } });
      expect(f.made).toEqual([]);
    }
    const f = redeemFakes({ open: false });
    expect(await handleRedeem({ token: TOK }, f.d)).toEqual({ status: 200, body: { next: "closed" } });
    expect(f.made).toEqual([]);
  });
  it("provider or lookup trouble is an error, never a non-https link, and an unusable ticket is cancelled", async () => {
    expect((await handleRedeem({ token: TOK }, redeemFakes({ errs: [{ errors: [{ code: "boom" }] }] }).d)).status).toBe(502);
    const bad = redeemFakes({ url: "javascript:alert(1)" });
    expect((await handleRedeem({ token: TOK }, bad.d)).status).toBe(502);
    expect(bad.log).toContain("revoke:inv_2x");
    expect((await handleRedeem({ token: TOK }, redeemFakes({ url: null }).d)).status).toBe(502);
    expect((await handleRedeem({ token: TOK }, redeemFakes({ lookupThrows: true }).d)).status).toBe(502);
  });
});

describe("revoke and resend cancel every provider ticket (emailed and copied-link ones)", () => {
  it("revoke", async () => {
    const f = fakes();
    f.d.convex.mutation = async (fn) => (fn === "team:revokeInvite" ? { clerkId: "inv_a", clerkIds: ["inv_a", "inv_b", "inv_c"] } : null);
    const r = await handleInvite({ op: "revoke", id: "abc123" }, f.d);
    expect(r.body.providerOk).toBe(true);
    expect(f.provider).toEqual(["revoke:inv_a", "revoke:inv_b", "revoke:inv_c"]);
  });
  it("resend", async () => {
    const f = fakes();
    f.d.convex.mutation = async (fn) => (fn === "team:restartInvite" ? { id: "abc123", token: "inv_NEW", email: "n@e.co", oldClerkId: "inv_a", oldClerkIds: ["inv_a", "inv_b"] } : null);
    await handleInvite({ op: "resend", id: "abc123" }, f.d);
    expect(f.provider.slice(0, 2)).toEqual(["revoke:inv_a", "revoke:inv_b"]);
  });
});
