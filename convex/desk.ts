// R-Tier 1. Every Convex function the app calls. Identity comes only from ctx.auth (Clerk JWT); there is no actor argument.
// Contract: the same rules R1 to R10 as src/lib/data/repo.ts, plus:
// C1 Unauthenticated calls: queries return [] or throw AccessDenied; mutations throw AccessDenied. Nothing is readable without a signed-in identity.
// C2 Errors are ConvexError with data { code: "AccessDenied" | "NotFound" | "Conflict" }. Malformed or foreign ids are NotFound, never a validation leak.
// C3 saveProposals re-validates each proposal with the Zod schema and re-runs the sensitivity net on the server (can only raise to sealed, adds flag sealed_by_net).
// C4 acceptProposal re-scans an edited title; a hit seals the new item.
// C5 myInvites returns only the caller's own pending invites as { itemId, from } with no title or other item fields.
// C6 joinDemo is idempotent: it creates the shared demo workspace on first call (caller becomes owner) and adds later callers as members. It also records the caller's display name.
// C7 listMembers returns { userId, name } for members of a workspace the caller belongs to, else [].
// C9 R17 waits on: setWaitsOn, and every item or event read hides a blocker the caller cannot read (or a sealed one behind a shared card).
// C8 Safe retries and races (R11 to R15): Conflict is ConvexError code "Conflict". Convex runs each mutation as one serializable
// transaction and retries it on a write conflict, so two submits with the same clientKey or two approvals of one proposal
// cannot both write: the second sees the first one's row and returns it (or throws Conflict).
import { mutation, query, type MutationCtx } from "./_generated/server";
import { v } from "convex/values";
import { z } from "zod";
import type { Doc, Id } from "./_generated/dataModel";
import { Item as ItemSchema } from "../src/lib/extraction/schema";
import { scanSensitivity } from "../src/lib/sensitivity";
import { isDemoKey, projectName, rolesOf, sourceIdOf, sourceOf } from "../src/lib/data/projects";
import { cleanAreas, isArea } from "../src/lib/data/areas";
import { isDay, withGoal } from "../src/lib/data/goals";
import { TEAM_COMPANY, companyName } from "../src/lib/data/company";
import { PROJECT_STATUSES, checkedProject, ownerName as cleanOwner, renameIn, takenBy, withInfo } from "../src/lib/data/projectInfo";
import { cleanProfile, cleanProfiles, upsertProfile as upsertInto } from "../src/lib/people/profiles";
import { claimInto, cleanDisplayName, nameTaken, normName } from "../src/lib/people/mine";
import { MAX_PROJECT } from "../src/lib/data/types";
import { applyInvite, inviteForEmail, nameFromInvite } from "./team";
import { canRead, fail, isMember, load, loadMaybe, memberWorkspace, readableItem, who, whoMaybe } from "./lib/access";

const status = v.union(v.literal("open"), v.literal("in_progress"), v.literal("done"));
const proposalStatus = v.union(v.literal("open"), v.literal("approved"), v.literal("rejected"));
const FLAGS = ["owner_not_in_text", "due_not_in_text", "quote_not_found", "date_unresolved", "sealed_by_net", "rasci_dropped", "review_meeting"] as const;
const ProposalSchema = ItemSchema.extend({ flags: z.array(z.enum(FLAGS)) }).strict();
const ITEM_FIELDS = ["title", "status", "ownerName", "dueDate", "sealed"] as const;
const UNDO_FIELDS = [...ITEM_FIELDS, "waitsOn", "hrFunction", "project"] as const;
type ItemField = (typeof UNDO_FIELDS)[number];
const now = () => new Date().toISOString();
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
// Size caps (review finding 2): one member must not be able to make the board unreadable for everyone.
const MAX = { name: 80, wsName: 120, meetingTitle: 120, notes: 30_000, proposalBytes: 8_000, proposals: 40, userId: 200 };
const tooLong = (s: string | null | undefined, n: number) => typeof s === "string" && s.length > n;

// Domain shapes (id, not _id), matching src/lib/data/types.ts.
const wsOut = (w: Doc<"workspaces">) => ({ id: w._id as string, name: w.name, ownerId: w.ownerId });
const meetingOut = (m: Doc<"meetings">) => ({ id: m._id as string, workspaceId: m.workspaceId as string, createdBy: m.createdBy, title: m.title, notes: m.notes, meetingDate: m.meetingDate, createdAt: m.createdAt, project: m.project ?? null, source: sourceOf(m.clientKey), sourceId: sourceIdOf(m.clientKey), ...(m.clientKey?.startsWith("mcp:") ? { fromApp: true } : {}), ...(isDemoKey(m.clientKey) ? { demo: true } : {}) });
const proposalOut = (p: Doc<"proposals">) => ({ id: p._id as string, meetingId: p.meetingId as string, workspaceId: p.workspaceId as string, createdBy: p.createdBy, status: p.status, data: p.data });
const itemOut = (i: Doc<"items">) => ({
  id: i._id as string, workspaceId: i.workspaceId as string, createdBy: i.createdBy, proposalId: i.proposalId as string | null,
  title: i.title, detail: i.detail, status: i.status, ownerName: i.ownerName, dueDate: i.dueDate, hrFunction: i.hrFunction, sealed: i.sealed, sourceQuote: i.sourceQuote,
  project: i.project ?? null, roles: i.roles ?? null, waitsOn: null as string | null,
});
type Ctx = Parameters<typeof canRead>[0];
/** R17: a blocker shows only when the caller can read it, and a standard item never points at a sealed one. */
async function shownBlocker(ctx: Ctx, me: string, i: Doc<"items">, raw: unknown): Promise<string | null> {
  if (typeof raw !== "string") return null;
  const b = await loadMaybe(ctx, "items", raw);
  if (!b || !(await canRead(ctx, me, b)) || (!i.sealed && b.sealed)) return null;
  return b._id as string;
}
const itemFor = async (ctx: Ctx, me: string, i: Doc<"items">) => ({ ...itemOut(i), waitsOn: await shownBlocker(ctx, me, i, i.waitsOn) });
/** Following the links `me` can see from `from` reaches `target` (or loops). Hidden links are never followed, so a refusal never reveals them. Fails closed at the cap. */
async function reaches(ctx: Ctx, me: string, from: Doc<"items">, target: Id<"items">) {
  const seen = new Set<string>();
  let cur: Doc<"items"> | null = from;
  for (let n = 0; cur; n++) {
    if (n >= 500) return true;
    if (cur._id === target) return true;
    if (seen.has(cur._id)) return false;
    seen.add(cur._id);
    const next = await shownBlocker(ctx, me, cur, cur.waitsOn);
    cur = next ? await loadMaybe(ctx, "items", next) : null;
  }
  return false;
}
/** Throws unless `me` may make item `i` wait on `b`: a card `me` can read, in the same desk, no sealed card behind a shared one, no loop. */
async function checkLink(ctx: Ctx, me: string, i: Doc<"items">, b: Doc<"items"> | null, sealedCode: "AccessDenied" | "Conflict") {
  if (!b || b.workspaceId !== i.workspaceId || !(await canRead(ctx, me, b))) return fail("NotFound");
  if (!i.sealed && b.sealed) return fail(sealedCode);
  if (b._id === i._id || (await reaches(ctx, me, b, i._id))) return fail("Conflict");
}
const eventOut = (e: Doc<"events">) => ({ id: e._id as string, itemId: e.itemId as string, actor: e.actor, action: e.action, before: e.before, after: e.after, at: e.at, ...(e.undoes ? { undoes: e.undoes as string } : {}) });

