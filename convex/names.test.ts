/// <reference types="vite/client" />
// R-Tier 1 tests for R24 (desk:setMyName, desk:myName) and R25 (title edits are owner only and audit-logged by id).
import { describe, it, expect } from "vitest";
import { convexTest } from "convex-test";
import { makeFunctionReference } from "convex/server";
import { ConvexError } from "convex/values";
import schema from "./schema";
import { proposal } from "@/lib/data/contract";

const modules = import.meta.glob("./**/*.ts");
const newT = () => convexTest(schema, modules);
type T = ReturnType<typeof newT>;

const ANA = "ana"; // owner
const BEN = "ben"; // member, signs in with a handle
const CY = "cy"; // member
const DEE = "dee"; // signed in, never joined
const NAMES: Record<string, string> = { [ANA]: "Ana Ortiz", [BEN]: "applications.ben", [CY]: "Cy Moore", [DEE]: "Dee Park" };

const as = (t: T, actor: string | null, name?: string) => (actor === null ? t : t.withIdentity({ subject: actor, name: name ?? NAMES[actor] ?? actor }));
const q = (t: T, actor: string | null, fn: string, args: Record<string, unknown> = {}) => as(t, actor).query(makeFunctionReference<"query">(fn), args);
const m = (t: T, actor: string | null, fn: string, args: Record<string, unknown> = {}, name?: string) => as(t, actor, name).mutation(makeFunctionReference<"mutation">(fn), args);

async function codeOf(p: Promise<unknown>): Promise<string | null> {
  try { await p; return null; } catch (e) {
    let data: unknown = e instanceof ConvexError ? e.data : (e as { data?: unknown })?.data;
    if (typeof data === "string") { try { data = JSON.parse(data); } catch { /* keep */ } }
    return ((data as { code?: string } | undefined)?.code) ?? String(e);
  }
}

type Profile = { name: string; title: string | null; areas: string[]; startDate: string | null; userId?: string | null };
const setMyName = (t: T, actor: string | null, wsId: string, name: string) => m(t, actor, "desk:setMyName", { workspaceId: wsId, name }) as Promise<{ name: string; previous: string | null }>;
const people = (t: T, actor: string) => q(t, actor, "admin:deskPeople") as Promise<{ userId: string; name: string }[]>;
const profiles = (t: T, actor: string, wsId: string) => q(t, actor, "desk:listProfiles", { workspaceId: wsId }) as Promise<Profile[]>;
const audit = (t: T) => t.run(async (ctx) => ctx.db.query("auditLog").collect());

/** ANA owns the desk; BEN and CY joined. One shareable card owned by "Ben Carter" and one by "Ana Ortiz". */
async function world(t: T) {
  const ws = (await m(t, ANA, "desk:joinDemo")) as { id: string };
  await m(t, BEN, "desk:joinDemo");
  await m(t, CY, "desk:joinDemo");
  const meeting = (await m(t, ANA, "desk:saveMeeting", { workspaceId: ws.id, title: "Sync", notes: "Ben Carter will book the room. Ana Ortiz sends the guide.", meetingDate: null })) as { id: string };
  const stored = (await m(t, ANA, "desk:saveProposals", { meetingId: meeting.id, proposals: [
    proposal({ title: "Book the room", source_quote: "Ben Carter will book the room.", owner: { name: "Ben Carter", status: "stated", evidence: "Ben Carter will" } }),
    proposal({ temp_id: "i2", title: "Send the guide", source_quote: "Ana Ortiz sends the guide.", owner: { name: "Ana Ortiz", status: "stated", evidence: "Ana Ortiz sends" } }),
  ] })) as { id: string }[];
  for (const p of stored) await m(t, ANA, "desk:acceptProposal", { proposalId: p.id });
  return ws.id;
}

