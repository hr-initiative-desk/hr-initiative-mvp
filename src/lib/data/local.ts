// Local adapter: in-memory, optionally persisted to a Storage (localStorage in the browser). Enforces Repo rules in code.
import type { Repo } from "./repo";
import { isDemoKey, projectName, rolesOf, sourceIdOf, sourceOf } from "./projects";
import { cleanAreas, isArea } from "./areas";
import { isDay, withGoal } from "./goals";
import { companyName } from "./company";
import { checkedProject, ownerName as cleanOwner, renameIn, takenBy, withInfo } from "./projectInfo";
import { cleanProfile, cleanProfiles, upsertProfile } from "@/lib/people/profiles";
import { claimInto } from "@/lib/people/mine";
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
  const roleOf = (u: UserId, ws: string) => s.members.find((m) => m.workspaceId === ws && m.userId === u)?.role ?? null;
  const areasOf = (ws: string) => s.workspaces.find((w) => w.id === ws)?.areas ?? [];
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
  /** Following the links `u` can see from `from` reaches `target` (or loops). Hidden links are never followed, so a refusal never reveals them. */
  const reaches = (u: UserId, from: string, target: string) => {
    const seen = new Set<string>();
    let cur: Item | undefined = s.items.find((x) => x.id === from);
    while (cur) {
      if (cur.id === target) return true;
      if (seen.has(cur.id)) return false;
      seen.add(cur.id);
      const next = shownBlocker(u, cur, cur.waitsOn);
      cur = next ? s.items.find((x) => x.id === next) : undefined;
    }
    return false;
  };
  /** Throws unless `u` may make item `i` wait on `blockerId`: a card `u` can read, in the same desk, no sealed card behind a shared one, no loop. */
  const checkLink = (u: UserId, i: Item, blockerId: string, onSealed: () => Error) => {
    const b = s.items.find((x) => x.id === blockerId);
    if (!b || b.workspaceId !== i.workspaceId || !canRead(u, b)) throw new NotFound();
    if (!i.sealed && b.sealed) throw onSealed();
    if (blockerId === i.id || reaches(u, blockerId, i.id)) throw new Conflict();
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
      const m: Meeting = { id: id(), workspaceId, createdBy: actor, title: input.title, notes: input.notes, meetingDate: input.meetingDate ?? null, createdAt: now(), project, source: sourceOf(ck), sourceId: sourceIdOf(ck), ...(isDemoKey(ck) ? { demo: true } : {}) };
      s.meetings.push(m);
      if (slot) s.meetingKeys[slot] = m.id;
      save();
      return clone(m);
    },
    async listMeetings(actor, workspaceId) {
      if (!isMember(actor, workspaceId)) return [];
      // Desks saved before the demo flag existed: read it off the stored keys, so their demo proposals wait too.
      const demo = new Set(Object.entries(s.meetingKeys ?? {}).filter(([slot]) => isDemoKey((JSON.parse(slot) as string[])[2])).map(([, mid]) => mid));
      return clone(s.meetings.filter((m) => m.workspaceId === workspaceId && m.createdBy === actor).map((m) => (demo.has(m.id) && !m.demo ? { ...m, demo: true } : m)));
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
      if (edits.hrFunction !== undefined && !isArea(edits.hrFunction, areasOf(p.workspaceId))) throw new AccessDenied("Unknown area");
      const item: Item = {
        id: id(), workspaceId: p.workspaceId, createdBy: actor, proposalId: p.id,
        title: edits.title ?? d.title, detail: d.detail, status: "open",
        ownerName: edits.ownerName !== undefined ? edits.ownerName : d.owner.name,
        dueDate: edits.dueDate !== undefined ? edits.dueDate : d.due.date,
        hrFunction: edits.hrFunction ?? d.hr_function, sealed: d.sensitivity.level === "sealed", sourceQuote: d.source_quote,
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
    async reopenProposal(actor, proposalId) {
      const p = ownProposal(actor, proposalId);
      if (p.status === "open") return;
      if (p.status !== "rejected") throw new Conflict("Proposal is not rejected");
      p.status = "open";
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
        checkLink(actor, i, waitsOn, () => new AccessDenied());
      }
      // Compare with what the actor can see, so clearing a hidden link is a no-op and never reveals it.
      const prev = shownBlocker(actor, i, i.waitsOn);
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
      // An event that names a blocker this viewer cannot see is left out whole, so not even its shape gives the link away.
      const hidden = (v: Partial<Item> | null) => !!v && !!v.waitsOn && shownBlocker(actor, i, v.waitsOn) === null;
      return clone(s.events.filter((e) => e.itemId === itemId && !hidden(e.before) && !hidden(e.after)));
    },
    async undoEvent(actor, eventId) {
      const e = s.events.find((x) => x.id === eventId);
      if (!e) throw new NotFound();
      const i = readable(actor, e.itemId);
      if (!e.before || e.action === "created" || e.action === "invited") throw new AccessDenied("This change cannot be undone");
      const fields = Object.keys(e.before) as (keyof Item)[];
      if (fields.includes("sealed") && i.createdBy !== actor) throw new AccessDenied("Only the creator can change sealing");
      if ((fields.includes("project") || fields.includes("ownerName")) && i.createdBy !== actor && roleOf(actor, i.workspaceId) !== "owner") throw new AccessDenied("Only the creator or an owner can change this");
      if (s.events.some((x) => x.undoes === e.id)) throw new Conflict("Already undone");
      const after = (e.after ?? {}) as Record<string, unknown>;
      if (fields.some((f) => ((i as Record<string, unknown>)[f] ?? null) !== (after[f] ?? null))) throw new Conflict();
      const restoreTo = (e.before as Partial<Item>).waitsOn;
      if (fields.includes("waitsOn") && restoreTo) {
        try { checkLink(actor, i, restoreTo, () => new Conflict()); } catch { throw new Conflict(); }
      }
      const before = pick(i, fields);
      Object.assign(i, clone(e.before));
      log({ itemId: i.id, actor, action: "undo", before, after: pick(i, fields), undoes: e.id });
      save();
      return out(actor, i);
    },
    async setArea(actor, itemId, area) {
      const i = readable(actor, itemId);
      if (i.createdBy !== actor && roleOf(actor, i.workspaceId) !== "owner") throw new AccessDenied("Only the creator or an owner can change the area");
      if (!isArea(area, areasOf(i.workspaceId))) throw new AccessDenied("Unknown area");
      if (i.hrFunction === area) return out(actor, i);
      const before = pick(i, ["hrFunction"]);
      i.hrFunction = area;
      log({ itemId, actor, action: "area", before, after: pick(i, ["hrFunction"]) });
      save();
      return out(actor, i);
    },
    async myRole(actor, workspaceId) {
      return roleOf(actor, workspaceId);
    },
    async listAreas(actor, workspaceId) {
      if (!isMember(actor, workspaceId)) return [];
      return [...areasOf(workspaceId)];
    },
    async setAreas(actor, workspaceId, areas) {
      requireMember(actor, workspaceId);
      if (roleOf(actor, workspaceId) !== "owner") throw new AccessDenied("Only owners create areas");
      const ws = s.workspaces.find((w) => w.id === workspaceId)!;
      ws.areas = cleanAreas(areas);
      save();
      return [...ws.areas];
    },
    async listProfiles(actor, workspaceId) {
      if (!isMember(actor, workspaceId)) return [];
      return clone(s.workspaces.find((w) => w.id === workspaceId)?.profiles ?? []);
    },
    async setProfiles(actor, workspaceId, profiles) {
      requireMember(actor, workspaceId);
      if (roleOf(actor, workspaceId) !== "owner") throw new AccessDenied("Only owners edit profiles");
      if (!Array.isArray(profiles) || profiles.length > 400) throw new AccessDenied();
      const ws = s.workspaces.find((w) => w.id === workspaceId)!;
      ws.profiles = cleanProfiles(profiles);
      save();
      return clone(ws.profiles);
    },
    async upsertProfile(actor, workspaceId, profile) {
      requireMember(actor, workspaceId);
      if (roleOf(actor, workspaceId) !== "owner") throw new AccessDenied("Only owners edit profiles");
      const raw = cleanProfile(profile);
      if (!raw) throw new AccessDenied();
      const ws = s.workspaces.find((w) => w.id === workspaceId)!;
      const kept = (ws.profiles ?? []).find((x) => x.name.toLowerCase() === raw.name.toLowerCase())?.userId;
      const p = profile.userId === undefined && kept ? { ...raw, userId: kept } : raw;
      ws.profiles = upsertProfile(ws.profiles ?? [], p);
      save();
      return clone(ws.profiles);
    },
    async claimProfile(actor, workspaceId, name, claim) {
      requireMember(actor, workspaceId);
      const ws = s.workspaces.find((w) => w.id === workspaceId)!;
      const cards = s.items.filter((i) => i.workspaceId === workspaceId);
      ws.profiles = claimInto(ws.profiles ?? [], cards, actor, name, claim, (code) => { throw code === "Conflict" ? new Conflict() : new AccessDenied(); });
      save();
      return clone(ws.profiles);
    },
    async meetingStats(actor, workspaceId) {
      requireMember(actor, workspaceId);
      if (roleOf(actor, workspaceId) !== "owner") throw new AccessDenied("Only owners see insights");
      return s.meetings.filter((m) => m.workspaceId === workspaceId).flatMap((m) => {
        const pids = new Set(s.proposals.filter((p) => p.meetingId === m.id && p.status === "approved").map((p) => p.id));
        const ids = new Set(s.items.filter((i) => i.proposalId && pids.has(i.proposalId) && !i.sealed).map((i) => i.id));
        const firsts = s.events.filter((e) => e.action === "created" && ids.has(e.itemId)).map((e) => e.at).sort();
        // Only meetings with a standard approved card are listed; a sealed-only meeting stays with its creator.
        return firsts[0] ? [{ at: m.createdAt, firstApprovedAt: firsts[0] }] : [];
      });
    },
    async setDue(actor, itemId, dueDate) {
      const i = readable(actor, itemId);
      if (dueDate !== null && !isDay(dueDate)) throw new AccessDenied("Not a date");
      if (i.dueDate === dueDate) return out(actor, i);
      const before = pick(i, ["dueDate"]);
      i.dueDate = dueDate;
      log({ itemId, actor, action: "due", before, after: pick(i, ["dueDate"]) });
      save();
      return out(actor, i);
    },
    async getCompany(actor, workspaceId) {
      if (!isMember(actor, workspaceId)) return "";
      return s.workspaces.find((w) => w.id === workspaceId)?.company ?? "";
    },
    async setCompany(actor, workspaceId, name) {
      requireMember(actor, workspaceId);
      if (roleOf(actor, workspaceId) !== "owner") throw new AccessDenied("Only owners set the company");
      const v = companyName(name);
      if (!v) throw new AccessDenied();
      s.workspaces.find((w) => w.id === workspaceId)!.company = v;
      save();
      return v;
    },
    async listGoals(actor, workspaceId) {
      if (!isMember(actor, workspaceId)) return [];
      return clone(s.workspaces.find((w) => w.id === workspaceId)?.goals ?? []);
    },
    async setGoal(actor, workspaceId, project, date) {
      requireMember(actor, workspaceId);
      if (roleOf(actor, workspaceId) !== "owner") throw new AccessDenied("Only owners set goal dates");
      const ws = s.workspaces.find((w) => w.id === workspaceId)!;
      try { ws.goals = withGoal(ws.goals ?? [], project, date); } catch { throw new AccessDenied(); }
      save();
      return clone(ws.goals);
    },
    async setItemProject(actor, itemId, project) {
      const i = readable(actor, itemId);
      if (i.createdBy !== actor && roleOf(actor, i.workspaceId) !== "owner") throw new AccessDenied("Only the creator or an owner can move a card to another project");
      let next: string | null = null;
      if (project !== null && project.trim()) { try { next = checkedProject(project); } catch { throw new AccessDenied(); } }
      if ((i.project ?? null) === next) return out(actor, i);
      const before = { project: i.project ?? null };
      i.project = next;
      log({ itemId, actor, action: "project", before, after: { project: next } });
      save();
      return out(actor, i);
    },
    async setOwner(actor, itemId, name) {
      const i = readable(actor, itemId);
      if (i.createdBy !== actor && roleOf(actor, i.workspaceId) !== "owner") throw new AccessDenied("Only the creator or an owner can change the owner");
      let next: string | null;
      try { next = cleanOwner(name); } catch { throw new AccessDenied(); }
      if (i.ownerName === next) return out(actor, i);
      const before = pick(i, ["ownerName"]);
      i.ownerName = next;
      log({ itemId, actor, action: "owner", before, after: pick(i, ["ownerName"]) });
      save();
      return out(actor, i);
    },
    async listProjectInfo(actor, workspaceId) {
      if (!isMember(actor, workspaceId)) return [];
      return clone(s.workspaces.find((w) => w.id === workspaceId)?.projectInfo ?? []);
    },
    async setProjectInfo(actor, workspaceId, project, info) {
      requireMember(actor, workspaceId);
      if (roleOf(actor, workspaceId) !== "owner") throw new AccessDenied("Only owners set a project's status");
      const ws = s.workspaces.find((w) => w.id === workspaceId)!;
      try { ws.projectInfo = withInfo(ws.projectInfo ?? [], project, info); } catch { throw new AccessDenied(); }
      save();
      return clone(ws.projectInfo);
    },
    async renameProject(actor, workspaceId, from, to) {
      requireMember(actor, workspaceId);
      if (roleOf(actor, workspaceId) !== "owner") throw new AccessDenied("Only owners rename a project");
      let a: string, b: string;
      try { a = checkedProject(from); b = checkedProject(to); } catch { throw new AccessDenied(); }
      const ws = s.workspaces.find((w) => w.id === workspaceId)!;
      const cards = s.items.filter((i) => i.workspaceId === workspaceId);
      const meets = s.meetings.filter((m) => m.workspaceId === workspaceId);
      // Only names this owner can see count, so a Conflict never reveals a sealed card or someone else's meeting.
      const names = [...cards.filter((i) => canRead(actor, i)).map((i) => i.project), ...meets.filter((m) => m.createdBy === actor).map((m) => m.project), ...(ws.goals ?? []).map((g) => g.project), ...(ws.projectInfo ?? []).map((x) => x.project)];
      if (takenBy(names, a, b)) throw new Conflict("That name is another project already");
      const hit = (p: string | null | undefined) => !!p && p.toLowerCase() === a.toLowerCase();
      // Every card that changes writes its own "project" event, so the law (every change to a card is in its history) holds.
      for (const i of cards) if (hit(i.project) && i.project !== b) { const before = { project: i.project ?? null }; i.project = b; log({ itemId: i.id, actor, action: "project", before, after: { project: b } }); }
      for (const m of meets) if (hit(m.project)) m.project = b;
      ws.goals = renameIn(ws.goals ?? [], a, b);
      ws.projectInfo = renameIn(ws.projectInfo ?? [], a, b);
      save();
      return b;
    },
    async boardShareable(actor, workspaceId) {
      if (!isMember(actor, workspaceId)) return [];
      return s.items.filter((i) => i.workspaceId === workspaceId && !i.sealed).map((i) => out(actor, i));
    },
  };
  return repo;
}