const pick = (i: Doc<"items">, fields: readonly ItemField[]) => Object.fromEntries(fields.map((f) => [f, i[f]]));
const log = (ctx: MutationCtx, e: { itemId: Id<"items">; actor: string; action: string; before: unknown; after: unknown; undoes?: Id<"events"> }) =>
  ctx.db.insert("events", { ...e, at: now() });

/** C3: the server never trusts the client's sensitivity. The net can only raise a proposal to sealed. */
export function serverNet(raw: unknown) {
  if (JSON.stringify(raw ?? null).length > MAX.proposalBytes) return fail("AccessDenied");
  const parsed = ProposalSchema.safeParse(raw);
  if (!parsed.success) return fail("NotFound");
  const p = structuredClone(parsed.data);
  const scan = scanSensitivity([p.title, p.detail ?? "", p.source_quote].join("\n"));
  if (scan.categories.length) {
    if (p.sensitivity.level === "standard" && !p.flags.includes("sealed_by_net")) p.flags.push("sealed_by_net");
    p.sensitivity.level = "sealed";
    for (const c of scan.categories) if (!p.sensitivity.categories.includes(c)) p.sensitivity.categories.push(c);
  }
  return p;
}

async function ownProposal(ctx: MutationCtx, me: string, raw: string) {
  const p = await load(ctx, "proposals", raw);
  if (p.createdBy !== me || !(await isMember(ctx, me, p.workspaceId))) return fail("NotFound");
  return p;
}

async function upsertUser(ctx: MutationCtx, subject: string, name: string) {
  const u = await ctx.db.query("users").withIndex("by_subject", (q) => q.eq("subject", subject)).first();
  if (!u) await ctx.db.insert("users", { subject, name });
  // A bare subject (no name claim) never replaces a real name, such as the one an invite gave,
  // and the sign-in provider's name never replaces one the person chose themself (R24).
  else if (u.name !== name && name !== subject && !u.chosen) await ctx.db.patch(u._id, { name });
}

export const joinDemo = mutation({
  args: { name: v.optional(v.string()) },
  handler: async (ctx, { name }) => {
    const ident = await ctx.auth.getUserIdentity();
    if (!ident) return fail("AccessDenied");
    const me = ident.subject;
    // Review finding 1: the shown name comes only from the verified Clerk claim, never from the client, so nobody can pose as a colleague in the share picker.
    void name;
    const display = (ident.name ?? me).replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 80) || me;
    await upsertUser(ctx, me, display);
    let ws = await ctx.db.query("workspaces").withIndex("by_demo", (q) => q.eq("demo", true)).first();
    if (!ws) {
      const id = await ctx.db.insert("workspaces", { name: "People team (demo)", ownerId: me, demo: true, company: TEAM_COMPANY });
      await ctx.db.insert("members", { workspaceId: id, userId: me, role: "owner" });
      ws = (await ctx.db.get(id))!;
    } else {
      // Backfill (Mo, Dec 6): the shared team desk is Mo's team, so it gets his company once if nobody set one. An owner can change it.
      if (ws.company === undefined) { await ctx.db.patch(ws._id, { company: TEAM_COMPANY }); ws = (await ctx.db.get(ws._id))!; }
      // T4 (convex/team.ts): an open invite for this verified sign-in email sets the role the owner chose, even when the link was lost.
      const inv = await inviteForEmail(ctx, ident.email, ident.emailVerified, ws);
      if (inv) {
        await applyInvite(ctx, inv, me, ws);
        if (!ident.name) await nameFromInvite(ctx, me, inv.name);
      } else if (!(await isMember(ctx, me, ws._id))) {
        await ctx.db.insert("members", { workspaceId: ws._id, userId: me, role: "member" });
      }
    }
    return wsOut(ws);
  },
});

export const createWorkspace = mutation({
  args: { name: v.string() },
  handler: async (ctx, { name }) => {
    const me = await who(ctx);
    const id = await ctx.db.insert("workspaces", { name: name.slice(0, MAX.wsName), ownerId: me });
    await ctx.db.insert("members", { workspaceId: id, userId: me, role: "owner" });
    return wsOut((await ctx.db.get(id))!);
  },
});

export const addMember = mutation({
  args: { workspaceId: v.string(), userId: v.string() },
  handler: async (ctx, { workspaceId, userId }) => {
    const me = await who(ctx);
    const ws = await loadMaybe(ctx, "workspaces", workspaceId);
    // Owner power comes from the members role (admin:setRole), not from who opened the desk.
    const mine = ws ? await ctx.db.query("members").withIndex("by_ws_user", (q) => q.eq("workspaceId", ws._id).eq("userId", me)).first() : null;
    if (!ws || mine?.role !== "owner" || tooLong(userId, MAX.userId)) return fail("AccessDenied");
    if (!(await isMember(ctx, userId, ws._id))) await ctx.db.insert("members", { workspaceId: ws._id, userId, role: "member" });
    return null;
  },
});

export const listMembers = query({
  args: { workspaceId: v.string() },
  handler: async (ctx, { workspaceId }) => {
    const me = await whoMaybe(ctx);
    const ws = me ? await loadMaybe(ctx, "workspaces", workspaceId) : null;
    if (!me || !ws || !(await isMember(ctx, me, ws._id))) return [];
    const rows = await ctx.db.query("members").withIndex("by_ws_user", (q) => q.eq("workspaceId", ws._id)).collect();
    return Promise.all(rows.map(async (m) => {
      const u = await ctx.db.query("users").withIndex("by_subject", (q) => q.eq("subject", m.userId)).first();
      return { userId: m.userId, name: u?.name ?? m.userId };
    }));
  },
});