describe("R24 your name", () => {
  it("a member sets their own name; teammates see it and a later sign-in does not put the handle back", async () => {
    const t = newT();
    const ws = await world(t);
    expect(await setMyName(t, BEN, ws, "  Ben   Carter ")).toEqual({ name: "Ben Carter", previous: "applications.ben", previousChosen: false, linked: null });
    expect((await people(t, ANA)).find((p) => p.userId === BEN)?.name).toBe("Ben Carter");
    expect(await q(t, BEN, "desk:myName")).toEqual({ name: "Ben Carter", chosen: true });
    await m(t, BEN, "desk:joinDemo");
    expect((await q(t, BEN, "desk:myName")) as { name: string }).toMatchObject({ name: "Ben Carter" });
  });

  it("may take a name that is on a card or an unlinked profile (the Akbari case), and changes no profile for it", async () => {
    const t = newT();
    const ws = await world(t);
    await setMyName(t, BEN, ws, "Ben Carter");
    expect(await profiles(t, ANA, ws)).toEqual([]);
  });

  it("never takes another member's display name, in any case", async () => {
    const t = newT();
    const ws = await world(t);
    expect(await codeOf(setMyName(t, BEN, ws, "cy moore"))).toBe("Conflict");
    expect((await q(t, BEN, "desk:myName")) as { name: string }).toMatchObject({ name: "applications.ben" });
  });

  it("never takes a name linked to someone else's account", async () => {
    const t = newT();
    const ws = await world(t);
    await m(t, CY, "desk:claimProfile", { workspaceId: ws, name: "Ben Carter", claim: true });
    expect(await codeOf(setMyName(t, BEN, ws, "Ben Carter"))).toBe("Conflict");
  });

  it("keeps the old name's cards: a real old name on a card gets linked to the account", async () => {
    const t = newT();
    const ws = await world(t);
    await setMyName(t, ANA, ws, "Ana O.");
    const list = await profiles(t, ANA, ws);
    expect(list.find((p) => p.name === "Ana Ortiz")?.userId).toBe(ANA);
  });

  it("undo puts the old name back, follows the sign-in name again, and lets go of the link it added", async () => {
    const t = newT();
    const ws = await world(t);
    const r = (await m(t, ANA, "desk:setMyName", { workspaceId: ws, name: "Ana O." })) as { name: string; previous: string; previousChosen: boolean; linked: string | null };
    expect(r).toMatchObject({ previous: "Ana Ortiz", previousChosen: false, linked: "Ana Ortiz" });
    await m(t, ANA, "desk:undoMyName", { workspaceId: ws, current: r.name, previous: r.previous, previousChosen: r.previousChosen, linked: r.linked });
    expect(await q(t, ANA, "desk:myName")).toEqual({ name: "Ana Ortiz", chosen: false });
    expect((await profiles(t, ANA, ws)).find((p) => p.name === "Ana Ortiz")?.userId ?? null).toBeNull();
  });

  it("undo never runs over a newer change", async () => {
    const t = newT();
    const ws = await world(t);
    const r = (await m(t, BEN, "desk:setMyName", { workspaceId: ws, name: "Ben Carter" })) as { name: string; previous: string; previousChosen: boolean; linked: string | null };
    await setMyName(t, BEN, ws, "Benjamin Carter");
    expect(await codeOf(m(t, BEN, "desk:undoMyName", { workspaceId: ws, current: r.name, previous: r.previous, previousChosen: r.previousChosen, linked: r.linked }))).toBe("Conflict");
  });

  it("undo cannot unlink someone else's profile", async () => {
    const t = newT();
    const ws = await world(t);
    await m(t, CY, "desk:claimProfile", { workspaceId: ws, name: "Ben Carter", claim: true });
    await setMyName(t, BEN, ws, "Benny");
    await m(t, BEN, "desk:undoMyName", { workspaceId: ws, current: "Benny", previous: "applications.ben", previousChosen: false, linked: "Ben Carter" });
    expect((await profiles(t, ANA, ws)).find((p) => p.name === "Ben Carter")?.userId).toBe(CY);
  });

  it("refuses look-alikes and a teammate's name with something added", async () => {
    const t = newT();
    const ws = await world(t);
    expect(await codeOf(setMyName(t, BEN, ws, "Cy M\u043eore"))).toBe("Conflict"); // Cyrillic o
    expect(await codeOf(setMyName(t, BEN, ws, "Cy Moore (owner)"))).toBe("Conflict");
    expect(await codeOf(setMyName(t, BEN, ws, "C.Y. Mo\u00f6re"))).toBe("Conflict");
  });

  it("refuses unusable names", async () => {
    const t = newT();
    const ws = await world(t);
    for (const bad of ["", "   ", "1234", "<>", "x".repeat(81)]) expect(await codeOf(setMyName(t, BEN, ws, bad))).toBe("AccessDenied");
    // Control and direction characters are stripped, not stored.
    expect((await setMyName(t, BEN, ws, "Ben‮ Carter\u0007")).name).toBe("Ben Carter");
  });

  it("is for signed-in members of that desk only", async () => {
    const t = newT();
    const ws = await world(t);
    expect(await codeOf(setMyName(t, null, ws, "Anyone"))).toBe("AccessDenied");
    expect(["AccessDenied", "NotFound"]).toContain(await codeOf(setMyName(t, DEE, ws, "Dee Park")));
    expect(await q(t, null, "desk:myName")).toBeNull();
  });

  it("is audit-logged by id only: no name in the row", async () => {
    const t = newT();
    const ws = await world(t);
    await setMyName(t, BEN, ws, "Ben Carter");
    const rows = (await audit(t)).filter((r) => r.action === "name.self");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ actor: BEN, ref: BEN });
    expect(JSON.stringify(rows[0])).not.toContain("Carter");
  });
});

describe("R25 titles", () => {
  const save = (t: T, actor: string, ws: string, p: Partial<Profile> & { name: string }) =>
    m(t, actor, "desk:upsertProfile", { workspaceId: ws, profile: { title: null, areas: [], startDate: null, ...p } });

  it("an owner changes a teammate's title; it is logged by the linked account id, never the name or title", async () => {
    const t = newT();
    const ws = await world(t);
    await save(t, ANA, ws, { name: "Cy Moore", title: "Benefits partner", userId: CY });
    await save(t, ANA, ws, { name: "Cy Moore", title: "People lead" });
    const list = await profiles(t, ANA, ws);
    expect(list.find((p) => p.name === "Cy Moore")).toMatchObject({ title: "People lead", userId: CY });
    const rows = (await audit(t)).filter((r) => r.action === "profile.title");
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.ref === CY && r.actor === ANA)).toBe(true);
    expect(JSON.stringify(rows)).not.toMatch(/People lead|Benefits|Cy Moore/);
  });

  it("logs nothing when the title did not change", async () => {
    const t = newT();
    const ws = await world(t);
    await save(t, ANA, ws, { name: "Ben Carter", title: "Coordinator" });
    await save(t, ANA, ws, { name: "Ben Carter", title: "Coordinator", areas: ["TA"] });
    expect((await audit(t)).filter((r) => r.action === "profile.title")).toHaveLength(1);
    expect((await audit(t)).find((r) => r.action === "profile.title")?.ref).toBe("unlinked");
  });

  it("a member cannot change anyone's title, their own included", async () => {
    const t = newT();
    const ws = await world(t);
    expect(await codeOf(save(t, BEN, ws, { name: "Ben Carter", title: "Chief" }))).toBe("AccessDenied");
    expect(await codeOf(save(t, CY, ws, { name: "Cy Moore", title: "Chief" }))).toBe("AccessDenied");
  });
});
