// Backend-agnostic domain types. Convex or Supabase adapters implement Repo with the same rules.
import type { Proposal } from "@/lib/extraction/postpass";
import type { Profile } from "@/lib/people/profiles";
import type { ProjectInfo } from "./projectInfo";
export type { Profile, ProjectInfo };

export type UserId = string;
export type Role = "owner" | "member";
export type ItemStatus = "open" | "in_progress" | "done";

export type Workspace = { id: string; name: string; ownerId: UserId; areas?: string[]; profiles?: Profile[]; goals?: Goal[]; projectInfo?: ProjectInfo[]; company?: string };
/** R22: a project's goal date (the critical date a desk owner sets). Deadline suggestions are worked back from it. */
export type Goal = { project: string; date: string };
/** At most this many goal dates per desk. */
export const MAX_GOALS = 200;
/** Who does what on an item, copied from the approved proposal's RASCI. Names only; never a score. */
export type Roles = { responsible: string | null; approve: string | null; consult: string[]; support: string[]; inform: string[] };
/** Project names are free text (at most 80 characters). A reading with no project uses its meeting title. */
export const MAX_PROJECT = 80;
export type Meeting = { id: string; workspaceId: string; createdBy: UserId; title: string; notes: string; meetingDate: string | null; createdAt: string; project?: string | null; source?: "granola" | "tactiq" | null; sourceId?: string | null; /** Proposed by another app over MCP. */ fromApp?: boolean; /** Loaded by the demo desk (key "hrid-demo-..."): its proposals wait for a person at every AI help level. */ demo?: boolean };
export type StoredProposal = { id: string; meetingId: string; workspaceId: string; createdBy: UserId; status: "open" | "approved" | "rejected"; data: Proposal };
export type Item = {
  id: string; workspaceId: string; createdBy: UserId; proposalId: string | null;
  title: string; detail: string | null; status: ItemStatus; ownerName: string | null; dueDate: string | null;
  hrFunction: string; sealed: boolean; sourceQuote: string;
  /** The project the meeting belonged to; null for items made before projects existed. */
  project?: string | null;
  /** RASCI names from the proposal; null for older items. */
  roles?: Roles | null;
  /** R17: id of the item this one waits on (same workspace). Reads return null when the actor may not see the link. */
  waitsOn?: string | null;
};
export type ItemEvent = { id: string; itemId: string; actor: UserId; action: "created" | "moved" | "sealed" | "unsealed" | "undo" | "invited" | "linked" | "area" | "due" | "project" | "owner"; before: Partial<Item> | null; after: Partial<Item> | null; at: string; undoes?: string };

export class AccessDenied extends Error { constructor(msg = "Not allowed") { super(msg); this.name = "AccessDenied"; } }
export class NotFound extends Error { constructor(msg = "Not found") { super(msg); this.name = "NotFound"; } }
export class Conflict extends Error { constructor(msg = "Changed by someone else") { super(msg); this.name = "Conflict"; } }