export const saveMeeting = mutation({
  args: { workspaceId: v.string(), title: v.string(), notes: v.string(), meetingDate: v.optional(v.union(v.string(), v.null())), clientKey: v.optional(v.string()), project: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, { workspaceId, title, notes, meetingDate, clientKey, project }) => {
    const me = await who(ctx);
    const ws = await memberWorkspace(ctx, me, workspaceId);
    if (ws.archivedAt !== undefined) return fail("Conflict"); // convex/demo.ts D2: the desk was reset
    if (tooLong(title, MAX.meetingTitle) || tooLong(notes, MAX.notes) || tooLong(clientKey, 100) || (typeof project === "string" && project.trim().length > MAX_PROJECT) || (meetingDate != null && !ISO_DATE.test(meetingDate))) return fail("AccessDenied");
    if (clientKey !== undefined) {
      // R11: a retried submit returns the first meeting.
      const prior = await ctx.db.query("meetings").withIndex("by_ws_creator_key", (q) => q.eq("workspaceId", ws._id).eq("createdBy", me).eq("clientKey", clientKey)).first();
      if (prior) return meetingOut(prior);
    }
    const id = await ctx.db.insert("meetings", { workspaceId: ws._id, createdBy: me, title, notes, meetingDate: meetingDate ?? null, createdAt: now(), project: projectName(project), ...(clientKey !== undefined ? { clientKey } : {}) });
    return meetingOut((await ctx.db.get(id))!);
  },
});

export const listMeetings = query({
  args: { workspaceId: v.string() },
  handler: async (ctx, { workspaceId }) => {
    const me = await whoMaybe(ctx);
    const ws = me ? await loadMaybe(ctx, "workspaces", workspaceId) : null;
    if (!me || !ws || !(await isMember(ctx, me, ws._id))) return [];
    const rows = await ctx.db.query("meetings").withIndex("by_ws_creator", (q) => q.eq("workspaceId", ws._id).eq("createdBy", me)).collect();
    return rows.map(meetingOut);
  },
});

export const saveProposals = mutation({
  args: { meetingId: v.string(), proposals: v.array(v.any()) },
  handler: async (ctx, { meetingId, proposals }) => {
    const me = await who(ctx);
    const m = await load(ctx, "meetings", meetingId);
    if (m.createdBy !== me || !(await isMember(ctx, me, m.workspaceId))) return fail("NotFound");
    if (proposals.length > MAX.proposals) return fail("AccessDenied");
    // R12: one reading per meeting; a retry returns what is stored.
    const prior = await ctx.db.query("proposals").withIndex("by_meeting", (q) => q.eq("meetingId", m._id)).collect();
    if (prior.length) return prior.map(proposalOut);
    const clean = proposals.map(serverNet); // validate all before writing any
    const out = [];
    for (const data of clean) {
      const id = await ctx.db.insert("proposals", { meetingId: m._id, workspaceId: m.workspaceId, createdBy: me, status: "open", data });
      out.push(proposalOut((await ctx.db.get(id))!));
    }
    return out;
  },
});

export const listProposals = query({
  args: { workspaceId: v.string(), status: v.optional(proposalStatus) },
  handler: async (ctx, { workspaceId, status: st }) => {
    const me = await whoMaybe(ctx);
    const ws = me ? await loadMaybe(ctx, "workspaces", workspaceId) : null;
    if (!me || !ws || !(await isMember(ctx, me, ws._id))) return [];
    const rows = await ctx.db.query("proposals").withIndex("by_ws_creator", (q) => q.eq("workspaceId", ws._id).eq("createdBy", me)).collect();
    return rows.filter((p) => !st || p.status === st).map(proposalOut);
  },
});

export const acceptProposal = mutation({
  args: { proposalId: v.string(), edits: v.optional(v.object({ title: v.optional(v.string()), ownerName: v.optional(v.union(v.string(), v.null())), dueDate: v.optional(v.union(v.string(), v.null())), hrFunction: v.optional(v.string()) })) },
  handler: async (ctx, { proposalId, edits = {} }) => {
    const me = await who(ctx);
    const p = await ownProposal(ctx, me, proposalId);
    if (p.status === "approved") {
      // R13: a retried approval returns the item the first one made.
      const made = await ctx.db.query("items").withIndex("by_proposal", (q) => q.eq("proposalId", p._id)).first();
      if (made) return itemFor(ctx, me, made);
    }
    if (p.status !== "open") return fail("Conflict");
    const d = ProposalSchema.parse(p.data);
    if (tooLong(edits.title, 200) || tooLong(edits.ownerName, MAX.name) || (edits.dueDate != null && !ISO_DATE.test(edits.dueDate))) return fail("AccessDenied");
    if (edits.hrFunction !== undefined && !isArea(edits.hrFunction, (await ctx.db.get(p.workspaceId))?.areas ?? [])) return fail("AccessDenied");
    const title = edits.title ?? d.title;
    const ownerName = edits.ownerName !== undefined ? edits.ownerName : d.owner.name;
    // C4: edited text is scanned again (title and owner); a hit seals the item.
    const sealed = d.sensitivity.level === "sealed" || scanSensitivity([title, ownerName ?? ""].join("\n")).categories.length > 0;
    const id = await ctx.db.insert("items", {
      workspaceId: p.workspaceId, createdBy: me, proposalId: p._id, title, detail: d.detail, status: "open",
      ownerName,
      dueDate: edits.dueDate !== undefined ? edits.dueDate : d.due.date,
      hrFunction: edits.hrFunction ?? d.hr_function, sealed, sourceQuote: d.source_quote,
      // R16: the meeting's project and the proposal's RASCI names travel with the item.
      project: (await ctx.db.get(p.meetingId))?.project ?? null, roles: rolesOf(d.rasci),
    });
    await ctx.db.patch(p._id, { status: "approved" });
    const item = (await ctx.db.get(id))!;
    await log(ctx, { itemId: id, actor: me, action: "created", before: null, after: pick(item, ITEM_FIELDS) });
    return itemFor(ctx, me, item);
  },
});

export const rejectProposal = mutation({
  args: { proposalId: v.string() },
  handler: async (ctx, { proposalId }) => {
    const me = await who(ctx);
    const p = await ownProposal(ctx, me, proposalId);
    if (p.status === "rejected") return null;
    if (p.status !== "open") return fail("Conflict");
    await ctx.db.patch(p._id, { status: "rejected" });
    return null;
  },
});

