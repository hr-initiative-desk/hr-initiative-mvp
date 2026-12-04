// Backend-agnostic domain types. Convex or Supabase adapters implement Repo with the same rules.
import type { Proposal } from "@/lib/extraction/postpass";

export type UserId = string;
export type Role = "owner" | "member";
export type ItemStatus = "open" | "in_progress" | "done";

export type Workspace = { id: string; name: string; ownerId: UserId };
export type Meeting = { id: string; workspaceId: string; createdBy: UserId; title: string; notes: string; meetingDate: string | null; createdAt: string };
export type StoredProposal = { id: string; meetingId: string; workspaceId: string; createdBy: UserId; status: "open" | "approved" | "rejected"; data: Proposal };
export type Item = {
  id: string; workspaceId: string; createdBy: UserId; proposalId: string | null;
  title: string; detail: string | null; status: ItemStatus; ownerName: string | null; dueDate: string | null;
  hrFunction: string; sealed: boolean; sourceQuote: string;
};
export type ItemEvent = { id: string; itemId: string; actor: UserId; action: "created" | "moved" | "sealed" | "unsealed" | "undo" | "invited"; before: Partial<Item> | null; after: Partial<Item> | null; at: string; undoes?: string };

export class AccessDenied extends Error { constructor(msg = "Not allowed") { super(msg); this.name = "AccessDenied"; } }
export class NotFound extends Error { constructor(msg = "Not found") { super(msg); this.name = "NotFound"; } }
export class Conflict extends Error { constructor(msg = "Changed by someone else") { super(msg); this.name = "Conflict"; } }
