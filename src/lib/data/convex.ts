// Convex adapter for the Repo interface. The acting user is whoever the transport is signed in as; the actor argument only picks the transport.
// In the browser one transport is used (the signed-in Clerk user). In tests each actor gets its own identity (convex-test withIdentity).
import type { Repo } from "./repo";
import { AccessDenied, Conflict, NotFound, type Item, type ItemEvent, type Meeting, type Goal, type Profile, type ProjectInfo, type StoredProposal, type UserId, type Workspace } from "./types";

/** Calls a Convex function by name ("desk:listItems") as `actor`. Errors are thrown as received. */
export type Transport = {
  query(actor: UserId, name: string, args: Record<string, unknown>): Promise<unknown>;
  mutation(actor: UserId, name: string, args: Record<string, unknown>): Promise<unknown>;
};

/** The ConvexError code on an error, if any. The data may arrive as an object or a JSON string. */
export function errorCode(e: unknown): string | null {
  let data: unknown = (e as { data?: unknown } | null)?.data;
  if (typeof data === "string") { try { data = JSON.parse(data); } catch { return null; } }
  const code = (data as { code?: unknown } | undefined)?.code;
  return typeof code === "string" ? code : null;
}

function mapError(e: unknown): never {
  const code = errorCode(e);
  if (code === "AccessDenied") throw new AccessDenied();
  if (code === "NotFound") throw new NotFound();
  if (code === "Conflict") throw new Conflict();
  throw e;
}

/** Contract: implements every Repo method over desk.ts, maps ConvexError codes to AccessDenied and NotFound, and returns plain domain objects (id, not _id). */
export function createConvexRepo(t: Transport): Repo {
  const q = <T>(actor: UserId, name: string, args: Record<string, unknown> = {}) => t.query(actor, `desk:${name}`, args).then((r) => r as T, mapError);
  const m = <T>(actor: UserId, name: string, args: Record<string, unknown> = {}) => t.mutation(actor, `desk:${name}`, args).then((r) => r as T, mapError);
  return {
    createWorkspace: (a, name) => m<Workspace>(a, "createWorkspace", { name }),
    addMember: async (a, workspaceId, userId) => { await m(a, "addMember", { workspaceId, userId }); },
    saveMeeting: (a, workspaceId, input) => m<Meeting>(a, "saveMeeting", { workspaceId, title: input.title, notes: input.notes, meetingDate: input.meetingDate ?? null, ...(input.clientKey !== undefined ? { clientKey: input.clientKey } : {}), ...(input.project !== undefined ? { project: input.project } : {}) }),
    listMeetings: (a, workspaceId) => q<Meeting[]>(a, "listMeetings", { workspaceId }),
    saveProposals: (a, meetingId, proposals) => m<StoredProposal[]>(a, "saveProposals", { meetingId, proposals }),
    listProposals: (a, workspaceId, o = {}) => q<StoredProposal[]>(a, "listProposals", o.status ? { workspaceId, status: o.status } : { workspaceId }),
    acceptProposal: (a, proposalId, edits) => m<Item>(a, "acceptProposal", edits ? { proposalId, edits } : { proposalId }),
    rejectProposal: async (a, proposalId) => { await m(a, "rejectProposal", { proposalId }); },
    reopenProposal: async (a, proposalId) => { await m(a, "reopenProposal", { proposalId }); },
    listItems: (a, workspaceId) => q<Item[]>(a, "listItems", { workspaceId }),
    getItem: (a, itemId) => q<Item>(a, "getItem", { itemId }),
    moveItem: (a, itemId, status, o = {}) => m<Item>(a, "moveItem", o.expected !== undefined ? { itemId, status, expected: o.expected } : { itemId, status }),
    setSealed: (a, itemId, sealed) => m<Item>(a, "setSealed", { itemId, sealed }),
    setWaitsOn: (a, itemId, waitsOn) => m<Item>(a, "setWaitsOn", { itemId, waitsOn }),
    inviteToItem: async (a, itemId, userId) => { await m(a, "inviteToItem", { itemId, userId }); },
    acceptInvite: async (a, itemId) => { await m(a, "acceptInvite", { itemId }); },
    listEvents: (a, itemId) => q<ItemEvent[]>(a, "listEvents", { itemId }),
    undoEvent: (a, eventId) => m<Item>(a, "undoEvent", { eventId }),
    setArea: (a, itemId, area) => m<Item>(a, "setArea", { itemId, area }),
    listAreas: (a, workspaceId) => q<string[]>(a, "listAreas", { workspaceId }),
    setAreas: (a, workspaceId, areas) => m<string[]>(a, "setAreas", { workspaceId, areas }),
    myRole: (a, workspaceId) => q<"owner" | "member" | null>(a, "myRole", { workspaceId }),
    boardShareable: (a, workspaceId) => q<Item[]>(a, "boardShareable", { workspaceId }),
    listProfiles: (a, workspaceId) => q<Profile[]>(a, "listProfiles", { workspaceId }),
    setProfiles: (a, workspaceId, profiles) => m<Profile[]>(a, "setProfiles", { workspaceId, profiles }),
    meetingStats: (a, workspaceId) => q<{ at: string; firstApprovedAt: string | null }[]>(a, "meetingStats", { workspaceId }),
    upsertProfile: (a, workspaceId, profile) => m<Profile[]>(a, "upsertProfile", { workspaceId, profile }),
    claimProfile: (a, workspaceId, name, claim) => m<Profile[]>(a, "claimProfile", { workspaceId, name, claim }),
    setDue: (a, itemId, dueDate) => m<Item>(a, "setDue", { itemId, dueDate }),
    getCompany: (a, workspaceId) => q<string>(a, "getCompany", { workspaceId }),
    setCompany: (a, workspaceId, name) => m<string>(a, "setCompany", { workspaceId, name }),
    listGoals: (a, workspaceId) => q<Goal[]>(a, "listGoals", { workspaceId }),
    setGoal: (a, workspaceId, project, date) => m<Goal[]>(a, "setGoal", { workspaceId, project, date }),
    setItemProject: (a, itemId, project) => m<Item>(a, "setItemProject", { itemId, project }),
    setOwner: (a, itemId, ownerName) => m<Item>(a, "setOwner", { itemId, ownerName }),
    listProjectInfo: (a, workspaceId) => q<ProjectInfo[]>(a, "listProjectInfo", { workspaceId }),
    setProjectInfo: (a, workspaceId, project, info) => m<ProjectInfo[]>(a, "setProjectInfo", { workspaceId, project, info: info ? { status: info.status, note: info.note ?? null, lead: info.lead ?? null } : null }),
    renameProject: (a, workspaceId, from, to) => m<string>(a, "renameProject", { workspaceId, from, to }),
  };
}