/** Undo for a reject: the creator's own rejected proposal goes back to open. Same creator-only lane as reject. */
export const reopenProposal = mutation({
  args: { proposalId: v.string() },
  handler: async (ctx, { proposalId }) => {
    const me = await who(ctx);
    const p = await ownProposal(ctx, me, proposalId);
    if (p.status === "open") return null;
    if (p.status !== "rejected") return fail("Conflict");
    await ctx.db.patch(p._id, { status: "open" });
    return null;
  },
});

async function readableIn(ctx: Parameters<typeof canRead>[0], me: string, wsId: Id<"workspaces">) {
  const rows = await ctx.db.query("items").withIndex("by_ws", (q) => q.eq("workspaceId", wsId)).collect();
  const out = [];
  for (const i of rows) if (await canRead(ctx, me, i)) out.push(i);
  return out;
}

export const listItems = query({
  args: { workspaceId: v.string() },
  handler: async (ctx, { workspaceId }) => {
    const me = await whoMaybe(ctx);
    const ws = me ? await loadMaybe(ctx, "workspaces", workspaceId) : null;
    if (!me || !ws || !(await isMember(ctx, me, ws._id))) return [];
    return Promise.all((await readableIn(ctx, me, ws._id)).map((i) => itemFor(ctx, me, i)));
  },
});

export const getItem = query({
  args: { itemId: v.string() },
  handler: async (ctx, { itemId }) => {
    const me = await who(ctx);
    return itemFor(ctx, me, await readableItem(ctx, me, itemId));
  },
});

export const moveItem = mutation({
  args: { itemId: v.string(), status, expected: v.optional(status) },
  handler: async (ctx, { itemId, status: st, expected }) => {
    const me = await who(ctx);
    const i = await readableItem(ctx, me, itemId);
    // R14: a stale expected status means someone moved it first; a no-op move writes nothing.
    if (expected !== undefined && i.status !== expected) return fail("Conflict");
    if (i.status === st) return itemFor(ctx, me, i);
    const before = pick(i, ["status"]);
    await ctx.db.patch(i._id, { status: st });
    const after = (await ctx.db.get(i._id))!;
    await log(ctx, { itemId: i._id, actor: me, action: "moved", before, after: pick(after, ["status"]) });
    return itemFor(ctx, me, after);
  },
});

export const setSealed = mutation({
  args: { itemId: v.string(), sealed: v.boolean() },
  handler: async (ctx, { itemId, sealed }) => {
    const me = await who(ctx);
    const i = await readableItem(ctx, me, itemId);
    if (i.createdBy !== me) return fail("AccessDenied");
    if (i.sealed === sealed) return itemFor(ctx, me, i);
    const before = pick(i, ["sealed"]);
    await ctx.db.patch(i._id, { sealed });
    const after = (await ctx.db.get(i._id))!;
    await log(ctx, { itemId: i._id, actor: me, action: sealed ? "sealed" : "unsealed", before, after: pick(after, ["sealed"]) });
    return itemFor(ctx, me, after);
  },
});

export const setWaitsOn = mutation({
  args: { itemId: v.string(), waitsOn: v.union(v.string(), v.null()) },
  handler: async (ctx, { itemId, waitsOn }) => {
    const me = await who(ctx);
    const i = await readableItem(ctx, me, itemId);
    let next: Id<"items"> | null = null;
    if (waitsOn !== null) {
      const b = await readableItem(ctx, me, waitsOn);
      await checkLink(ctx, me, i, b, "AccessDenied");
      next = b._id;
    }
    // Compare with what the caller can see, so clearing a hidden link is a no-op and never reveals it.
    const prev = (await shownBlocker(ctx, me, i, i.waitsOn)) as Id<"items"> | null;
    if (prev === next) return itemFor(ctx, me, i);
    await ctx.db.patch(i._id, { waitsOn: next });
    await log(ctx, { itemId: i._id, actor: me, action: "linked", before: { waitsOn: prev }, after: { waitsOn: next } });
    return itemFor(ctx, me, (await ctx.db.get(i._id))!);
  },
});
// R18 Areas: see src/lib/data/repo.ts.
async function roleIn(ctx: MutationCtx, me: string, wsId: Id<"workspaces">) {
  return (await ctx.db.query("members").withIndex("by_ws_user", (q) => q.eq("workspaceId", wsId).eq("userId", me)).first())?.role ?? null;
}

export const myRole = query({
  args: { workspaceId: v.string() },
  handler: async (ctx, { workspaceId }) => {
    const me = await whoMaybe(ctx);
    const ws = me ? await loadMaybe(ctx, "workspaces", workspaceId) : null;
    if (!me || !ws) return null;
    return (await ctx.db.query("members").withIndex("by_ws_user", (q) => q.eq("workspaceId", ws._id).eq("userId", me)).first())?.role ?? null;
  },
});
export const setArea = mutation({
  args: { itemId: v.string(), area: v.string() },
  handler: async (ctx, { itemId, area }) => {
    const me = await who(ctx);
    const i = await readableItem(ctx, me, itemId);
    if (i.createdBy !== me && (await roleIn(ctx, me, i.workspaceId)) !== "owner") return fail("AccessDenied");
    if (!isArea(area, (await ctx.db.get(i.workspaceId))?.areas ?? [])) return fail("AccessDenied");
    if (i.hrFunction === area) return itemFor(ctx, me, i);
    const before = pick(i, ["hrFunction"]);
    await ctx.db.patch(i._id, { hrFunction: area });
    const after = (await ctx.db.get(i._id))!;
    await log(ctx, { itemId: i._id, actor: me, action: "area", before, after: pick(after, ["hrFunction"]) });
    return itemFor(ctx, me, after);
  },
});

export const listAreas = query({
  args: { workspaceId: v.string() },
  handler: async (ctx, { workspaceId }) => {
    const me = await whoMaybe(ctx);
    const ws = me ? await loadMaybe(ctx, "workspaces", workspaceId) : null;
    if (!me || !ws || !(await isMember(ctx, me, ws._id))) return [];
    return ws.areas ?? [];
  },
});

