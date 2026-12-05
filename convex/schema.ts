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
  users: defineTable({ subject: v.string(), name: v.string() }).index("by_subject", ["subject"]),
  workspaces: defineTable({ name: v.string(), ownerId: v.string(), demo: v.optional(v.boolean()), archivedAt: v.optional(v.string()), replacedBy: v.optional(v.id("workspaces")), generation: v.optional(v.number()), areas: v.optional(v.array(v.string())),
    // F1: the company this desk belongs to. Absent on the demo desk and on desks made before accounts.
    accountId: v.optional(v.id("accounts")),
    // R19 profiles: a role description per name (title, owned areas, start date). Never a score or a note.
    profiles: v.optional(v.array(v.object({ name: v.string(), title: v.union(v.string(), v.null()), areas: v.array(v.string()), startDate: v.union(v.string(), v.null()), userId: v.optional(v.union(v.string(), v.null())) }))) }).index("by_demo", ["demo"]).index("by_account", ["accountId"]),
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
  }).index("by_hash", ["tokenHash"]).index("by_ws", ["workspaceId"]).index("by_ws_status", ["workspaceId", "status"]).index("by_email", ["email"]),
  // Admin audit trail: who did what to which invite, and when. Ids and actions only: no email, name or title.
  auditLog: defineTable({ workspaceId: v.id("workspaces"), actor: v.string(), action: v.string(), ref: v.string(), at: v.number() })
    .index("by_actor_at", ["actor", "at"]).index("by_ws", ["workspaceId"]),
});
