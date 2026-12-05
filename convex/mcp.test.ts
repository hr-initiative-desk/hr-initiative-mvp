/// <reference types="vite/client" />
// R-Tier 1 tests for convex/mcp.ts (contract M1 to M6 in its header), through convex-test's mock backend.
// Written before the module was wired into the route; each block names the rule it holds.
import { describe, it, expect } from "vitest";
import { convexTest } from "convex-test";
import { makeFunctionReference } from "convex/server";
import schema from "./schema";
import { createConvexRepo, type Transport } from "@/lib/data/convex";
import { world, proposal, OWNER, COLLEAGUE, INVITEE, STRANGER } from "@/lib/data/contract";

const modules = import.meta.glob("./**/*.ts");
const newT = () => convexTest(schema, modules);
type T = ReturnType<typeof newT>;
const as = (t: T, actor: string | null) => (actor === null ? t : t.withIdentity({ subject: actor, name: actor }));
const Q = (t: T, actor: string | null, name: string, args: Record<string, unknown> = {}) => as(t, actor).query(makeFunctionReference<"query">(name), args);
const M = (t: T, actor: string | null, name: string, args: Record<string, unknown> = {}) => as(t, actor).mutation(makeFunctionReference<"mutation">(name), args);

const tok = (c: string) => `hrid_${c.repeat(43).slice(0, 43)}`;
type Begin = { ok: boolean; code?: string; callId?: string; items?: { id: string; title: string; waitsOn: string | null }[]; proposals?: { id: string; title: string }[]; me?: string | null };

async function setup() {
  const t = newT();
  const transport: Transport = { query: (a, n, x) => Q(t, a, n, x), mutation: (a, n, x) => M(t, a, n, x) };
  const repo = createConvexRepo(transport);
  // Display names: joinDemo would store them; here the users table gets them directly.
  await t.run(async (ctx) => { for (const s of [OWNER, COLLEAGUE, INVITEE, STRANGER]) await ctx.db.insert("users", { subject: s, name: s }); });
  const w = await world(repo);
  await M(t, INVITEE, "desk:acceptInvite", { itemId: w.sealed.id });
  return { t, ...w };
}
const make = (t: T, actor: string, ws: string, token: string, scope: "read" | "propose" = "read", label = "Claude") =>
  M(t, actor, "mcp:createToken", { workspaceId: ws, label, scope, token });
const begin = (t: T, token: string, tool = "list_my_commitments") => M(t, null, "mcp:begin", { token, tool }) as Promise<Begin>;

