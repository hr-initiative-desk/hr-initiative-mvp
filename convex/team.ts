// R-Tier 1. Team invites from Settings. Same identity rules as admin.ts: identity only from ctx.auth, fail closed.
// The sign-in provider call (Clerk invitations) happens in /api/team/invites, which signs in to Convex AS the owner, so
// every check below runs on the owner's own identity and the provider key never reaches a browser or Convex.
// Contract:
// T1 Only an owner of the current demo desk (members role "owner", never ws.ownerId) can start, attach, fail, resend, revoke or
//    list invites. Everyone else: AccessDenied on writes, [] on listInvites.
// T2 startInvite cleans the email (lower case), name and optional title (src/lib/team/invite.ts); anything unusable is Invalid.
//    Role is "member" or "owner" (the validator refuses anything else). A second open invite for the same email on the desk is Conflict.
//    Each owner may send INVITES_PER_HOUR new or resent invites an hour, and a desk may hold MAX_OPEN_INVITES open ones: RateLimited.
//    An owner cannot invite their own sign-in email (Invalid). Returns { id, token, email }. Lookup is by the token's SHA-256;
//    the copyable link (owners only, cleared when the invite closes) carries the token.
// T3 acceptInvite(token): a signed-in person with an open, unexpired invite joins the current demo desk with the invite's role.
//    An unknown, used, revoked or expired token, one from an archived desk, or one whose sender is no longer an owner is NotFound
//    (one answer for all). The sign-in must carry the invite's email and not mark it unverified; otherwise AccessDenied (fails closed
//    when the sign-in token has no email claim). Accepting never demotes: an existing owner stays owner; an existing member becomes owner only when the
//    invite says owner. The invite's title becomes the person's profile title when the desk has no profile for that name yet.
// T4 joinDemo also accepts a usable invite whose email matches the sign-in email when the sign-in says it is verified (true, not
//    missing), so a lost link still lands the right role.
// T7 attachInvite only takes the provider's sign-up link (its accept-ticket link on the issuer host Convex trusts, or the accounts
//    host with a ticket) or the desk landing link with this invite's own token, and a provider invitation id shaped inv_...
// T8 inviteForLink(token) needs no sign-in: the token is the authority. An open, usable invite answers its email and name (so the
//    landing page can fill in the right address) and emailOnly (owner invites: no ticket from a copied link, only from the
//    email, so a forwarded link can never make someone an owner); anything else answers { open: false }, one answer for all.
//    Never the title, link, desk or ids.
// T9 noteLinkTicket(token, clerkId) records a provider invitation the landing page made for that open invite (at most
//    MAX_LINK_TICKETS; past that, or for a closed or owner invite, RateLimited / NotFound). restartInvite and revokeInvite
//    return every recorded provider id so the route cancels them all; the list is emptied when they do.
// T5 Every write appends an auditLog row (actor, action, invite id, time). No email, name or title is logged.
// T6 listInvites returns the newest 100 invites of the current demo desk for owners: email, name, role, title, status, dates and,
//    while pending, the sign-up link. Never the token or its hash.
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { fail, loadMaybe } from "./lib/access";
import { currentDemo, ownerOfCurrent } from "./admin";
import {
  INVITE_DAYS, INVITES_PER_HOUR, MAX_OPEN_INVITES, TOKEN, cleanEmail, cleanInviteName, cleanInviteTitle, hashInviteToken, newInviteToken,
  type InviteView,
} from "../src/lib/team/invite";
import { cleanProfile, upsertProfile } from "../src/lib/people/profiles";

const role = v.union(v.literal("owner"), v.literal("member"));
const HOUR = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();
const expired = (i: Doc<"deskInvites">, now: number) => Date.parse(i.expiresAt) <= now;
/** Sign-up tickets the landing page may make for one invite over its whole life (each copied-link open makes one). */
export const MAX_LINK_TICKETS = 10;
const CLERK_INV = /^inv_[A-Za-z0-9]{1,60}$/;
const providerIds = (inv: Doc<"deskInvites">) => [...new Set([inv.clerkId, ...(inv.linkTicketIds ?? [])].filter((x): x is string => typeof x === "string"))];

async function log(ctx: MutationCtx, workspaceId: Id<"workspaces">, actor: string, action: string, ref: string) {
  await ctx.db.insert("auditLog", { workspaceId, actor, action, ref, at: Date.now() });
}

/** T2 rate limit: new and resent invites by this owner in the last hour. */
async function underHourly(ctx: MutationCtx, actor: string) {
  const rows = await ctx.db.query("auditLog").withIndex("by_actor_at", (q) => q.eq("actor", actor).gte("at", Date.now() - HOUR)).collect();
  return rows.filter((r) => r.action === "invite.create" || r.action === "invite.resend").length < INVITES_PER_HOUR;
}

