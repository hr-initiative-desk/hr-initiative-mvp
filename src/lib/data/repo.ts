// R-Tier 1 contract for every data adapter (docs/contracts/sealed-lane.md, enforced in code for adapters without row level security).
import type { ProjectInfoInput } from "./projectInfo";
import type { Goal, Item, ItemEvent, ItemStatus, Meeting, Profile, ProjectInfo, StoredProposal, UserId, Workspace } from "./types";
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
 * Safe retries and races (Conflict is thrown as the Conflict error class; ConvexError code "Conflict" on Convex):
 * R11 saveMeeting with a clientKey is idempotent per actor and workspace: the same key returns the first meeting and stores no second row. Keys are at most 100 characters (longer: AccessDenied).
 * R12 saveProposals runs once per meeting: a second call on a meeting that already has proposals returns the stored proposals unchanged and stores nothing new.
 * R13 acceptProposal on a proposal its creator already approved returns the item it created (same id), with no second item and no second "created" event; edits sent with the retry are ignored. rejectProposal on an already rejected proposal is a no-op. Accepting a rejected proposal or rejecting an approved one throws Conflict.
 * R14 A move or seal change that changes nothing returns the item and writes no event. moveItem takes an optional `expected` status; if the item's current status differs, it throws Conflict and changes nothing. inviteToItem writes an "invited" event only when the invite is new.
 * R15 undoEvent throws Conflict, changing nothing, when the event was already undone, or when any field the event changed no longer holds the event's "after" value (someone changed it since). An event stays undone for good: after an undo is itself undone (redo), only the newest event can be undone.
 * R16 Projects: saveMeeting stores input.project trimmed, or null when blank (never the creator-only meeting title) or when the sensitivity net flags it; longer than 80 characters: AccessDenied.
 *     acceptProposal copies the meeting's project and the proposal's RASCI names (roles) onto the item. A sealed item's roles are as sealed as the item.
 * R17 Waits on: setWaitsOn links an item to one blocker (or clears it with null). The item must be readable by the actor (else NotFound); a non-null blocker must be an item
 *     the actor can read in the same workspace (else NotFound). Linking an item to itself, or a link that would make a cycle, throws Conflict and changes nothing.
 *     A standard item may not wait on a sealed item: AccessDenied. Setting the current value returns the item and writes no event; otherwise exactly one "linked" event
 *     with before {waitsOn: old ?? null} and after {waitsOn: new}. listItems, getItem and boardShareable return waitsOn only when the actor can read the blocker and
 *     not (the item is standard and the blocker is sealed); otherwise waitsOn is null. undoEvent on a "linked" event restores the previous link (R9, R15), and throws
 *     Conflict, changing nothing, when that link is no longer valid (a cycle, or a standard item whose old blocker is now sealed).
 */
