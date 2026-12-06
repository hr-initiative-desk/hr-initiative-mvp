// Convex schema. Convex has no row level security, so every read and write goes through convex/lib/access.ts (sealed-lane contract, D-002 on Convex).
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  // F1 company accounts (convex/accounts.ts). A company sits above desks; region is set once at creation (us or eu).
  accounts: defineTable({ name: v.string(), ownerId: v.string(), region: v.union(v.literal("us"), v.literal("eu")), createdAt: v.string() }).index("by_owner", ["ownerId"]),
  // Who belongs to a company. Role only: never an email, a score or a note.
  accountMembers: defineTable({ accountId: v.id("accounts"), userId: v.string(), role: v.union(v.literal("owner"), v.literal("admin"), v.literal("member")) })
    .index("by_account_user", ["accountId", "userId"])
    .index("by_user", ["userId"]),
  // F1 part 2: single-use join links for one desk of a company. Only the token's SHA-256 is stored. Never an email or a name.
  accountInvites: defineTable({ accountId: v.id("accounts"), deskId: v.id("workspaces"), role: v.union(v.literal("member"), v.literal("admin")), tokenHash: v.string(), createdBy: v.string(), createdAt: v.number(), expiresAt: v.number(), usedBy: v.optional(v.string()), usedAt: v.optional(v.number()), revokedAt: v.optional(v.number()) })
    .index("by_hash", ["tokenHash"])
    .index("by_account", ["accountId"]),
  // `chosen`: the person set this name themself in Settings (desk:setMyName), so a later sign-in never puts the provider's name back.
  users: defineTable({ subject: v.string(), name: v.string(), chosen: v.optional(v.boolean()) }).index("by_subject", ["subject"]),
  workspaces: defineTable({ name: v.string(), ownerId: v.string(), demo: v.optional(v.boolean()), archivedAt: v.optional(v.string()), replacedBy: v.optional(v.id("workspaces")), generation: v.optional(v.number()), areas: v.optional(v.array(v.string())),
    // F1: the company this desk belongs to. Absent on the demo desk and on desks made before accounts.
    accountId: v.optional(v.id("accounts")),
    // R19 profiles: a role description per name (title, owned areas, start date). Never a score or a note.
    profiles: v.optional(v.array(v.object({ name: v.string(), title: v.union(v.string(), v.null()), areas: v.array(v.string()), startDate: v.union(v.string(), v.null()), userId: v.optional(v.union(v.string(), v.null())), lead: v.optional(v.boolean()) }))),
    // R22 goal dates: one critical date per named project, set by an owner. About a project, never a person.
    goals: v.optional(v.array(v.object({ project: v.string(), date: v.string() }))),
    // The company the desk works for (Mo, Dec 6), printed on every document. Set by an owner.
    company: v.optional(v.string()),
    // R27 project basics: status, a short note and a lead per named project, set by an owner. About a project, never a score of a person.
    projectInfo: v.optional(v.array(v.object({ project: v.string(), status: v.union(v.literal("not_started"), v.literal("active"), v.literal("at_risk"), v.literal("on_hold"), v.literal("done")), note: v.union(v.string(), v.null()), lead: v.union(v.string(), v.null()) }))) }).index("by_demo", ["demo"]).index("by_account", ["accountId"]),
  members: defineTable({ workspaceId: v.id("workspaces"), userId: v.string(), role: v.union(v.literal("owner"), v.literal("member")) })
    .index("by_ws_user", ["workspaceId", "userId"])
    .index("by_user", ["userId"]),
  meetings: defineTable({ workspaceId: v.id("workspaces"), createdBy: v.string(), title: v.string(), notes: v.string(), meetingDate: v.union(v.string(), v.null()), createdAt: v.string(), clientKey: v.optional(v.string()), project: v.optional(v.union(v.string(), v.null())) })
    .index("by_ws_creator", ["workspaceId", "createdBy"])
    .index("by_ws_creator_key", ["workspaceId", "createdBy", "clientKey"]),
  proposals: defineTable({ meetingId: v.id("meetings"), workspaceId: v.id("workspaces"), createdBy: v.string(), status: v.union(v.literal("open"), v.literal("approved"), v.literal("rejected")), data: v.any() })
    .index("by_ws_creator", ["workspaceId", "createdBy"])
    .index("by_meeting", ["meetingId"]),
  items: defineTable({
    workspaceId: v.id("workspaces"), createdBy: v.string(), proposalId: v.union(v.id("proposals"), v.null()),
    title: v.string(), detail: v.union(v.string(), v.null()), status: v.union(v.literal("open"), v.literal("in_progress"), v.literal("done")),
    ownerName: v.union(v.string(), v.null()), dueDate: v.union(v.string(), v.null()), hrFunction: v.string(), sealed: v.boolean(), sourceQuote: v.string(),
    // R16 (optional, so items made before projects stay valid).
    project: v.optional(v.union(v.string(), v.null())),
    roles: v.optional(v.union(v.null(), v.object({ responsible: v.union(v.string(), v.null()), approve: v.union(v.string(), v.null()), consult: v.array(v.string()), support: v.array(v.string()), inform: v.array(v.string()) }))),
    // R17 (optional): the card this one waits on.
    waitsOn: v.optional(v.union(v.id("items"), v.null())),
  }).index("by_ws", ["workspaceId"]).index("by_proposal", ["proposalId"]),
  invites: defineTable({ itemId: v.id("items"), userId: v.string(), acceptedAt: v.union(v.string(), v.null()) })
    .index("by_item_user", ["itemId", "userId"])
    .index("by_user", ["userId"]),
  events: defineTable({ itemId: v.id("items"), actor: v.string(), action: v.string(), before: v.any(), after: v.any(), at: v.string(), undoes: v.optional(v.id("events")) })
    .index("by_item", ["itemId"])
    .index("by_undoes", ["undoes"]),
  // Desk as an MCP server (convex/mcp.ts). A personal access token is stored only as its SHA-256 hash; the prefix is for display.
  mcpTokens: defineTable({
    userId: v.string(), workspaceId: v.id("workspaces"), label: v.string(), scope: v.union(v.literal("read"), v.literal("propose")),
    hash: v.string(), prefix: v.string(), createdAt: v.string(), lastUsedAt: v.union(v.string(), v.null()), revokedAt: v.union(v.string(), v.null()),
    minuteStart: v.number(), minuteHits: v.number(), hourStart: v.number(), hourProposes: v.number(),
    // OAuth connections (convex/oauth.ts): the access token expires; the refresh token (hash only) rotates on every use.
    clientId: v.optional(v.string()), expiresAt: v.optional(v.number()), refreshHash: v.optional(v.string()), refreshExpiresAt: v.optional(v.number()),
    // The refresh token before the last rotation: seeing it again means it was copied, so the connection is revoked.
    prevRefreshHash: v.optional(v.string()),
  }).index("by_hash", ["hash"]).index("by_user_ws", ["userId", "workspaceId"]).index("by_user", ["userId"]).index("by_refresh", ["refreshHash"]).index("by_prev_refresh", ["prevRefreshHash"]),
  // OAuth authorization codes: hash only, single use, five minutes, bound to client, redirect and PKCE challenge.
  mcpCodes: defineTable({
    codeHash: v.string(), userId: v.string(), workspaceId: v.id("workspaces"), clientId: v.string(), clientName: v.string(), redirectUri: v.string(),
    challenge: v.string(), scope: v.union(v.literal("read"), v.literal("propose")), expiresAt: v.number(), used: v.boolean(),
  }).index("by_code", ["codeHash"]).index("by_user", ["userId"]),
  // One row per MCP tool call: the tool name, ok, how many results and when. Never note text, titles, names or quotes.
  mcpCalls: defineTable({ tokenId: v.id("mcpTokens"), userId: v.string(), workspaceId: v.id("workspaces"), tool: v.string(), ok: v.boolean(), count: v.number(), at: v.string(),
    // Closed by finish (once), and for propose_items spent by propose (once), so neither can be replayed.
    closed: v.optional(v.boolean()), spent: v.optional(v.boolean()), clientKey: v.optional(v.string()) })
    .index("by_user_ws", ["userId", "workspaceId"]),
  // Team invites from Settings (convex/team.ts). Owner only. Lookup is by the token's SHA-256 hash. `link` (owners only, while
  // pending) is the sign-up link to paste into a chat; it carries the token, so it is cleared once the invite is used, revoked or fails.
  // Role and title only: never a note or a score.
  deskInvites: defineTable({
    workspaceId: v.id("workspaces"), email: v.string(), name: v.string(), role: v.union(v.literal("owner"), v.literal("member")), title: v.union(v.string(), v.null()),
    tokenHash: v.string(), status: v.union(v.literal("pending"), v.literal("accepted"), v.literal("revoked"), v.literal("failed")),
    createdBy: v.string(), createdAt: v.string(), expiresAt: v.string(),
    clerkId: v.union(v.string(), v.null()), link: v.union(v.string(), v.null()), emailed: v.boolean(),
    acceptedBy: v.union(v.string(), v.null()), acceptedAt: v.union(v.string(), v.null()),
    // Provider invitations the landing page made for a copied link (team:noteLinkTicket), so revoke and resend cancel them too.
    linkTicketIds: v.optional(v.array(v.string())),
  }).index("by_hash", ["tokenHash"]).index("by_ws", ["workspaceId"]).index("by_ws_status", ["workspaceId", "status"]).index("by_email", ["email"]),
  // Weekly Monday brief email (convex/briefMail.ts). One row per desk, set by an owner. `email` is the one address that owner
  // typed. `token` is the unsubscribe capability carried in each email (it can only turn the email off). Never a note or a score.
  briefMail: defineTable({
    workspaceId: v.id("workspaces"), email: v.string(), enabled: v.boolean(), tz: v.string(), offsetMinutes: v.number(),
    token: v.string(), setBy: v.string(), updatedAt: v.string(), lastWeek: v.union(v.string(), v.null()),
    // Addresses that turned the email off from their own link. An owner cannot switch them back on (only the person, signed in with that email).
    optedOut: v.optional(v.array(v.string())),
  }).index("by_ws", ["workspaceId"]).index("by_token", ["token"]).index("by_enabled", ["enabled"]),
  // Weekly Monday brief to one Slack channel (convex/briefSlack.ts). One row per desk, set by an owner. `webhook` is a Slack
  // incoming webhook URL the owner pasted: a secret, never sent back to the browser (only `label` and the last 4 characters).
  briefSlack: defineTable({
    workspaceId: v.id("workspaces"), webhook: v.string(), label: v.string(), enabled: v.boolean(), tz: v.string(), offsetMinutes: v.number(),
    setBy: v.string(), updatedAt: v.string(), lastWeek: v.union(v.string(), v.null()),
  }).index("by_ws", ["workspaceId"]).index("by_enabled", ["enabled"]),
  // What the desk emailed or posted: when, why, where, how many cards, and how it went. Counts only, never card text.
  // `channel` is absent on email rows made before Slack existed; for Slack rows `email` holds the channel label.
  briefMailLog: defineTable({
    channel: v.optional(v.union(v.literal("email"), v.literal("slack"))),
    workspaceId: v.id("workspaces"), kind: v.union(v.literal("scheduled"), v.literal("now"), v.literal("off")),
    status: v.union(v.literal("pending"), v.literal("sent"), v.literal("dry_run"), v.literal("failed"), v.literal("off")),
    email: v.string(), cards: v.number(), held: v.number(), at: v.number(), actor: v.string(), error: v.union(v.string(), v.null()),
  }).index("by_ws_at", ["workspaceId", "at"]),
  // Admin audit trail: who did what to which invite, and when. Ids and actions only: no email, name or title.
  // Live room invites ("join the room"): who asked whom, when, and when it was answered. No content, never a score.
  roomCalls: defineTable({ workspaceId: v.id("workspaces"), from: v.string(), fromName: v.string(), to: v.string(), at: v.number(), startsAt: v.union(v.number(), v.null()), answeredAt: v.union(v.number(), v.null()) })
    .index("by_to_open_at", ["to", "answeredAt", "at"]).index("by_from_at", ["from", "at"]),
  // Where a signed-in person gets room invite emails: their verified sign-in email, recorded by room:hello. `off` from the email's own link.
  roomEmails: defineTable({ userId: v.string(), email: v.string(), token: v.string(), off: v.boolean(), updatedAt: v.number(), lastEmailAt: v.optional(v.number()), day: v.optional(v.string()), dayCount: v.optional(v.number()) })
    .index("by_user", ["userId"]).index("by_token", ["token"]),
  auditLog: defineTable({ workspaceId: v.id("workspaces"), actor: v.string(), action: v.string(), ref: v.string(), at: v.number() })
    .index("by_actor_at", ["actor", "at"]).index("by_ws", ["workspaceId"]),
});