/** An invite on the current desk that an owner of it may manage; anything else is NotFound so ids never leak across desks. */
async function ownedInvite(ctx: MutationCtx, raw: string) {
  const { me, ws } = await ownerOfCurrent(ctx);
  const inv = await loadMaybe(ctx, "deskInvites", raw);
  if (!inv || inv.workspaceId !== ws._id) return fail("NotFound");
  return { me, ws, inv };
}

export const startInvite = mutation({
  args: { email: v.string(), name: v.string(), role, title: v.union(v.string(), v.null()) },
  handler: async (ctx, a) => {
    const { me, ws } = await ownerOfCurrent(ctx);
    const email = cleanEmail(a.email);
    const name = cleanInviteName(a.name);
    const title = cleanInviteTitle(a.title);
    if (!email || !name || title === "bad") return fail("Invalid");
    const mine = (await ctx.auth.getUserIdentity())?.email;
    if (typeof mine === "string" && cleanEmail(mine) === email) return fail("Invalid"); // no invites to yourself
    const open = await ctx.db.query("deskInvites").withIndex("by_ws_status", (q) => q.eq("workspaceId", ws._id).eq("status", "pending")).take(1000);
    const now = Date.now();
    if (open.some((i) => i.email === email && !expired(i, now))) return fail("Conflict");
    if (open.filter((i) => !expired(i, now)).length >= MAX_OPEN_INVITES || !(await underHourly(ctx, me))) return fail("RateLimited");
    const token = newInviteToken();
    const id = await ctx.db.insert("deskInvites", {
      workspaceId: ws._id, email, name, role: a.role, title, tokenHash: await hashInviteToken(token), status: "pending",
      createdBy: me, createdAt: iso(now), expiresAt: iso(now + INVITE_DAYS * 24 * HOUR),
      clerkId: null, link: null, emailed: false, acceptedBy: null, acceptedAt: null,
    });
    await log(ctx, ws._id, me, "invite.create", id);
    return { id: id as string, token, email };
  },
});

/** The sign-in provider's own sign-up host, derived from the issuer Convex already trusts (CLERK_JWT_ISSUER_DOMAIN):
 *  "x.clerk.accounts.dev" signs up at "x.accounts.dev"; "clerk.example.com" at "accounts.example.com". Null when unknown. */
export function portalHost(issuer = process.env.CLERK_JWT_ISSUER_DOMAIN ?? ""): string | null {
  let h: string;
  try { h = new URL(issuer.includes("://") ? issuer : `https://${issuer}`).hostname; } catch { return null; }
  if (/^[a-z0-9-]+\.clerk\.accounts\.dev$/.test(h)) return h.replace(/\.clerk\.accounts\.dev$/, ".accounts.dev");
  if (/^clerk\.[a-z0-9.-]+\.[a-z]{2,}$/.test(h)) return `accounts.${h.slice("clerk.".length)}`;
  return null;
}

/** The sign-in provider's own API host, the issuer Convex already trusts ("x.clerk.accounts.dev", "clerk.example.com"). */
export function issuerHost(issuer = process.env.CLERK_JWT_ISSUER_DOMAIN ?? ""): string | null {
  try { const h = new URL(issuer.includes("://") ? issuer : `https://${issuer}`).hostname; return h || null; } catch { return null; }
}

/** A link owners may copy: the sign-in provider's own sign-up link with a ticket, or the desk's landing link carrying THIS
 *  invite's token (checked by hash). Anything else, such as a look-alike login page, is refused.
 *  Dec 6 fix: Clerk's invitation link is https://<issuer host>/v1/tickets/accept?ticket=...; only the accounts-host shape was
 *  accepted before, so every real link was refused and the copied link fell back to the desk link, which has no ticket. */
async function linkFits(link: string, inv: Doc<"deskInvites">) {
  let u: URL;
  try { u = new URL(link); } catch { return false; }
  if (u.protocol !== "https:" || u.username || u.password || u.port) return false;
  if (u.hostname === issuerHost() && u.pathname === "/v1/tickets/accept" && u.searchParams.has("ticket")) return true;
  if (u.hostname === portalHost() && u.searchParams.has("__clerk_ticket")) return true;
  const t = u.searchParams.get("invite");
  return (u.pathname === "/" || u.pathname === "/join") && t !== null && TOKEN.test(t) && (await hashInviteToken(t)) === inv.tokenHash;
}

