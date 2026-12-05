// Local adapter: in-memory, optionally persisted to a Storage (localStorage in the browser). Enforces Repo rules in code.
import type { Repo } from "./repo";
import { projectName, rolesOf } from "./projects";
import { AccessDenied, Conflict, MAX_PROJECT, NotFound, type Item, type ItemEvent, type Meeting, type StoredProposal, type UserId, type Workspace } from "./types";

export type KV = { getItem(k: string): string | null; setItem(k: string, v: string): void };

type Invite = { itemId: string; userId: UserId; acceptedAt: string | null };
type State = {
  meetingKeys?: Record<string, string>;
  workspaces: Workspace[];
  members: { workspaceId: string; userId: UserId; role: "owner" | "member" }[];
  meetings: Meeting[];
  proposals: StoredProposal[];
  items: Item[];
  invites: Invite[];
  events: ItemEvent[];
};

const empty = (): State => ({ workspaces: [], members: [], meetings: [], proposals: [], items: [], invites: [], events: [] });
const clone = <T>(v: T): T => structuredClone(v);
const ITEM_FIELDS = ["title", "status", "ownerName", "dueDate", "sealed"] as const;

/** Create a repo. With `storage`, state is loaded from and saved to `key` after every write. */
export function createLocalRepo(opts: { storage?: KV; key?: string; now?: () => string; id?: () => string } = {}): Repo {
  const key = opts.key ?? "hrid-data-v1";
  const now = opts.now ?? (() => new Date().toISOString());
  let n = 0;
  const id = opts.id ?? (() => `${Date.now().toString(36)}-${(n++).toString(36)}-${Math.random().toString(36).slice(2, 8)}`);

  let s: State = empty();
  if (opts.storage) {
    try {
      const raw = opts.storage.getItem(key);
      if (raw) s = { ...empty(), ...JSON.parse(raw) };
    } catch { s = empty(); }
  }
  const save = () => { if (opts.storage) opts.storage.setItem(key, JSON.stringify(s)); };

  const isMember = (u: UserId, ws: string) => s.members.some((m) => m.workspaceId === ws && m.userId === u);
  const requireMember = (u: UserId, ws: string) => { if (!s.workspaces.some((w) => w.id === ws) || !isMember(u, ws)) throw new AccessDenied(); };
  const canRead = (u: UserId, i: Item) =>
    isMember(u, i.workspaceId) && (!i.sealed || i.createdBy === u || s.invites.some((v) => v.itemId === i.id && v.userId === u && v.acceptedAt !== null));
  const readable = (u: UserId, itemId: string) => {
    const i = s.items.find((x) => x.id === itemId);
    if (!i || !canRead(u, i)) throw new NotFound();
    return i;
  };
  const ownProposal = (u: UserId, pid: string) => {
    const p = s.proposals.find((x) => x.id === pid);
    if (!p || p.createdBy !== u || !isMember(u, p.workspaceId)) throw new NotFound();
    return p;
  };
  const pick = (i: Item, fields: readonly (keyof Item)[]): Partial<Item> => Object.fromEntries(fields.map((f) => [f, i[f]])) as Partial<Item>;
  const log = (e: Omit<ItemEvent, "id" | "at">) => { s.events.push({ ...clone(e), id: id(), at: now() }); };
  // R17: a blocker shows only when the actor can read it, and a standard item never points at a sealed one.
  const shownBlocker = (u: UserId, i: Item, blockerId: string | null | undefined): string | null => {
    if (!blockerId) return null;
    const b = s.items.find((x) => x.id === blockerId);
    if (!b || !canRead(u, b) || (!i.sealed && b.sealed)) return null;
    return blockerId;
  };
  const out = (u: UserId, i: Item): Item => ({ ...clone(i), waitsOn: shownBlocker(u, i, i.waitsOn) });
  /** Following waitsOn from `from` reaches `target` (or loops): linking target to from would make a cycle. */
  const reaches = (from: string, target: string) => {
    const seen = new Set<string>();
    for (let cur: string | null | undefined = from; cur; cur = s.items.find((x) => x.id === cur)?.waitsOn) {
      if (cur === target) return true;
      if (seen.has(cur)) return false;
      seen.add(cur);
    }
    return false;
  };
  /** Throws if item `i` may not wait on `blockerId` (validity only; readability is checked by the caller). */
  const checkLink = (i: Item, blockerId: string, onSealed: () => Error) => {
    const b = s.items.find((x) => x.id === blockerId);
    if (!b || b.workspaceId !== i.workspaceId) throw new NotFound();
    if (!i.sealed && b.sealed) throw onSealed();
    if (blockerId === i.id || reaches(blockerId, i.id)) throw new Conflict("That would make a loop");
  };

  const repo: Repo = {
    async createWorkspace(actor, name) {
      const ws: Workspace = { id: id(), name, ownerId: actor };
      s.workspaces.push(ws);
      s.members.push({ workspaceId: ws.id, userId: actor, role: "owner" });
      save();
      return clone(ws);
    },
    async addMember(actor, workspaceId, userId) {
      const ws = s.workspaces.find((w) => w.id === workspaceId);
      if (!ws || ws.ownerId !== actor) throw new AccessDenied();
      if (!isMember(userId, workspaceId)) s.members.push({ workspaceId, userId, role: "member" });
      save();
    },
    async saveMeeting(actor, workspaceId, input) {
      requireMember(actor, workspaceId);
      const ck = input.clientKey;
      if (ck !== undefined && ck.length > 100) throw new AccessDenied("Key too long");
      if (typeof input.project === "string" && input.project.trim().length > MAX_PROJECT) throw new AccessDenied("Project name too long");
      const slot = ck !== undefined ? JSON.stringify([actor, workspaceId, ck]) : null;
      s.meetingKeys ??= {};
      if (slot && s.meetingKeys[slot]) {
        const prior = s.meetings.find((x) => x.id === s.meetingKeys![slot]);
        if (prior) return clone(prior);
      }
      const project = projectName(input.project);
      const m: Meeting = { id: id(), workspaceId, createdBy: actor, title: input.title, notes: input.notes, meetingDate: input.meetingDate ?? null, createdAt: now(), project };
      s.meetings.push(m);
      if (slot) s.meetingKeys[slot] = m.id;
      save();
      return clone(m);
    },
    async listMeetings(actor, workspaceId) {
      if (!isMember(actor, workspaceId)) return [];
      return clone(s.meetings.filter((m) => m.workspaceId === workspaceId && m.createdBy === actor));
    },
    async saveProposals(actor, meetingId, proposals) {
      const m = s.meetings.find((x) => x.id === meetingId);
      if (!m || m.createdBy !== actor || !isMember(actor, m.workspaceId)) throw new NotFound();
      const prior = s.proposals.filter((p) => p.meetingId === meetingId);
      if (prior.length) return clone(prior);
      const rows: StoredProposal[] = proposals.map((data) => ({ id: id(), meetingId, workspaceId: m.workspaceId, createdBy: actor, status: "open", data: clone(data) }));
      s.proposals.push(...rows);
      save();
      return clone(rows);
    },
    async listProposals(actor, workspaceId, o = {}) {
      if (!isMember(actor, workspaceId)) return [];
      return clone(s.proposals.filter((p) => p.workspaceId === workspaceId && p.createdBy === actor && (!o.status || p.status === o.status)));
    },
    async acceptProposal(actor, proposalId, edits = {}) {
      const p = ownProposal(actor, proposalId);
      if (p.status === "approved") {
        const made = s.items.find((i) => i.proposalId === p.id);
        if (made) return clone(made);
      }
      if (p.status !== "open") throw new Conflict("Proposal is not open");
      const d = p.data;
      const item: Item = {
        id: id(), workspaceId: p.workspaceId, createdBy: actor, proposalId: p.id,
        title: edits.title ?? d.title, detail: d.detail, status: "open",
        ownerName: edits.ownerName !== undefined ? edits.ownerName : d.owner.name,
        dueDate: edits.dueDate !== undefined ? edits.dueDate : d.due.date,
        hrFunction: d.hr_function, sealed: d.sensitivity.level === "sealed", sourceQuote: d.source_quote,
        project: s.meetings.find((m) => m.id === p.meetingId)?.project ?? null,
        roles: rolesOf(d.rasci),
      };
      s.items.push(item);
      p.status = "approved";
      log({ itemId: item.id, actor, action: "created", before: null, after: pick(item, ITEM_FIELDS) });
      save();
      return clone(item);
    },
    async rejectProposal(actor, proposalId) {
      const p = ownProposal(actor, proposalId);
      if (p.status === "rejected") return;
      if (p.status !== "open") throw new Conflict("Proposal is not open");
      p.status = "rejected";
      save();
    },
    async listItems(actor, workspaceId) {
      if (!isMember(actor, workspaceId)) return [];
      return s.items.filter((i) => i.workspaceId === workspaceId && canRead(actor, i)).map((i) => out(actor, i));
    },
    async getItem(actor, itemId) { return out(actor, readable(actor, itemId)); },
    async moveItem(actor, itemId, status, o = {}) {
      const i = readable(actor, itemId);
      if (o.expected !== undefined && i.status !== o.expected) throw new Conflict();
      if (i.status === status) return out(actor, i);
      const before = pick(i, ["status"]);
      i.status = status;
      log({ itemId, actor, action: "moved", before, after: pick(i, ["status"]) });
      save();
      return out(actor, i);
    },
    async setSealed(actor, itemId, sealed) {
      const i = readable(actor, itemId);
      if (i.createdBy !== actor) throw new AccessDenied("Only the creator can change sealing");
      if (i.sealed === sealed) return out(actor, i);
      const before = pick(i, ["sealed"]);
      i.sealed = sealed;
      log({ itemId, actor, action: sealed ? "sealed" : "unsealed", before, after: pick(i, ["sealed"]) });
      save();
      return out(actor, i);
    },
    async setWaitsOn(actor, itemId, waitsOn) {
      const i = readable(actor, itemId);
      if (waitsOn !== null) {
        const b = readable(actor, waitsOn);
        if (b.workspaceId !== i.workspaceId) throw new NotFound();
        checkLink(i, waitsOn, () => new AccessDenied("A shared card cannot wait on a sealed one"));
      }
      const prev = i.waitsOn ?? null;
      if (prev === waitsOn) return out(actor, i);
      i.waitsOn = waitsOn;
      log({ itemId, actor, action: "linked", before: { waitsOn: prev }, after: { waitsOn } });
      save();
      return out(actor, i);
    },
    async inviteToItem(actor, itemId, userId) {
      const i = readable(actor, itemId);
      if (i.createdBy !== actor) throw new AccessDenied("Only the creator can invite");
      if (!isMember(userId, i.workspaceId)) throw new AccessDenied("Invitee is not a member");
      if (s.invites.some((v) => v.itemId === itemId && v.userId === userId)) return;
      s.invites.push({ itemId, userId, acceptedAt: null });
      log({ itemId, actor, action: "invited", before: null, after: null });
      save();
    },
    async acceptInvite(actor, itemId) {
      const v = s.invites.find((x) => x.itemId === itemId && x.userId === actor);
      if (!v) throw new NotFound();
      v.acceptedAt = v.acceptedAt ?? now();
      save();
    },
    async listEvents(actor, itemId) {
      const i = s.items.find((x) => x.id === itemId);
      if (!i || !canRead(actor, i)) return [];
      // R17: a hidden blocker's id never shows in history either.
      const hide = (v: Partial<Item> | null) => (v && "waitsOn" in v ? { ...v, waitsOn: shownBlocker(actor, i, v.waitsOn) } : v);
      return clone(s.events.filter((e) => e.itemId === itemId)).map((e) => ({ ...e, before: hide(e.before), after: hide(e.after) }));
    },
    async undoEvent(actor, eventId) {
      const e = s.events.find((x) => x.id === eventId);
      if (!e) throw new NotFound();
      const i = readable(actor, e.itemId);
      if (!e.before || e.action === "created" || e.action === "invited") throw new AccessDenied("This change cannot be undone");
      const fields = Object.keys(e.before) as (keyof Item)[];
      if (fields.includes("sealed") && i.createdBy !== actor) throw new AccessDenied("Only the creator can change sealing");
      if (s.events.some((x) => x.undoes === e.id)) throw new Conflict("Already undone");
      const after = (e.after ?? {}) as Record<string, unknown>;
      if (fields.some((f) => ((i as Record<string, unknown>)[f] ?? null) !== (after[f] ?? null))) throw new Conflict();
      const restoreTo = (e.before as Partial<Item>).waitsOn;
      if (fields.includes("waitsOn") && restoreTo) {
        try { checkLink(i, restoreTo, () => new Conflict()); } catch { throw new Conflict("That link no longer fits"); }
      }
      const before = pick(i, fields);
      Object.assign(i, clone(e.before));
      log({ itemId: i.id, actor, action: "undo", before, after: pick(i, fields), undoes: e.id });
      save();
      return out(actor, i);
    },
    async boardShareable(actor, workspaceId) {
      if (!isMember(actor, workspaceId)) return [];
      return s.items.filter((i) => i.workspaceId === workspaceId && !i.sealed).map((i) => out(actor, i));
    },
  };
  return repo;
}