export const setAreas = mutation({
  args: { workspaceId: v.string(), areas: v.array(v.string()) },
  handler: async (ctx, { workspaceId, areas }) => {
    const me = await who(ctx);
    const ws = await memberWorkspace(ctx, me, workspaceId);
    if ((await roleIn(ctx, me, ws._id)) !== "owner") return fail("AccessDenied");
    if (ws.archivedAt !== undefined) return fail("Conflict");
    if (areas.length > 100 || areas.some((a) => a.length > 200)) return fail("AccessDenied");
    const clean = cleanAreas(areas);
    await ctx.db.patch(ws._id, { areas: clean });
    return clean;
  },
});

export const inviteToItem = mutation({
  args: { itemId: v.string(), userId: v.string() },
  handler: async (ctx, { itemId, userId }) => {
    const me = await who(ctx);
    const i = await readableItem(ctx, me, itemId);
    if (i.createdBy !== me) return fail("AccessDenied");
    if (!(await isMember(ctx, userId, i.workspaceId))) return fail("AccessDenied");
    const existing = await ctx.db.query("invites").withIndex("by_item_user", (q) => q.eq("itemId", i._id).eq("userId", userId)).first();
    if (existing) return null;
    await ctx.db.insert("invites", { itemId: i._id, userId, acceptedAt: null });
    await log(ctx, { itemId: i._id, actor: me, action: "invited", before: null, after: null });
    return null;
  },
});

export const acceptInvite = mutation({
  args: { itemId: v.string() },
  handler: async (ctx, { itemId }) => {
    const me = await who(ctx);
    const item = await loadMaybe(ctx, "items", itemId);
    const inv = item ? await ctx.db.query("invites").withIndex("by_item_user", (q) => q.eq("itemId", item._id).eq("userId", me)).first() : null;
    if (!inv) return fail("NotFound");
    if (inv.acceptedAt === null) await ctx.db.patch(inv._id, { acceptedAt: now() });
    return null;
  },
});

export const myInvites = query({
  args: {},
  handler: async (ctx) => {
    const me = await whoMaybe(ctx);
    if (!me) return [];
    const rows = await ctx.db.query("invites").withIndex("by_user", (q) => q.eq("userId", me)).collect();
    const out: { itemId: string; from: string }[] = [];
    for (const inv of rows) {
      if (inv.acceptedAt !== null) continue;
      const item = await ctx.db.get(inv.itemId);
      if (!item || !(await isMember(ctx, me, item.workspaceId))) continue;
      out.push({ itemId: item._id as string, from: item.createdBy });
    }
    return out;
  },
});

export const listEvents = query({
  args: { itemId: v.string() },
  handler: async (ctx, { itemId }) => {
    const me = await whoMaybe(ctx);
    const item = me ? await loadMaybe(ctx, "items", itemId) : null;
    if (!me || !item || !(await canRead(ctx, me, item))) return [];
    const rows = await ctx.db.query("events").withIndex("by_item", (q) => q.eq("itemId", item._id)).collect();
    // R17: a hidden blocker's id never shows in history either.
    // An event that names a blocker this caller cannot see is left out whole, so not even its shape gives the link away.
    const hidden = async (v: unknown) => {
      const w = v && typeof v === "object" ? (v as { waitsOn?: unknown }).waitsOn : null;
      return typeof w === "string" && (await shownBlocker(ctx, me, item, w)) === null;
    };
    const out = [];
    for (const e of rows) if (!(await hidden(e.before)) && !(await hidden(e.after))) out.push(eventOut(e));
    return out;
  },
});

export const undoEvent = mutation({
  args: { eventId: v.string() },
  handler: async (ctx, { eventId }) => {
    const me = await who(ctx);
    const e = await load(ctx, "events", eventId);
    const i = await readableItem(ctx, me, e.itemId);
    if (!e.before || e.action === "created" || e.action === "invited") return fail("AccessDenied");
    const restore = e.before as Record<string, unknown>;
    const fields = Object.keys(restore).filter((f): f is ItemField => (UNDO_FIELDS as readonly string[]).includes(f));
    if (fields.includes("sealed") && i.createdBy !== me) return fail("AccessDenied");
    // R27: a card's project and owner are changed (and so put back) only by its creator or a desk owner.
    if ((fields.includes("project") || fields.includes("ownerName")) && i.createdBy !== me && (await roleIn(ctx, me, i.workspaceId)) !== "owner") return fail("AccessDenied");
    // R15: never undo twice, and never undo over a newer change.
    if (await ctx.db.query("events").withIndex("by_undoes", (q) => q.eq("undoes", e._id)).first()) return fail("Conflict");
    const changed = (e.after ?? {}) as Record<string, unknown>;
    if (fields.some((f) => (i[f] ?? null) !== (changed[f] ?? null))) return fail("Conflict");
    if (fields.includes("waitsOn") && typeof restore.waitsOn === "string") {
      await checkLink(ctx, me, i, await loadMaybe(ctx, "items", restore.waitsOn), "Conflict").catch(() => fail("Conflict"));
    }
    const before = pick(i, fields);
    await ctx.db.patch(i._id, Object.fromEntries(fields.map((f) => [f, restore[f]])) as Partial<Doc<"items">>);
    const after = (await ctx.db.get(i._id))!;
    await log(ctx, { itemId: i._id, actor: me, action: "undo", before, after: pick(after, fields), undoes: e._id });
    return itemFor(ctx, me, after);
  },
});

export const boardShareable = query({
  args: { workspaceId: v.string() },
  handler: async (ctx, { workspaceId }) => {
    const me = await whoMaybe(ctx);
    const ws = me ? await loadMaybe(ctx, "workspaces", workspaceId) : null;
    if (!me || !ws || !(await isMember(ctx, me, ws._id))) return [];
    const rows = await ctx.db.query("items").withIndex("by_ws", (q) => q.eq("workspaceId", ws._id)).collect();
    return Promise.all(rows.filter((i) => !i.sealed).map((i) => itemFor(ctx, me, i)));
  },
});

/** Review finding 3: the LiveKit token route asks this, as the signed-in user, which room they may join. Members of the demo workspace get its room; everyone else gets null. */
export const roomAccess = query({
  args: {},
  handler: async (ctx) => {
    const me = await whoMaybe(ctx);
    if (!me) return null;
    const ws = await ctx.db.query("workspaces").withIndex("by_demo", (q) => q.eq("demo", true)).first();
    if (!ws || !(await isMember(ctx, me, ws._id))) return null;
    return { room: `ws-${String(ws._id).toLowerCase().replace(/[^a-z0-9]/g, "")}`.slice(0, 40), name: (await ctx.db.query("users").withIndex("by_subject", (q) => q.eq("subject", me)).first())?.name ?? me };
  },
});