export interface Repo {
  createWorkspace(actor: UserId, name: string): Promise<Workspace>;
  addMember(actor: UserId, workspaceId: string, userId: UserId, role?: "member"): Promise<void>;
  saveMeeting(actor: UserId, workspaceId: string, input: { title: string; notes: string; meetingDate?: string | null; clientKey?: string; project?: string | null }): Promise<Meeting>;
  listMeetings(actor: UserId, workspaceId: string): Promise<Meeting[]>;
  saveProposals(actor: UserId, meetingId: string, proposals: Proposal[]): Promise<StoredProposal[]>;
  listProposals(actor: UserId, workspaceId: string, opts?: { status?: StoredProposal["status"] }): Promise<StoredProposal[]>;
  acceptProposal(actor: UserId, proposalId: string, edits?: Partial<Pick<Item, "title" | "ownerName" | "dueDate" | "hrFunction">>): Promise<Item>;
  rejectProposal(actor: UserId, proposalId: string): Promise<void>;
  /** Undo for a reject: puts the creator's own rejected proposal back in "Needs your yes". Open is a no-op; approved throws Conflict. */
  reopenProposal(actor: UserId, proposalId: string): Promise<void>;
  listItems(actor: UserId, workspaceId: string): Promise<Item[]>;
  getItem(actor: UserId, itemId: string): Promise<Item>;
  moveItem(actor: UserId, itemId: string, status: ItemStatus, opts?: { expected?: ItemStatus }): Promise<Item>;
  setSealed(actor: UserId, itemId: string, sealed: boolean): Promise<Item>;
  inviteToItem(actor: UserId, itemId: string, userId: UserId): Promise<void>;
  acceptInvite(actor: UserId, itemId: string): Promise<void>;
  listEvents(actor: UserId, itemId: string): Promise<ItemEvent[]>;
  undoEvent(actor: UserId, eventId: string): Promise<Item>;
  setWaitsOn(actor: UserId, itemId: string, waitsOn: string | null): Promise<Item>;
  /** R18 Areas (Mo, Dec 5: the reader picks; the creator or an owner changes it; only owners create areas).
   *  setArea: the card's creator or a desk owner (members role "owner") moves a readable card to a built-in area or one of the
   *  desk's custom areas; anyone else, or an unknown area: AccessDenied. It writes an "area" event that undo can reverse; a no-op
   *  writes nothing. acceptProposal (creator only already) takes the same area check for edits.hrFunction.
   *  listAreas returns the desk's custom areas ([] for non-members). setAreas: owners only, list cleaned by cleanAreas; it never
   *  changes cards already in an area that is removed. myRole: "owner", "member" or null for non-members. */
  setArea(actor: UserId, itemId: string, area: string): Promise<Item>;
  listAreas(actor: UserId, workspaceId: string): Promise<string[]>;
  setAreas(actor: UserId, workspaceId: string, areas: string[]): Promise<string[]>;
  myRole(actor: UserId, workspaceId: string): Promise<"owner" | "member" | null>;
  boardShareable(actor: UserId, workspaceId: string): Promise<Item[]>;
  /** R19 Profiles (Mo, Dec 5): who someone is on the desk (title, areas they own, start date), so the desk can suggest an owner.
   *  listProfiles: members get the desk's profiles ([] for non-members). setProfiles: owners only (else AccessDenied); the list is
   *  cleaned by cleanProfiles (one per name, at most 200) and replaces the stored list; an archived Convex desk throws Conflict.
   *  upsertProfile: owners only; changes the one profile with that name (case-insensitive) on the stored list, so two owners
   *  editing different people never overwrite each other. A profile with no usable name: AccessDenied.
   *  A profile describes a role. It has no score, rating or note field, and no rule ranks people by it. */
  listProfiles(actor: UserId, workspaceId: string): Promise<Profile[]>;
  setProfiles(actor: UserId, workspaceId: string, profiles: Profile[]): Promise<Profile[]>;
  upsertProfile(actor: UserId, workspaceId: string, profile: Profile): Promise<Profile[]>;
  /** R23 "This is me" (Dec 5): a member ties a name on the cards to their own account (claim) or lets go of it (claim false).
   *  The name must be an unlinked profile or an owner on an unsealed card of this desk (else AccessDenied), so a claim never
   *  reveals a sealed card. A profile linked to someone else: Conflict (an owner moves it with upsertProfile). Letting go of a
   *  name that is not yours: AccessDenied. Creates a bare profile (no title, areas or date) when none exists. Gives no extra
   *  read access: it only says which cards are "yours". Returns the desk's profiles. */
  claimProfile(actor: UserId, workspaceId: string, name: string, claim: boolean): Promise<Profile[]>;
  /** R20 Insights (PRD 13.1): owners only (members and non-members: AccessDenied). One row per meeting that has at least one
   *  approved card that is standard now, every creator's, with only { at: createdAt, firstApprovedAt }. A meeting whose cards are
   *  all sealed or unapproved gets no row, so neither its existence nor its time reaches the owner. No title, notes, creator or id. */
  meetingStats(actor: UserId, workspaceId: string): Promise<{ at: string; firstApprovedAt: string | null }[]>;
  /** R21 Due dates (Mo, Dec 5: a suggested deadline is applied only by a person's tap, and can be undone).
   *  setDue: anyone who can read a card may set or clear its due date (same reach as move, R10); others get NotFound.
   *  The date must be a real calendar day as YYYY-MM-DD, or null to clear; anything else: AccessDenied. Setting the current
   *  value returns the item and writes no event; otherwise exactly one "due" event with before {dueDate} and after {dueDate},
   *  which undoEvent reverses (R9, R15). */
  setDue(actor: UserId, itemId: string, dueDate: string | null): Promise<Item>;
  /** R22 Goal dates: one critical date per named project, set by a desk owner (the project manager).
   *  listGoals: members get the desk's goals sorted by project name ([] for non-members). setGoal: owners only (members:
   *  AccessDenied; non-members: AccessDenied or NotFound). The project name is cleaned by projectName (R16); a blank or
   *  flagged name: AccessDenied. A date must be a real YYYY-MM-DD day; null removes the goal. At most MAX_GOALS per desk
   *  (one more: AccessDenied). An archived Convex desk throws Conflict. Returns the new list. A goal is about a project,
   *  never a person: it has no owner, score or note. */
  listGoals(actor: UserId, workspaceId: string): Promise<Goal[]>;
  /** The company the desk works for (Mo, Dec 6), printed on every document. getCompany: members get it ("" when none is set,
   *  or for non-members). setCompany: owners only (members: AccessDenied); the name is cleaned by companyName, and a blank or
   *  over-long name is AccessDenied. Returns the saved name. */
  getCompany(actor: UserId, workspaceId: string): Promise<string>;
  setCompany(actor: UserId, workspaceId: string, name: string): Promise<string>;
  setGoal(actor: UserId, workspaceId: string, project: string, date: string | null): Promise<Goal[]>;
  /** R27 Project basics (Mo, Dec 6). Everything here writes history or can be put back, and respects roles:
   *  setItemProject: the card's creator or a desk owner moves a readable card to another project (or none, with null); anyone
   *  else: AccessDenied; a card they cannot read: NotFound. The name is cleaned like R16 (blank: none; flagged or longer than
   *  80 characters: AccessDenied). One "project" event with before {project} and after {project}, which undoEvent reverses;
   *  the same project writes nothing.
   *  setOwner: the card's creator or a desk owner sets or clears the card's owner name (at most 80 characters, with a letter,
   *  else AccessDenied). One "owner" event with before {ownerName} and after {ownerName}, undoable; the same name writes nothing.
   *  listProjectInfo: members get the desk's project status, note and lead ([] for non-members).
   *  setProjectInfo: owners only (members AccessDenied, non-members AccessDenied or NotFound). Status is one of
   *  PROJECT_STATUSES; the note (at most 160 characters) is refused when the sensitivity net flags it, since everyone reads it.
   *  null removes the info. An archived Convex desk throws Conflict. Returns the new list.
   *  renameProject: owners only. Renames the project on every card and meeting of the desk that carries it (sealed ones
   *  too: only the label changes, nothing is revealed), and on its goal date and info. A new name that is another project
   *  already: Conflict, changing nothing. Returns the new name. Undo is a rename back. */
  setItemProject(actor: UserId, itemId: string, project: string | null): Promise<Item>;
  setOwner(actor: UserId, itemId: string, ownerName: string | null): Promise<Item>;
  listProjectInfo(actor: UserId, workspaceId: string): Promise<ProjectInfo[]>;
  setProjectInfo(actor: UserId, workspaceId: string, project: string, info: ProjectInfoInput | null): Promise<ProjectInfo[]>;
  renameProject(actor: UserId, workspaceId: string, from: string, to: string): Promise<string>;
}