/** The route records what the provider made: its invitation id, the sign-up link, and whether it sent the email. */
export const attachInvite = mutation({
  args: { id: v.string(), clerkId: v.union(v.string(), v.null()), link: v.string(), emailed: v.boolean() },
  handler: async (ctx, { id, clerkId, link, emailed }) => {
    const { me, ws, inv } = await ownedInvite(ctx, id);
    if (inv.status !== "pending") return fail("Conflict");
    if (link.length > 2000 || !(await linkFits(link, inv)) || (clerkId !== null && !CLERK_INV.test(clerkId))) return fail("Invalid");
    await ctx.db.patch(inv._id, { clerkId, link, emailed });
    await log(ctx, ws._id, me, "invite.attach", inv._id);
    return null;
  },
});

/** The provider refused: the invite stays visible as failed, so the owner can resend or revoke it. */
export const failInvite = mutation({
  args: { id: v.string() },
  handler: async (ctx, { id }) => {
    const { me, ws, inv } = await ownedInvite(ctx, id);
    if (inv.status !== "pending") return null;
    await ctx.db.patch(inv._id, { status: "failed", link: null });
    await log(ctx, ws._id, me, "invite.fail", inv._id);
    return null;
  },
});

/** Resend: a new token and a fresh week. The old link stops working here at once; the route revokes the old provider invitation. */
export const restartInvite = mutation({
  args: { id: v.string() },
  handler: async (ctx, { id }) => {
    const { me, ws, inv } = await ownedInvite(ctx, id);
    if (inv.status !== "pending" && inv.status !== "failed") return fail("Conflict");
    if (!(await underHourly(ctx, me))) return fail("RateLimited");
    const token = newInviteToken();
    const now = Date.now();
    await ctx.db.patch(inv._id, { tokenHash: await hashInviteToken(token), status: "pending", expiresAt: iso(now + INVITE_DAYS * 24 * HOUR), link: null, emailed: false, clerkId: null, linkTicketIds: [] });
    await log(ctx, ws._id, me, "invite.resend", inv._id);
    return { id: inv._id as string, token, email: inv.email, oldClerkId: inv.clerkId, oldClerkIds: providerIds(inv) };
  },
});

export const revokeInvite = mutation({
  args: { id: v.string() },
  handler: async (ctx, { id }) => {
    const { me, ws, inv } = await ownedInvite(ctx, id);
    if (inv.status === "accepted") return fail("Conflict");
    if (inv.status === "revoked") return { clerkId: null, clerkIds: [] };
    await ctx.db.patch(inv._id, { status: "revoked", link: null, linkTicketIds: [] });
    await log(ctx, ws._id, me, "invite.revoke", inv._id);
    return { clerkId: inv.clerkId, clerkIds: providerIds(inv) };
  },
});

export const listInvites = query({
  args: {},
  handler: async (ctx): Promise<InviteView[]> => {
    const ident = await ctx.auth.getUserIdentity();
    if (!ident) return [];
    const ws = await currentDemo(ctx);
    if (!ws) return [];
    const row = await ctx.db.query("members").withIndex("by_ws_user", (q) => q.eq("workspaceId", ws._id).eq("userId", ident.subject)).first();
    if (row?.role !== "owner") return [];
    const rows = await ctx.db.query("deskInvites").withIndex("by_ws", (q) => q.eq("workspaceId", ws._id)).order("desc").take(100);
    return rows.map((i) => ({
      id: i._id as string, email: i.email, name: i.name, role: i.role, title: i.title, status: i.status,
      createdAt: i.createdAt, expiresAt: i.expiresAt, acceptedAt: i.acceptedAt,
      link: i.status === "pending" ? i.link : null, emailed: i.emailed,
    }));
  },
});

/** Open, unexpired, on the current desk (an invite from an archived desk dies with it), and its sender is still an owner there,
 *  so a demoted owner cannot keep an invite to themself as a way back in. */
async function usable(ctx: QueryCtx | MutationCtx, inv: Doc<"deskInvites">, ws: Doc<"workspaces">) {
  if (inv.status !== "pending" || expired(inv, Date.now()) || inv.workspaceId !== ws._id) return false;
  const sender = await ctx.db.query("members").withIndex("by_ws_user", (q) => q.eq("workspaceId", ws._id).eq("userId", inv.createdBy)).first();
  return sender?.role === "owner";
}

