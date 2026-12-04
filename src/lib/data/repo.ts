// R-Tier 1 contract for every data adapter (docs/contracts/sealed-lane.md, enforced in code for adapters without row level security).
import type { Item, ItemEvent, ItemStatus, Meeting, StoredProposal, UserId, Workspace } from "./types";
import type { Proposal } from "@/lib/extraction/postpass";

/**
 * Every method takes the acting user first. Rules (each must hold for every adapter):
 * R1 Non-members of a workspace get AccessDenied from every method that names that workspace, and see nothing from list methods.
 * R2 Meetings and proposals are creator only: list methods return only the actor's own; get or act on another's throws NotFound (do not leak existence).
 * R3 A sealed item is readable only by its creator and users whose invite is accepted. Everyone else: absent from listItems, NotFound from getItem, empty from listEvents.
 * R4 An invite that is not accepted grants nothing.
 * R5 Events are append-only: there is no update or delete method, and mutating a returned array or object never changes stored data.
 * R6 boardShareable never returns a sealed item, even to its creator.
 * R7 Only the creator can seal or unseal; each change writes an event.
 * R8 Nothing becomes an Item except through acceptProposal by the proposal's creator. Accepting writes a "created" event; a proposal sealed by sensitivity creates a sealed item.
 * R9 Every change to an item (move, seal, unseal, undo, accept) writes exactly one event. undoEvent restores the "before" state and writes a new "undo" event; it never deletes the original.
 * R10 Any user who can read an item may move it; anyone else gets NotFound.
 */
export interface Repo {
  createWorkspace(actor: UserId, name: string): Promise<Workspace>;
  addMember(actor: UserId, workspaceId: string, userId: UserId, role?: "member"): Promise<void>;
  saveMeeting(actor: UserId, workspaceId: string, input: { title: string; notes: string; meetingDate?: string | null }): Promise<Meeting>;
  listMeetings(actor: UserId, workspaceId: string): Promise<Meeting[]>;
  saveProposals(actor: UserId, meetingId: string, proposals: Proposal[]): Promise<StoredProposal[]>;
  listProposals(actor: UserId, workspaceId: string, opts?: { status?: StoredProposal["status"] }): Promise<StoredProposal[]>;
  acceptProposal(actor: UserId, proposalId: string, edits?: Partial<Pick<Item, "title" | "ownerName" | "dueDate">>): Promise<Item>;
  rejectProposal(actor: UserId, proposalId: string): Promise<void>;
  listItems(actor: UserId, workspaceId: string): Promise<Item[]>;
  getItem(actor: UserId, itemId: string): Promise<Item>;
  moveItem(actor: UserId, itemId: string, status: ItemStatus): Promise<Item>;
  setSealed(actor: UserId, itemId: string, sealed: boolean): Promise<Item>;
  inviteToItem(actor: UserId, itemId: string, userId: UserId): Promise<void>;
  acceptInvite(actor: UserId, itemId: string): Promise<void>;
  listEvents(actor: UserId, itemId: string): Promise<ItemEvent[]>;
  undoEvent(actor: UserId, eventId: string): Promise<Item>;
  boardShareable(actor: UserId, workspaceId: string): Promise<Item[]>;
}