describe("M1 tokens", () => {
  it("only a signed-in member can make one; only the hash is stored", async () => {
    const { t, ws } = await setup();
    await expect(make(t, null as unknown as string, ws.id, tok("a"))).rejects.toThrow();
    await expect(make(t, STRANGER, ws.id, tok("a"))).rejects.toThrow();
    await expect(make(t, OWNER, ws.id, "hrid_short")).rejects.toThrow();
    const made = await make(t, OWNER, ws.id, tok("a"), "read", "  Claude <b>desktop</b>  ") as { prefix: string; label: string };
    expect(made.prefix).toBe(tok("a").slice(0, 9));
    expect(made.label).toBe("Claude bdesktop/b");
    const rows = await t.run((ctx) => ctx.db.query("mcpTokens").collect());
    expect(JSON.stringify(rows)).not.toContain(tok("a"));
    expect(rows[0].hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("lists and revokes only the caller's own tokens; a revoked token stops working", async () => {
    const { t, ws } = await setup();
    const mine = await make(t, OWNER, ws.id, tok("a")) as { id: string };
    await make(t, COLLEAGUE, ws.id, tok("b"));
    expect((await Q(t, OWNER, "mcp:myTokens", { workspaceId: ws.id }) as unknown[]).length).toBe(1);
    expect(await Q(t, STRANGER, "mcp:myTokens", { workspaceId: ws.id })).toEqual([]);
    await expect(M(t, COLLEAGUE, "mcp:revokeToken", { tokenId: mine.id })).rejects.toThrow();
    expect((await begin(t, tok("a"))).ok).toBe(true);
    await M(t, OWNER, "mcp:revokeToken", { tokenId: mine.id });
    expect(await begin(t, tok("a"))).toEqual({ ok: false, code: "unauthorized" });
    expect(await Q(t, null, "mcp:check", { token: tok("a") })).toBe(false);
    expect(await Q(t, null, "mcp:check", { token: tok("b") })).toBe(true);
  });

  it("caps live tokens per person per desk and refuses a repeated token", async () => {
    const { t, ws } = await setup();
    for (let k = 0; k < 10; k++) await make(t, OWNER, ws.id, tok(String.fromCharCode(97 + k)));
    await expect(make(t, OWNER, ws.id, tok("z"))).rejects.toThrow();
    await expect(make(t, COLLEAGUE, ws.id, tok("a"))).rejects.toThrow();
  });
});

describe("M2 identity", () => {
  it("unknown, malformed and removed-member tokens are all the same 'unauthorized'", async () => {
    const { t, ws } = await setup();
    await make(t, COLLEAGUE, ws.id, tok("c"));
    expect(await begin(t, tok("q"))).toEqual({ ok: false, code: "unauthorized" });
    expect(await begin(t, "not a token")).toEqual({ ok: false, code: "unauthorized" });
    await t.run(async (ctx) => {
      const m = await ctx.db.query("members").withIndex("by_user", (q) => q.eq("userId", COLLEAGUE)).first();
      await ctx.db.delete(m!._id);
    });
    expect(await begin(t, tok("c"))).toEqual({ ok: false, code: "unauthorized" });
  });

  it("follows a reset desk to the desk that replaced it", async () => {
    const { t, ws } = await setup();
    await make(t, OWNER, ws.id, tok("a"));
    await t.run(async (ctx) => {
      const old = ctx.db.normalizeId("workspaces", ws.id)!;
      const next = await ctx.db.insert("workspaces", { name: "Fresh desk", ownerId: OWNER });
      await ctx.db.insert("members", { workspaceId: next, userId: OWNER, role: "owner" });
      await ctx.db.patch(old, { archivedAt: "2026-12-05T00:00:00Z", replacedBy: next });
    });
    const b = await begin(t, tok("a"));
    expect(b.ok).toBe(true);
    expect(b.items).toEqual([]);
  });
});

describe("M3 the sealed lane", () => {
  it("never returns a sealed item: not to its creator, not to an invitee, not to a colleague", async () => {
    const { t, ws, standard, sealed } = await setup();
    for (const [who, c] of [[OWNER, "o"], [INVITEE, "i"], [COLLEAGUE, "c"]] as const) {
      await make(t, who, ws.id, tok(c));
      const b = await begin(t, tok(c));
      const ids = b.items!.map((i) => i.id);
      expect(ids).toContain(standard.id);
      expect(ids).not.toContain(sealed.id);
      expect(JSON.stringify(b)).not.toContain(sealed.title);
      expect(JSON.stringify(b)).not.toContain(sealed.sourceQuote);
    }
  });

  it("hides a sealed blocker and never counts a sealed proposal", async () => {
    const { t, repo, ws, standard } = await setup();
    // Point the shared card at a sealed one directly in the store (the desk itself refuses this link).
    await t.run(async (ctx) => {
      const sealedRow = (await ctx.db.query("items").collect()).find((i) => i.sealed)!;
      await ctx.db.patch(ctx.db.normalizeId("items", standard.id)!, { waitsOn: sealedRow._id });
    });
    const meeting = await repo.saveMeeting(OWNER, ws.id, { title: "One to one", notes: "x", meetingDate: null });
    await repo.saveProposals(OWNER, meeting.id, [proposal({ title: "Book the offsite room" }), proposal({ title: "Review Dana's pay", sensitivity: { level: "sealed", categories: ["pay"], reason: "Pay." } })]);
    await make(t, OWNER, ws.id, tok("o"));
    const b = await begin(t, tok("o"), "whats_waiting_on_me");
    expect(b.items!.find((i) => i.id === standard.id)!.waitsOn).toBeNull();
    expect(b.proposals!.map((p) => p.title)).toEqual(["Book the offsite room"]);
  });

  it("a colleague's token never sees another person's open proposals", async () => {
    const { t, repo, ws } = await setup();
    const meeting = await repo.saveMeeting(OWNER, ws.id, { title: "Planning", notes: "x", meetingDate: null });
    await repo.saveProposals(OWNER, meeting.id, [proposal({ title: "Owner only proposal" })]);
    await make(t, COLLEAGUE, ws.id, tok("c"));
    expect((await begin(t, tok("c"), "whats_waiting_on_me")).proposals).toEqual([]);
  });
});

describe("M4 writes are proposals only", () => {
  it("a read-only token cannot propose", async () => {
    const { t, ws } = await setup();
    await make(t, OWNER, ws.id, tok("r"), "read");
    expect(await begin(t, tok("r"), "propose_items")).toEqual({ ok: false, code: "read_only" });
    expect(await M(t, null, "mcp:propose", { token: tok("r"), title: "x", notes: "x", meetingDate: null, clientKey: "k", proposals: [proposal()] })).toEqual({ ok: false, code: "read_only" });
  });

  it("propose lands open proposals for the token's person, seals by the net, echoes only standard ones, and never repeats", async () => {
    const { t, repo, ws } = await setup();
    await make(t, OWNER, ws.id, tok("p"), "propose");
    const args = { token: tok("p"), title: "From Claude", notes: "notes", meetingDate: "2026-12-05", clientKey: "abc", proposals: [
      proposal({ title: "Order badges for new starters", source_quote: "Order badges for new starters." }),
      proposal({ title: "Talk to Sam about his medical leave", source_quote: "Sam's medical leave starts Monday.", owner: { name: null, status: "missing", evidence: null } }),
    ] };
    const out = await M(t, null, "mcp:propose", args) as { ok: true; proposals: { title: string }[]; repeated: boolean };
    expect(out.ok).toBe(true);
    expect(out.proposals.map((p) => p.title)).toEqual(["Order badges for new starters"]);
    const open = await repo.listProposals(OWNER, ws.id, { status: "open" });
    expect(open.filter((p) => p.data.title.startsWith("Talk to Sam"))[0].data.sensitivity.level).toBe("sealed");
    expect((await repo.listItems(OWNER, ws.id)).some((i) => i.title.startsWith("Order badges"))).toBe(false);
    const again = await M(t, null, "mcp:propose", args) as { repeated: boolean };
    expect(again.repeated).toBe(true);
    expect((await repo.listProposals(OWNER, ws.id, { status: "open" })).length).toBe(open.length);
  });

  it("refuses a malformed proposal without writing anything", async () => {
    const { t, repo, ws } = await setup();
    await make(t, OWNER, ws.id, tok("p"), "propose");
    const before = (await repo.listMeetings(OWNER, ws.id)).length;
    expect(await M(t, null, "mcp:propose", { token: tok("p"), title: "x", notes: "x", meetingDate: null, clientKey: "k", proposals: [{ title: "no" }] })).toEqual({ ok: false, code: "invalid" });
    expect((await repo.listMeetings(OWNER, ws.id)).length).toBe(before);
  });
});

describe("M5 limits and M6 activity", () => {
  it("allows 60 calls a minute per token", async () => {
    const { t, ws } = await setup();
    await make(t, OWNER, ws.id, tok("a"));
    for (let k = 0; k < 60; k++) expect((await begin(t, tok("a"))).ok).toBe(true);
    expect(await begin(t, tok("a"))).toEqual({ ok: false, code: "rate_limited" });
  });

  it("logs tool, outcome and a count only, visible only to the token's person; finish needs the same token", async () => {
    const { t, ws } = await setup();
    await make(t, OWNER, ws.id, tok("a"), "read", "Claude Desktop");
    await make(t, COLLEAGUE, ws.id, tok("c"));
    const b = await begin(t, tok("a"));
    await M(t, null, "mcp:finish", { token: tok("c"), callId: b.callId, ok: true, count: 99 });
    await M(t, null, "mcp:finish", { token: tok("a"), callId: b.callId, ok: true, count: 3 });
    const calls = await Q(t, OWNER, "mcp:myCalls", { workspaceId: ws.id }) as Record<string, unknown>[];
    expect(calls).toHaveLength(1);
    expect(Object.keys(calls[0]).sort()).toEqual(["app", "at", "count", "id", "ok", "tool"]);
    expect(calls[0]).toMatchObject({ tool: "list_my_commitments", ok: true, count: 3, app: "Claude Desktop" });
    expect(await Q(t, COLLEAGUE, "mcp:myCalls", { workspaceId: ws.id })).toEqual([]);
  });
});