/** T3, T4: put the signed-in person on the current desk with the invite's role, never lowering a role they already have. */
export async function applyInvite(ctx: MutationCtx, inv: Doc<"deskInvites">, me: string, ws: Doc<"workspaces">) {
  const row = await ctx.db.query("members").withIndex("by_ws_user", (q) => q.eq("workspaceId", ws._id).eq("userId", me)).first();
  if (!row) await ctx.db.insert("members", { workspaceId: ws._id, userId: me, role: inv.role });
  else if (row.role === "member" && inv.role === "owner") await ctx.db.patch(row._id, { role: "owner" });
  const list = ws.profiles ?? [];
  // A new profile only: an existing one with that name is left alone, so an invite can never tie someone else's profile to this account.
  if (!list.some((p) => p.name.toLowerCase() === inv.name.toLowerCase())) {
    const p = cleanProfile({ name: inv.name, title: inv.title, areas: [], startDate: null, userId: me });
    if (p) await ctx.db.patch(ws._id, { profiles: upsertProfile(list, p) });
  }
  await ctx.db.patch(inv._id, { status: "accepted", acceptedBy: me, acceptedAt: new Date().toISOString(), link: null });
  await log(ctx, ws._id, me, "invite.accept", inv._id);
}

/** The display name for someone who joined through an invite: the sign-in name, else the name the owner typed. */
export async function nameFromInvite(ctx: MutationCtx, me: string, fallback: string) {
  const u = await ctx.db.query("users").withIndex("by_subject", (q) => q.eq("subject", me)).first();
  if (!u) await ctx.db.insert("users", { subject: me, name: fallback });
  else if (u.name === me) await ctx.db.patch(u._id, { name: fallback });
}

export const acceptInvite = mutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const ident = await ctx.auth.getUserIdentity();
    if (!ident) return fail("AccessDenied");
    if (!TOKEN.test(token)) return fail("NotFound");
    const hash = await hashInviteToken(token);
    const inv = await ctx.db.query("deskInvites").withIndex("by_hash", (q) => q.eq("tokenHash", hash)).first();
    const ws = await currentDemo(ctx);
    if (!inv || !ws || !(await usable(ctx, inv, ws))) return fail("NotFound");
    // Bound to the invited address: the sign-in must carry that email (and not say it is unverified). No email claim fails closed.
    const email = typeof ident.email === "string" ? cleanEmail(ident.email) : null;
    if (!email || email !== inv.email || ident.emailVerified === false) return fail("AccessDenied");
    await applyInvite(ctx, inv, ident.subject, ws);
    if (!ident.name) await nameFromInvite(ctx, ident.subject, inv.name);
    return { id: ws._id as string, name: ws.name, ownerId: ws.ownerId, role: inv.role };
  },
});

/** T8: what the invite landing page may know before anyone signs in. The token is 256 random bits and only its hash is stored. */
export const inviteForLink = query({
  args: { token: v.string() },
  handler: async (ctx, { token }): Promise<{ open: false } | { open: true; email: string; name: string; emailOnly: boolean }> => {
    if (token.length > 100 || !TOKEN.test(token)) return { open: false };
    const hash = await hashInviteToken(token);
    const inv = await ctx.db.query("deskInvites").withIndex("by_hash", (q) => q.eq("tokenHash", hash)).first();
    const ws = await currentDemo(ctx);
    if (!inv || !ws || !(await usable(ctx, inv, ws))) return { open: false };
    return { open: true, email: inv.email, name: inv.name, emailOnly: inv.role === "owner" };
  },
});

/** T9: the landing page made a provider invitation for this open member invite; keep its id so revoke and resend cancel it. */
export const noteLinkTicket = mutation({
  args: { token: v.string(), clerkId: v.string() },
  handler: async (ctx, { token, clerkId }) => {
    if (token.length > 100 || !TOKEN.test(token) || !CLERK_INV.test(clerkId)) return fail("Invalid");
    const hash = await hashInviteToken(token);
    const inv = await ctx.db.query("deskInvites").withIndex("by_hash", (q) => q.eq("tokenHash", hash)).first();
    const ws = await currentDemo(ctx);
    if (!inv || !ws || inv.role !== "member" || !(await usable(ctx, inv, ws))) return fail("NotFound");
    const list = inv.linkTicketIds ?? [];
    if (list.length >= MAX_LINK_TICKETS) return fail("RateLimited");
    await ctx.db.patch(inv._id, { linkTicketIds: [...list, clerkId] });
    await log(ctx, ws._id, "invite-link", "invite.link_ticket", inv._id);
    return null;
  },
});

/** T4, called from desk:joinDemo: an open invite for the verified sign-in email, if any. */
export async function inviteForEmail(ctx: MutationCtx, rawEmail: unknown, emailVerified: unknown, ws: Doc<"workspaces">) {
  if (emailVerified !== true) return null; // only a sign-in that says the email is verified
  const email = cleanEmail(rawEmail);
  if (!email) return null;
  const rows = await ctx.db.query("deskInvites").withIndex("by_email", (q) => q.eq("email", email)).order("desc").take(20);
  for (const i of rows) if (await usable(ctx, i, ws)) return i;
  return null;
}