// R19 profiles. Members read; owners write the whole list (cleaned on the server, so a client cannot store a field the schema lacks).
const profileArg = v.object({ name: v.string(), title: v.union(v.string(), v.null()), areas: v.array(v.string()), startDate: v.union(v.string(), v.null()), userId: v.optional(v.union(v.string(), v.null())), lead: v.optional(v.boolean()) });
const tooBig = (p: { name: string; title: string | null; areas: string[]; startDate: string | null; userId?: string | null }) =>
  p.name.length > 200 || (p.title?.length ?? 0) > 200 || p.areas.length > 20 || p.areas.some((a) => a.length > 200) || (p.startDate?.length ?? 0) > 20 || (p.userId?.length ?? 0) > 200;
export const listProfiles = query({
  args: { workspaceId: v.string() },
  handler: async (ctx, { workspaceId }) => {
    const me = await whoMaybe(ctx);
    const ws = me ? await loadMaybe(ctx, "workspaces", workspaceId) : null;
    if (!me || !ws || !(await isMember(ctx, me, ws._id))) return [];
    return ws.profiles ?? [];
  },
});
export const setProfiles = mutation({
  args: { workspaceId: v.string(), profiles: v.array(profileArg) },
  handler: async (ctx, { workspaceId, profiles }) => {
    const me = await who(ctx);
    const ws = await memberWorkspace(ctx, me, workspaceId);
    if ((await roleIn(ctx, me, ws._id)) !== "owner") return fail("AccessDenied");
    if (ws.archivedAt !== undefined) return fail("Conflict");
    if (profiles.length > 400 || profiles.some(tooBig)) return fail("AccessDenied");
    const clean = cleanProfiles(profiles);
    await ctx.db.patch(ws._id, { profiles: clean });
    return clean;
  },
});
export const upsertProfile = mutation({
  args: { workspaceId: v.string(), profile: profileArg },
  handler: async (ctx, { workspaceId, profile }) => {
    const me = await who(ctx);
    const ws = await memberWorkspace(ctx, me, workspaceId);
    if ((await roleIn(ctx, me, ws._id)) !== "owner") return fail("AccessDenied");
    if (ws.archivedAt !== undefined) return fail("Conflict");
    const raw = tooBig(profile) ? null : cleanProfile(profile);
    if (!raw) return fail("AccessDenied");
    // R23: no userId field means "leave the link as it is", so an owner's edit never wipes a teammate's "This is me".
    const kept = (ws.profiles ?? []).find((x) => x.name.toLowerCase() === raw.name.toLowerCase())?.userId;
    const p = profile.userId === undefined && kept ? { ...raw, userId: kept } : raw;
    // Read and write in one transaction: an edit to one person never drops another owner's edit to someone else.
    const list = upsertInto(ws.profiles ?? [], p);
    await ctx.db.patch(ws._id, { profiles: list });
    // R25: a title change is audit-logged by id only (the linked account, else "unlinked"): never the name or the title.
    const before = (ws.profiles ?? []).find((x) => x.name.toLowerCase() === p.name.toLowerCase());
    if ((before?.title ?? null) !== p.title) await ctx.db.insert("auditLog", { workspaceId: ws._id, actor: me, action: "profile.title", ref: p.userId ?? before?.userId ?? "unlinked", at: Date.now() });
    return list;
  },
});

// R23 "This is me": a member ties a name on the cards to their own account, or lets go of it (src/lib/people/mine.ts claimInto).
export const claimProfile = mutation({
  args: { workspaceId: v.string(), name: v.string(), claim: v.boolean() },
  handler: async (ctx, { workspaceId, name, claim }) => {
    const me = await who(ctx);
    const ws = await memberWorkspace(ctx, me, workspaceId);
    if (ws.archivedAt !== undefined) return fail("Conflict");
    const cards = await ctx.db.query("items").withIndex("by_ws", (q) => q.eq("workspaceId", ws._id)).collect();
    const list = claimInto(ws.profiles ?? [], cards, me, name, claim, (code) => fail(code));
    await ctx.db.patch(ws._id, { profiles: list });
    return list;
  },
});

// R24 Your name (Settings): any signed-in member sets the name the desk shows for them. It never takes a name that is another
// member's display name or a profile linked to someone else (Conflict). Profiles linked to this account stay linked; a real old
// name that matched a card exactly is linked too (claimInto), so changing your name never drops your cards. Undo sets the old
// name back. Audit-logged by id only.
export const myName = query({
  args: {},
  handler: async (ctx) => {
    const me = await whoMaybe(ctx);
    if (!me) return null;
    const u = await ctx.db.query("users").withIndex("by_subject", (q) => q.eq("subject", me)).first();
    return u ? { name: u.name, chosen: u.chosen === true } : null;
  },
});
export const setMyName = mutation({
  args: { workspaceId: v.string(), name: v.string() },
  handler: async (ctx, { workspaceId, name }) => {
    const me = await who(ctx);
    const ws = await memberWorkspace(ctx, me, workspaceId);
    if (ws.archivedAt !== undefined) return fail("Conflict");
    const clean = cleanDisplayName(name);
    if (!clean) return fail("AccessDenied");
    const u = await ctx.db.query("users").withIndex("by_subject", (q) => q.eq("subject", me)).first();
    const previous = u?.name ?? null;
    const previousChosen = u?.chosen === true;
    if (previous !== null && previous === clean) return { name: clean, previous, previousChosen, linked: null };
    const others: string[] = [];
    for (const m of await ctx.db.query("members").withIndex("by_ws_user", (q) => q.eq("workspaceId", ws._id)).collect()) {
      if (m.userId === me) continue;
      const o = await ctx.db.query("users").withIndex("by_subject", (q) => q.eq("subject", m.userId)).first();
      if (o) others.push(o.name);
    }
    if (nameTaken(clean, me, others, ws.profiles ?? [])) return fail("Conflict");
    // Keep the old name's cards: if the old name was a real name on a card or an unlinked profile, link it to this account.
    const stored = ws.profiles ?? [];
    let list = stored;
    let linked: string | null = null;
    if (previous && previous !== me && normName(previous) !== normName(clean) && !list.some((p) => p.userId === me && normName(p.name) === normName(previous))) {
      const cards = await ctx.db.query("items").withIndex("by_ws", (q) => q.eq("workspaceId", ws._id)).collect();
      try { list = claimInto(list, cards, me, previous, true, (code) => { throw new Error(code); }); linked = previous; } catch { /* not on a card, taken, or at the cap: nothing to keep */ }
    }
    if (list !== stored) await ctx.db.patch(ws._id, { profiles: list });
    if (!u) await ctx.db.insert("users", { subject: me, name: clean, chosen: true });
    else await ctx.db.patch(u._id, { name: clean, chosen: true });
    await ctx.db.insert("auditLog", { workspaceId: ws._id, actor: me, action: "name.self", ref: me, at: Date.now() });
    return { name: clean, previous, previousChosen, linked };
  },
});
// R24 Undo: puts back the name (and whether it was chosen, so the provider's name flows again) and lets go of the link
// setMyName added. Only over its own change: if the name is no longer `current`, Conflict. The old name passes the same
// "never someone else's" check, since a teammate may have taken it in between.
export const undoMyName = mutation({
  args: { workspaceId: v.string(), current: v.string(), previous: v.string(), previousChosen: v.boolean(), linked: v.union(v.string(), v.null()) },
  handler: async (ctx, { workspaceId, current, previous, previousChosen, linked }) => {
    const me = await who(ctx);
    const ws = await memberWorkspace(ctx, me, workspaceId);
    if (ws.archivedAt !== undefined) return fail("Conflict");
    const u = await ctx.db.query("users").withIndex("by_subject", (q) => q.eq("subject", me)).first();
    if (!u || u.name !== current || previous.length > 200) return fail("Conflict");
    const back = previous === me ? me : cleanDisplayName(previous);
    if (!back) return fail("AccessDenied");
    const others: string[] = [];
    for (const m of await ctx.db.query("members").withIndex("by_ws_user", (q) => q.eq("workspaceId", ws._id)).collect()) {
      if (m.userId === me) continue;
      const o = await ctx.db.query("users").withIndex("by_subject", (q) => q.eq("subject", m.userId)).first();
      if (o) others.push(o.name);
    }
    if (back !== me && nameTaken(back, me, others, ws.profiles ?? [])) return fail("Conflict");
    await ctx.db.patch(u._id, { name: back, chosen: previousChosen });
    if (linked) {
      const k = normName(linked);
      const list = ws.profiles ?? [];
      if (list.some((p) => normName(p.name) === k && p.userId === me)) {
        await ctx.db.patch(ws._id, { profiles: cleanProfiles(list.map((p) => (normName(p.name) === k && p.userId === me ? { name: p.name, title: p.title, areas: p.areas, startDate: p.startDate } : p))) });
      }
    }
    await ctx.db.insert("auditLog", { workspaceId: ws._id, actor: me, action: "name.undo", ref: me, at: Date.now() });
    return { name: back };
  },
});

// R21 due dates: anyone who can read the card (same reach as move); one "due" event, undoable.
export const setDue = mutation({
  args: { itemId: v.string(), dueDate: v.union(v.string(), v.null()) },
  handler: async (ctx, { itemId, dueDate }) => {
    const me = await who(ctx);
    const i = await readableItem(ctx, me, itemId);
    if (dueDate !== null && !isDay(dueDate)) return fail("AccessDenied");
    if (i.dueDate === dueDate) return itemFor(ctx, me, i);
    const before = pick(i, ["dueDate"]);
    await ctx.db.patch(i._id, { dueDate });
    const after = (await ctx.db.get(i._id))!;
    await log(ctx, { itemId: i._id, actor: me, action: "due", before, after: pick(after, ["dueDate"]) });
    return itemFor(ctx, me, after);
  },
});

// R22 goal dates: members read, owners set. Read and written in one transaction, so two owners never drop each other's goal.
// The company the desk works for (Mo, Dec 6). "" until an owner sets it; the app then asks the owner once.
export const getCompany = query({
  args: { workspaceId: v.string() },
  handler: async (ctx, { workspaceId }) => {
    const me = await whoMaybe(ctx);
    const ws = me ? await loadMaybe(ctx, "workspaces", workspaceId) : null;
    if (!me || !ws || !(await isMember(ctx, me, ws._id))) return "";
    return ws.company ?? "";
  },
});
export const setCompany = mutation({
  args: { workspaceId: v.string(), name: v.string() },
  handler: async (ctx, { workspaceId, name }) => {
    const me = await who(ctx);
    const ws = await memberWorkspace(ctx, me, workspaceId);
    if ((await roleIn(ctx, me, ws._id)) !== "owner") return fail("AccessDenied");
    if (ws.archivedAt !== undefined) return fail("Conflict");
    const v = companyName(name);
    if (!v) return fail("AccessDenied");
    await ctx.db.patch(ws._id, { company: v });
    return v;
  },
});
export const listGoals = query({
  args: { workspaceId: v.string() },
  handler: async (ctx, { workspaceId }) => {
    const me = await whoMaybe(ctx);
    const ws = me ? await loadMaybe(ctx, "workspaces", workspaceId) : null;
    if (!me || !ws || !(await isMember(ctx, me, ws._id))) return [];
    return ws.goals ?? [];
  },
});
export const setGoal = mutation({
  args: { workspaceId: v.string(), project: v.string(), date: v.union(v.string(), v.null()) },
  handler: async (ctx, { workspaceId, project, date }) => {
    const me = await who(ctx);
    const ws = await memberWorkspace(ctx, me, workspaceId);
    if ((await roleIn(ctx, me, ws._id)) !== "owner") return fail("AccessDenied");
    if (ws.archivedAt !== undefined) return fail("Conflict");
    if (project.length > 200) return fail("AccessDenied");
    let goals;
    try { goals = withGoal(ws.goals ?? [], project, date); } catch { return fail("AccessDenied"); }
    await ctx.db.patch(ws._id, { goals });
    return goals;
  },
});

// R27 project basics (see src/lib/data/repo.ts). Card changes: the creator or an owner, one undoable event each.
// Project changes: owners only, read and written in one transaction.
export const setItemProject = mutation({
  args: { itemId: v.string(), project: v.union(v.string(), v.null()) },
  handler: async (ctx, { itemId, project }) => {
    const me = await who(ctx);
    const i = await readableItem(ctx, me, itemId);
    if (i.createdBy !== me && (await roleIn(ctx, me, i.workspaceId)) !== "owner") return fail("AccessDenied");
    if (project !== null && project.length > 200) return fail("AccessDenied");
    let next: string | null = null;
    if (project !== null && project.trim()) { try { next = checkedProject(project); } catch { return fail("AccessDenied"); } }
    if ((i.project ?? null) === next) return itemFor(ctx, me, i);
    const before = { project: i.project ?? null };
    await ctx.db.patch(i._id, { project: next });
    await log(ctx, { itemId: i._id, actor: me, action: "project", before, after: { project: next } });
    return itemFor(ctx, me, (await ctx.db.get(i._id))!);
  },
});
export const setOwner = mutation({
  args: { itemId: v.string(), ownerName: v.union(v.string(), v.null()) },
  handler: async (ctx, { itemId, ownerName }) => {
    const me = await who(ctx);
    const i = await readableItem(ctx, me, itemId);
    if (i.createdBy !== me && (await roleIn(ctx, me, i.workspaceId)) !== "owner") return fail("AccessDenied");
    if (ownerName !== null && ownerName.length > 200) return fail("AccessDenied");
    let next: string | null;
    try { next = cleanOwner(ownerName); } catch { return fail("AccessDenied"); }
    if (i.ownerName === next) return itemFor(ctx, me, i);
    const before = pick(i, ["ownerName"]);
    await ctx.db.patch(i._id, { ownerName: next });
    const after = (await ctx.db.get(i._id))!;
    await log(ctx, { itemId: i._id, actor: me, action: "owner", before, after: pick(after, ["ownerName"]) });
    return itemFor(ctx, me, after);
  },
});
export const listProjectInfo = query({
  args: { workspaceId: v.string() },
  handler: async (ctx, { workspaceId }) => {
    const me = await whoMaybe(ctx);
    const ws = me ? await loadMaybe(ctx, "workspaces", workspaceId) : null;
    if (!me || !ws || !(await isMember(ctx, me, ws._id))) return [];
    return ws.projectInfo ?? [];
  },
});
const infoArg = v.union(v.null(), v.object({ status: v.string(), note: v.union(v.string(), v.null()), lead: v.union(v.string(), v.null()) }));
export const setProjectInfo = mutation({
  args: { workspaceId: v.string(), project: v.string(), info: infoArg },
  handler: async (ctx, { workspaceId, project, info }) => {
    const me = await who(ctx);
    const ws = await memberWorkspace(ctx, me, workspaceId);
    if ((await roleIn(ctx, me, ws._id)) !== "owner") return fail("AccessDenied");
    if (ws.archivedAt !== undefined) return fail("Conflict");
    if (project.length > 200 || (info && ((info.note?.length ?? 0) > 1000 || (info.lead?.length ?? 0) > 200))) return fail("AccessDenied");
    if (info && !(PROJECT_STATUSES as readonly string[]).includes(info.status)) return fail("AccessDenied");
    let list;
    try { list = withInfo(ws.projectInfo ?? [], project, info as Parameters<typeof withInfo>[2]); } catch { return fail("AccessDenied"); }
    await ctx.db.patch(ws._id, { projectInfo: list });
    return list;
  },
});
export const renameProject = mutation({
  args: { workspaceId: v.string(), from: v.string(), to: v.string() },
  handler: async (ctx, { workspaceId, from, to }) => {
    const me = await who(ctx);
    const ws = await memberWorkspace(ctx, me, workspaceId);
    if ((await roleIn(ctx, me, ws._id)) !== "owner") return fail("AccessDenied");
    if (ws.archivedAt !== undefined) return fail("Conflict");
    if (from.length > 200 || to.length > 200) return fail("AccessDenied");
    let a: string, b: string;
    try { a = checkedProject(from); b = checkedProject(to); } catch { return fail("AccessDenied"); }
    const cards = await ctx.db.query("items").withIndex("by_ws", (q) => q.eq("workspaceId", ws._id)).collect();
    const meets = await ctx.db.query("meetings").withIndex("by_ws_creator", (q) => q.eq("workspaceId", ws._id)).collect();
    // The taken-name check counts only names this owner can see (readable cards, own meetings), so a Conflict never reveals
    // a sealed card or someone else's meeting. Hidden rows with the old name are still renamed below.
    const seen: (string | null | undefined)[] = [];
    for (const i of cards) if (await canRead(ctx, me, i)) seen.push(i.project);
    const names = [...seen, ...meets.filter((m) => m.createdBy === me).map((m) => m.project), ...(ws.goals ?? []).map((g) => g.project), ...(ws.projectInfo ?? []).map((x) => x.project)];
    if (takenBy(names, a, b)) return fail("Conflict");
    const hit = (p: string | null | undefined) => !!p && p.toLowerCase() === a.toLowerCase();
    // Every card that changes writes its own "project" event (the law: every change to a card is in its history).
    for (const i of cards) {
      if (!hit(i.project) || i.project === b) continue;
      const before = { project: i.project ?? null };
      await ctx.db.patch(i._id, { project: b });
      await log(ctx, { itemId: i._id, actor: me, action: "project", before, after: { project: b } });
    }
    for (const m of meets) if (hit(m.project)) await ctx.db.patch(m._id, { project: b });
    await ctx.db.patch(ws._id, { goals: renameIn(ws.goals ?? [], a, b), projectInfo: renameIn(ws.projectInfo ?? [], a, b) });
    return b;
  },
});

// R20 insights: owners only. Counts and times per meeting, no titles, notes, creators or ids; sealed cards never count.
export const meetingStats = query({
  args: { workspaceId: v.string() },
  handler: async (ctx, { workspaceId }) => {
    const me = await who(ctx);
    const ws = await memberWorkspace(ctx, me, workspaceId);
    const role = (await ctx.db.query("members").withIndex("by_ws_user", (q) => q.eq("workspaceId", ws._id).eq("userId", me)).first())?.role;
    if (role !== "owner") return fail("AccessDenied");
    const meetings = await ctx.db.query("meetings").withIndex("by_ws_creator", (q) => q.eq("workspaceId", ws._id)).collect();
    const out: { at: string; firstApprovedAt: string | null }[] = [];
    for (const m of meetings) {
      let first: string | null = null;
      const props = await ctx.db.query("proposals").withIndex("by_meeting", (q) => q.eq("meetingId", m._id)).collect();
      for (const p of props) {
        if (p.status !== "approved") continue;
        const items = await ctx.db.query("items").withIndex("by_proposal", (q) => q.eq("proposalId", p._id)).collect();
        for (const i of items) {
          if (i.sealed || i.workspaceId !== ws._id) continue;
          const created = (await ctx.db.query("events").withIndex("by_item", (q) => q.eq("itemId", i._id)).collect()).find((e) => e.action === "created");
          if (created && (first === null || created.at < first)) first = created.at;
        }
      }
      // A meeting with no standard approved card yet is not listed: its existence and time stay with its creator.
      if (first !== null) out.push({ at: m.createdAt, firstApprovedAt: first });
    }
    return out;
  },
});
