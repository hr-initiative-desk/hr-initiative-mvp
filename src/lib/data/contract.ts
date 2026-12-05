// R-Tier 1 contract suite for every Repo adapter (rules R1 to R16 in ./repo.ts). Not a test file on its own:
// each adapter's test file calls repoContract with a factory that returns a fresh, empty repo.
import { describe, it, expect, beforeEach } from "vitest";
import type { Repo } from "@/lib/data/repo";
import { AccessDenied, Conflict, NotFound, type Item, type Workspace } from "@/lib/data/types";
import type { Proposal } from "@/lib/extraction/postpass";

export const OWNER = "owner";
export const COLLEAGUE = "colleague"; // member, never invited
export const INVITEE = "invitee"; // member, invited to the sealed item
export const STRANGER = "stranger"; // not a member

export function proposal(over: Partial<Proposal> = {}): Proposal {
  return {
    temp_id: "i1",
    title: "Send benefits guide to managers",
    detail: null,
    source_quote: "Priya will send the benefits guide to managers by Friday.",
    hr_function: "TR",
    owner: { name: "Priya", status: "stated", evidence: "Priya will send" },
    due: { date: "2026-12-11", raw: "by Friday", status: "relative_resolved" },
    sensitivity: { level: "standard", categories: [], reason: "Team logistics only." },
    rasci: { responsible: "Priya", approve: null, consult: [], support: [], inform: [], basis: "stated" },
    flags: [],
    ...over,
  };
}

export function sealedProposal(): Proposal {
  return proposal({
    temp_id: "i2",
    title: "Cover reports while Marcus is out",
    source_quote: "Marcus is on medical leave until January, so Lee covers his reports.",
    owner: { name: "Lee", status: "stated", evidence: "Lee covers" },
    due: { date: null, raw: null, status: "missing" },
    sensitivity: { level: "sealed", categories: ["medical", "leave"], reason: "Mentions one person's medical leave." },
    flags: ["sealed_by_net"],
  });
}

export async function rejects(p: Promise<unknown>, ...types: Array<new (...a: never[]) => Error>) {
  let err: unknown = null;
  try {
    await p;
  } catch (e) {
    err = e;
  }
  expect(err, "expected the call to reject").not.toBeNull();
  if (types.length) expect(types.some((t) => err instanceof t), `unexpected error: ${String(err)}`).toBe(true);
}

export async function deniedOrEmpty(p: Promise<unknown[]>) {
  try {
    const rows = await p;
    expect(rows).toEqual([]);
  } catch (e) {
    expect(e).toBeInstanceOf(AccessDenied);
  }
}

export type World = { repo: Repo; ws: Workspace; standard: Item; sealed: Item; meetingId: string };

export async function world(repo: Repo): Promise<World> {
  const ws = await repo.createWorkspace(OWNER, "People team");
  await repo.addMember(OWNER, ws.id, COLLEAGUE);
  await repo.addMember(OWNER, ws.id, INVITEE);
  const meeting = await repo.saveMeeting(OWNER, ws.id, { title: "Open enrollment kickoff", notes: "Priya will send the benefits guide to managers by Friday.", meetingDate: "2026-12-07" });
  const stored = await repo.saveProposals(OWNER, meeting.id, [proposal(), sealedProposal()]);
  const standard = await repo.acceptProposal(OWNER, stored[0].id);
  const sealed = await repo.acceptProposal(OWNER, stored[1].id);
  await repo.inviteToItem(OWNER, sealed.id, INVITEE);
  return { repo, ws, standard, sealed, meetingId: meeting.id };
}

/** Runs every R1 to R15 contract test against repos built by `make` (each call must return a fresh, empty repo). */
export function repoContract(label: string, make: () => Repo): void {
  describe(`${label} repo: setup`, () => {
    it("creates a workspace owned by the actor", async () => {
      const repo = make();
      const ws = await repo.createWorkspace(OWNER, "People team");
      expect(ws.ownerId).toBe(OWNER);
      expect(ws.name).toBe("People team");
      expect(await repo.listItems(OWNER, ws.id)).toEqual([]);
    });

    it("only the workspace owner can add members", async () => {
      const { repo, ws } = await world(make());
      await rejects(repo.addMember(COLLEAGUE, ws.id, "someone"), AccessDenied, NotFound);
      await rejects(repo.addMember(STRANGER, ws.id, STRANGER), AccessDenied, NotFound);
      await deniedOrEmpty(repo.listItems(STRANGER, ws.id));
    });
  });

  describe(`${label}: R1 non-members`, () => {
    let w: World;
    beforeEach(async () => { w = await world(make()); });

    it("see nothing from list methods", async () => {
      await deniedOrEmpty(w.repo.listItems(STRANGER, w.ws.id));
      await deniedOrEmpty(w.repo.listMeetings(STRANGER, w.ws.id));
      await deniedOrEmpty(w.repo.listProposals(STRANGER, w.ws.id));
      await deniedOrEmpty(w.repo.boardShareable(STRANGER, w.ws.id));
    });

    it("get AccessDenied when writing to the workspace", async () => {
      await rejects(w.repo.saveMeeting(STRANGER, w.ws.id, { title: "x", notes: "y" }), AccessDenied);
    });

    it("cannot read or move a standard item", async () => {
      await rejects(w.repo.getItem(STRANGER, w.standard.id), NotFound, AccessDenied);
      await rejects(w.repo.moveItem(STRANGER, w.standard.id, "done"), NotFound, AccessDenied);
      expect((await w.repo.getItem(OWNER, w.standard.id)).status).not.toBe("done");
    });

    it("are isolated across workspaces: another visitor's workspace shows nothing", async () => {
      const other = await w.repo.createWorkspace(STRANGER, "Visitor B");
      expect(await w.repo.listItems(STRANGER, other.id)).toEqual([]);
      await deniedOrEmpty(w.repo.listItems(OWNER, other.id));
    });
  });

  describe(`${label}: R2 meetings and proposals are creator only`, () => {
    it("other members, including the workspace owner, cannot see or act on them", async () => {
      const { repo, ws } = await world(make());
      const m = await repo.saveMeeting(COLLEAGUE, ws.id, { title: "Colleague 1:1 prep", notes: "Colleague notes." });
      const [p] = await repo.saveProposals(COLLEAGUE, m.id, [proposal({ temp_id: "c1", title: "Colleague task" })]);

      expect((await repo.listMeetings(COLLEAGUE, ws.id)).map((x) => x.id)).toEqual([m.id]);
      expect((await repo.listProposals(COLLEAGUE, ws.id)).map((x) => x.id)).toEqual([p.id]);

      const ownerMeetings = await repo.listMeetings(OWNER, ws.id);
      expect(ownerMeetings.some((x) => x.id === m.id)).toBe(false);
      expect(ownerMeetings.every((x) => x.createdBy === OWNER)).toBe(true);
      const ownerProps = await repo.listProposals(OWNER, ws.id);
      expect(ownerProps.some((x) => x.id === p.id)).toBe(false);
      expect(ownerProps.every((x) => x.createdBy === OWNER)).toBe(true);

      expect(await repo.listMeetings(INVITEE, ws.id)).toEqual([]);
      expect(await repo.listProposals(INVITEE, ws.id)).toEqual([]);
    });

    it("acting on another user's meeting or proposal throws NotFound", async () => {
      const { repo, ws } = await world(make());
      const m = await repo.saveMeeting(COLLEAGUE, ws.id, { title: "Colleague notes", notes: "n" });
      const [p] = await repo.saveProposals(COLLEAGUE, m.id, [proposal()]);
      await rejects(repo.saveProposals(OWNER, m.id, [proposal()]), NotFound);
      await rejects(repo.acceptProposal(OWNER, p.id), NotFound);
      await rejects(repo.rejectProposal(OWNER, p.id), NotFound);
      expect((await repo.listProposals(COLLEAGUE, ws.id))[0].status).toBe("open");
    });

    it("filters proposals by status", async () => {
      const { repo, ws } = await world(make());
      const approved = await repo.listProposals(OWNER, ws.id, { status: "approved" });
      expect(approved).toHaveLength(2);
      expect(await repo.listProposals(OWNER, ws.id, { status: "open" })).toEqual([]);
    });
  });

  describe(`${label}: R3 sealed items`, () => {
    let w: World;
    beforeEach(async () => { w = await world(make()); });

    it("are absent from a non-invited member's listItems", async () => {
      const ids = (await w.repo.listItems(COLLEAGUE, w.ws.id)).map((i) => i.id);
      expect(ids).toContain(w.standard.id);
      expect(ids).not.toContain(w.sealed.id);
    });

    it("throw NotFound from getItem for a non-invited member", async () => {
      await rejects(w.repo.getItem(COLLEAGUE, w.sealed.id), NotFound);
    });

    it("return no events to a non-invited member", async () => {
      let events: unknown[] = [];
      try { events = await w.repo.listEvents(COLLEAGUE, w.sealed.id); } catch { events = []; }
      expect(events).toEqual([]);
    });

    it("are visible to the creator", async () => {
      const ids = (await w.repo.listItems(OWNER, w.ws.id)).map((i) => i.id);
      expect(ids).toContain(w.sealed.id);
      expect((await w.repo.getItem(OWNER, w.sealed.id)).sealed).toBe(true);
      expect((await w.repo.listEvents(OWNER, w.sealed.id)).length).toBeGreaterThan(0);
    });
  });

  describe(`${label}: R4 invites`, () => {
    let w: World;
    beforeEach(async () => { w = await world(make()); });

    it("a pending invite grants nothing", async () => {
      expect((await w.repo.listItems(INVITEE, w.ws.id)).map((i) => i.id)).not.toContain(w.sealed.id);
      await rejects(w.repo.getItem(INVITEE, w.sealed.id), NotFound);
      let events: unknown[] = [];
      try { events = await w.repo.listEvents(INVITEE, w.sealed.id); } catch { events = []; }
      expect(events).toEqual([]);
      await rejects(w.repo.moveItem(INVITEE, w.sealed.id, "done"), NotFound);
    });

    it("an accepted invite grants read", async () => {
      await w.repo.acceptInvite(INVITEE, w.sealed.id);
      expect((await w.repo.listItems(INVITEE, w.ws.id)).map((i) => i.id)).toContain(w.sealed.id);
      expect((await w.repo.getItem(INVITEE, w.sealed.id)).id).toBe(w.sealed.id);
      expect((await w.repo.listEvents(INVITEE, w.sealed.id)).length).toBeGreaterThan(0);
    });

    it("accepting an invite you never got grants nothing", async () => {
      try { await w.repo.acceptInvite(COLLEAGUE, w.sealed.id); } catch { /* rejecting is fine */ }
      expect((await w.repo.listItems(COLLEAGUE, w.ws.id)).map((i) => i.id)).not.toContain(w.sealed.id);
      await rejects(w.repo.getItem(COLLEAGUE, w.sealed.id), NotFound);
    });

    it("only the item creator can invite", async () => {
      await w.repo.acceptInvite(INVITEE, w.sealed.id);
      await rejects(w.repo.inviteToItem(INVITEE, w.sealed.id, COLLEAGUE));
      try { await w.repo.acceptInvite(COLLEAGUE, w.sealed.id); } catch { /* fine */ }
      await rejects(w.repo.getItem(COLLEAGUE, w.sealed.id), NotFound);
    });
  });

  describe(`${label}: R5 events are append-only`, () => {
    it("exposes no update or delete method for events", () => {
      const repo = make() as unknown as Record<string, unknown>;
      for (const name of ["updateEvent", "deleteEvent", "removeEvent", "deleteItem", "createItem"]) {
        expect(repo[name]).toBeUndefined();
      }
    });

    it("mutating returned events never changes stored data", async () => {
      const { repo, standard } = await world(make());
      const first = await repo.listEvents(OWNER, standard.id);
      const snapshot = structuredClone(first);
      first[0].action = "undo";
      first[0].after = { title: "tampered" };
      first.push({ ...first[0], id: "fake" });
      first.splice(0, 1);
      expect(await repo.listEvents(OWNER, standard.id)).toEqual(snapshot);
    });

    it("mutating returned items never changes stored data", async () => {
      const { repo, ws, standard } = await world(make());
      const items = await repo.listItems(OWNER, ws.id);
      const before = structuredClone(items);
      items[0].title = "tampered";
      items[0].sealed = !items[0].sealed;
      items.length = 0;
      expect(await repo.listItems(OWNER, ws.id)).toEqual(before);
      const got = await repo.getItem(OWNER, standard.id);
      got.status = "done";
      expect((await repo.getItem(OWNER, standard.id)).status).toBe(standard.status);
      standard.title = "tampered via accept result";
      expect((await repo.getItem(OWNER, standard.id)).title).toBe("Send benefits guide to managers");
    });
  });

  describe(`${label}: R6 boardShareable`, () => {
    it("never returns a sealed item, even to its creator", async () => {
      const { repo, ws, standard, sealed } = await world(make());
      await repo.acceptInvite(INVITEE, sealed.id);
      for (const u of [OWNER, INVITEE, COLLEAGUE]) {
        const ids = (await repo.boardShareable(u, ws.id)).map((i) => i.id);
        expect(ids).toContain(standard.id);
        expect(ids).not.toContain(sealed.id);
      }
    });

    it("drops an item once it is sealed", async () => {
      const { repo, ws, standard } = await world(make());
      await repo.setSealed(OWNER, standard.id, true);
      expect((await repo.boardShareable(OWNER, ws.id)).map((i) => i.id)).not.toContain(standard.id);
    });
  });

  describe(`${label}: R7 seal and unseal`, () => {
    it("only the creator can seal or unseal", async () => {
      const { repo, standard, sealed } = await world(make());
      await repo.acceptInvite(INVITEE, sealed.id);
      await rejects(repo.setSealed(COLLEAGUE, standard.id, true), AccessDenied, NotFound);
      await rejects(repo.setSealed(INVITEE, sealed.id, false), AccessDenied, NotFound);
      await rejects(repo.setSealed(COLLEAGUE, sealed.id, false), AccessDenied, NotFound);
      await rejects(repo.setSealed(STRANGER, standard.id, true), AccessDenied, NotFound);
      expect((await repo.getItem(OWNER, standard.id)).sealed).toBe(false);
      expect((await repo.getItem(OWNER, sealed.id)).sealed).toBe(true);
    });

    it("each change writes an event", async () => {
      const { repo, standard, sealed } = await world(make());
      const sealedResult = await repo.setSealed(OWNER, standard.id, true);
      expect(sealedResult.sealed).toBe(true);
      const ev1 = await repo.listEvents(OWNER, standard.id);
      expect(ev1[ev1.length - 1].action).toBe("sealed");

      const unsealed = await repo.setSealed(OWNER, sealed.id, false);
      expect(unsealed.sealed).toBe(false);
      const ev2 = await repo.listEvents(OWNER, sealed.id);
      expect(ev2[ev2.length - 1].action).toBe("unsealed");
      expect(ev2[ev2.length - 1].actor).toBe(OWNER);
    });

    it("sealing hides the item from a non-invited member", async () => {
      const { repo, ws, standard } = await world(make());
      await repo.setSealed(OWNER, standard.id, true);
      expect((await repo.listItems(COLLEAGUE, ws.id)).map((i) => i.id)).not.toContain(standard.id);
      await rejects(repo.getItem(COLLEAGUE, standard.id), NotFound);
    });
  });

  describe(`${label}: R8 items only through acceptProposal`, () => {
    it("no items exist before a proposal is accepted", async () => {
      const repo = make();
      const ws = await repo.createWorkspace(OWNER, "W");
      const m = await repo.saveMeeting(OWNER, ws.id, { title: "t", notes: "n" });
      const stored = await repo.saveProposals(OWNER, m.id, [proposal()]);
      expect(stored[0].status).toBe("open");
      expect(stored[0].createdBy).toBe(OWNER);
      expect(stored[0].data.title).toBe("Send benefits guide to managers");
      expect(await repo.listItems(OWNER, ws.id)).toEqual([]);
    });

    it("accepting maps the proposal, writes a created event and approves it", async () => {
      const repo = make();
      const ws = await repo.createWorkspace(OWNER, "W");
      const m = await repo.saveMeeting(OWNER, ws.id, { title: "t", notes: "n" });
      const [p] = await repo.saveProposals(OWNER, m.id, [proposal()]);
      const item = await repo.acceptProposal(OWNER, p.id);
      expect(item.title).toBe("Send benefits guide to managers");
      expect(item.ownerName).toBe("Priya");
      expect(item.dueDate).toBe("2026-12-11");
      expect(item.hrFunction).toBe("TR");
      expect(item.sourceQuote).toBe("Priya will send the benefits guide to managers by Friday.");
      expect(item.sealed).toBe(false);
      expect(item.proposalId).toBe(p.id);
      expect(item.createdBy).toBe(OWNER);
      expect(item.workspaceId).toBe(ws.id);
      const events = await repo.listEvents(OWNER, item.id);
      expect(events).toHaveLength(1);
      expect(events[0].action).toBe("created");
      expect((await repo.listProposals(OWNER, ws.id))[0].status).toBe("approved");
    });

    it("applies edits on accept", async () => {
      const repo = make();
      const ws = await repo.createWorkspace(OWNER, "W");
      const m = await repo.saveMeeting(OWNER, ws.id, { title: "t", notes: "n" });
      const [p] = await repo.saveProposals(OWNER, m.id, [proposal()]);
      const item = await repo.acceptProposal(OWNER, p.id, { title: "Send the guide", ownerName: "Dana", dueDate: "2026-12-12" });
      expect(item.title).toBe("Send the guide");
      expect(item.ownerName).toBe("Dana");
      expect(item.dueDate).toBe("2026-12-12");
    });

    it("a sealed proposal creates a sealed item", async () => {
      const { sealed } = await world(make());
      expect(sealed.sealed).toBe(true);
    });

    it("other members cannot accept the proposal and nothing is created", async () => {
      const repo = make();
      const ws = await repo.createWorkspace(OWNER, "W");
      await repo.addMember(OWNER, ws.id, COLLEAGUE);
      const m = await repo.saveMeeting(OWNER, ws.id, { title: "t", notes: "n" });
      const [p] = await repo.saveProposals(OWNER, m.id, [proposal()]);
      await rejects(repo.acceptProposal(COLLEAGUE, p.id), NotFound);
      expect(await repo.listItems(OWNER, ws.id)).toEqual([]);
    });

    it("a rejected proposal creates nothing and cannot be accepted after", async () => {
      const repo = make();
      const ws = await repo.createWorkspace(OWNER, "W");
      const m = await repo.saveMeeting(OWNER, ws.id, { title: "t", notes: "n" });
      const [p] = await repo.saveProposals(OWNER, m.id, [proposal()]);
      await repo.rejectProposal(OWNER, p.id);
      expect((await repo.listProposals(OWNER, ws.id))[0].status).toBe("rejected");
      await rejects(repo.acceptProposal(OWNER, p.id));
      expect(await repo.listItems(OWNER, ws.id)).toEqual([]);
    });
  });

  describe(`${label}: R9 one event per change, undo appends`, () => {
    it("writes exactly one event for each change", async () => {
      const { repo, standard } = await world(make());
      const count = async () => (await repo.listEvents(OWNER, standard.id)).length;
      expect(await count()).toBe(1);
      await repo.moveItem(OWNER, standard.id, "in_progress");
      expect(await count()).toBe(2);
      await repo.setSealed(OWNER, standard.id, true);
      expect(await count()).toBe(3);
      await repo.setSealed(OWNER, standard.id, false);
      expect(await count()).toBe(4);
      const events = await repo.listEvents(OWNER, standard.id);
      await repo.undoEvent(OWNER, events[1].id);
      expect(await count()).toBe(5);
    });

    it("a move event records before and after", async () => {
      const { repo, standard } = await world(make());
      await repo.moveItem(OWNER, standard.id, "done");
      const events = await repo.listEvents(OWNER, standard.id);
      const move = events[events.length - 1];
      expect(move.action).toBe("moved");
      expect(move.actor).toBe(OWNER);
      expect(move.before?.status).toBe(standard.status);
      expect(move.after?.status).toBe("done");
    });

    it("undo restores the before state and appends an undo event without deleting the original", async () => {
      const { repo, standard } = await world(make());
      await repo.moveItem(OWNER, standard.id, "done");
      const before = await repo.listEvents(OWNER, standard.id);
      const move = before[before.length - 1];

      const restored = await repo.undoEvent(OWNER, move.id);
      expect(restored.status).toBe(standard.status);
      expect((await repo.getItem(OWNER, standard.id)).status).toBe(standard.status);

      const after = await repo.listEvents(OWNER, standard.id);
      expect(after).toHaveLength(before.length + 1);
      expect(after.slice(0, before.length)).toEqual(before);
      const undo = after[after.length - 1];
      expect(undo.action).toBe("undo");
      expect(undo.undoes).toBe(move.id);
    });

    it("undoing a seal restores the unsealed state", async () => {
      const { repo, standard } = await world(make());
      await repo.setSealed(OWNER, standard.id, true);
      const events = await repo.listEvents(OWNER, standard.id);
      const restored = await repo.undoEvent(OWNER, events[events.length - 1].id);
      expect(restored.sealed).toBe(false);
    });

    it("a member who cannot read the item cannot undo its events", async () => {
      const { repo, sealed } = await world(make());
      await repo.moveItem(OWNER, sealed.id, "done");
      const events = await repo.listEvents(OWNER, sealed.id);
      await rejects(repo.undoEvent(COLLEAGUE, events[events.length - 1].id), NotFound, AccessDenied);
      expect((await repo.getItem(OWNER, sealed.id)).status).toBe("done");
    });
  });

  describe(`${label}: R10 move`, () => {
    it("any member who can read a standard item may move it", async () => {
      const { repo, standard } = await world(make());
      const moved = await repo.moveItem(COLLEAGUE, standard.id, "in_progress");
      expect(moved.status).toBe("in_progress");
      const events = await repo.listEvents(OWNER, standard.id);
      expect(events[events.length - 1].actor).toBe(COLLEAGUE);
    });

    it("a non-invited member gets NotFound moving a sealed item", async () => {
      const { repo, sealed } = await world(make());
      await rejects(repo.moveItem(COLLEAGUE, sealed.id, "done"), NotFound);
      expect((await repo.getItem(OWNER, sealed.id)).status).toBe(sealed.status);
    });

    it("an accepted invitee may move a sealed item", async () => {
      const { repo, sealed } = await world(make());
      await repo.acceptInvite(INVITEE, sealed.id);
      expect((await repo.moveItem(INVITEE, sealed.id, "done")).status).toBe("done");
    });
  });

  describe(`${label}: R11 saveMeeting with a clientKey is idempotent`, () => {
    async function base() {
      const repo = make();
      const ws = await repo.createWorkspace(OWNER, "W");
      await repo.addMember(OWNER, ws.id, COLLEAGUE);
      return { repo, ws };
    }

    it("the same key twice returns the same meeting and stores one row", async () => {
      const { repo, ws } = await base();
      const a = await repo.saveMeeting(OWNER, ws.id, { title: "Kickoff", notes: "n", clientKey: "k-1" });
      const b = await repo.saveMeeting(OWNER, ws.id, { title: "Kickoff", notes: "n", clientKey: "k-1" });
      expect(b.id).toBe(a.id);
      expect(await repo.listMeetings(OWNER, ws.id)).toHaveLength(1);
    });

    it("a retry with the same key returns the first meeting, not the retry's fields", async () => {
      const { repo, ws } = await base();
      const a = await repo.saveMeeting(OWNER, ws.id, { title: "First", notes: "first notes", clientKey: "k-1" });
      const b = await repo.saveMeeting(OWNER, ws.id, { title: "Second", notes: "second notes", clientKey: "k-1" });
      expect(b.id).toBe(a.id);
      expect(b.title).toBe("First");
      const rows = await repo.listMeetings(OWNER, ws.id);
      expect(rows).toHaveLength(1);
      expect(rows[0].title).toBe("First");
      expect(rows[0].notes).toBe("first notes");
    });

    it("different keys make separate meetings", async () => {
      const { repo, ws } = await base();
      const a = await repo.saveMeeting(OWNER, ws.id, { title: "t", notes: "n", clientKey: "k-1" });
      const b = await repo.saveMeeting(OWNER, ws.id, { title: "t", notes: "n", clientKey: "k-2" });
      expect(b.id).not.toBe(a.id);
      expect(await repo.listMeetings(OWNER, ws.id)).toHaveLength(2);
    });

    it("no key means no deduplication", async () => {
      const { repo, ws } = await base();
      const a = await repo.saveMeeting(OWNER, ws.id, { title: "t", notes: "n" });
      const b = await repo.saveMeeting(OWNER, ws.id, { title: "t", notes: "n" });
      expect(b.id).not.toBe(a.id);
      expect(await repo.listMeetings(OWNER, ws.id)).toHaveLength(2);
    });

    it("the same key from different actors makes separate meetings, each creator only", async () => {
      const { repo, ws } = await base();
      const mine = await repo.saveMeeting(OWNER, ws.id, { title: "Owner notes", notes: "n", clientKey: "shared" });
      const theirs = await repo.saveMeeting(COLLEAGUE, ws.id, { title: "Colleague notes", notes: "n", clientKey: "shared" });
      expect(theirs.id).not.toBe(mine.id);
      expect(theirs.createdBy).toBe(COLLEAGUE);
      expect(theirs.title).toBe("Colleague notes");
      expect((await repo.listMeetings(OWNER, ws.id)).map((m) => m.id)).toEqual([mine.id]);
      expect((await repo.listMeetings(COLLEAGUE, ws.id)).map((m) => m.id)).toEqual([theirs.id]);
    });

    it("the same key in different workspaces makes separate meetings", async () => {
      const { repo, ws } = await base();
      const other = await repo.createWorkspace(OWNER, "Other");
      const a = await repo.saveMeeting(OWNER, ws.id, { title: "t", notes: "n", clientKey: "k-1" });
      const b = await repo.saveMeeting(OWNER, other.id, { title: "t", notes: "n", clientKey: "k-1" });
      expect(b.id).not.toBe(a.id);
      expect(b.workspaceId).toBe(other.id);
      expect(await repo.listMeetings(OWNER, ws.id)).toHaveLength(1);
      expect(await repo.listMeetings(OWNER, other.id)).toHaveLength(1);
    });

    it("a key over 100 characters is rejected and stores nothing", async () => {
      const { repo, ws } = await base();
      const ok = await repo.saveMeeting(OWNER, ws.id, { title: "t", notes: "n", clientKey: "k".repeat(100) });
      expect(ok.id).toBeTruthy();
      await rejects(repo.saveMeeting(OWNER, ws.id, { title: "t", notes: "n", clientKey: "k".repeat(101) }), AccessDenied);
      expect(await repo.listMeetings(OWNER, ws.id)).toHaveLength(1);
    });

    it("a non-member with a key still gets AccessDenied", async () => {
      const { repo, ws } = await base();
      await rejects(repo.saveMeeting(STRANGER, ws.id, { title: "x", notes: "y", clientKey: "k-1" }), AccessDenied);
    });
  });

  describe(`${label}: R12 saveProposals runs once per meeting`, () => {
    it("a second call returns the first rows and stores nothing new", async () => {
      const repo = make();
      const ws = await repo.createWorkspace(OWNER, "W");
      const m = await repo.saveMeeting(OWNER, ws.id, { title: "t", notes: "n" });
      const first = await repo.saveProposals(OWNER, m.id, [proposal()]);
      expect(first).toHaveLength(1);
      const second = await repo.saveProposals(OWNER, m.id, [proposal({ temp_id: "x1", title: "Something else" }), sealedProposal()]);
      expect(second.map((p) => p.id)).toEqual(first.map((p) => p.id));
      expect(second[0].data.title).toBe("Send benefits guide to managers");
      expect(await repo.listProposals(OWNER, ws.id)).toHaveLength(1);
    });

    it("after the proposals were accepted, a second call returns them with their current status", async () => {
      const { repo, ws, meetingId } = await world(make());
      const before = await repo.listProposals(OWNER, ws.id);
      expect(before).toHaveLength(2);
      const again = await repo.saveProposals(OWNER, meetingId, [proposal()]);
      expect(again.map((p) => p.id).sort()).toEqual(before.map((p) => p.id).sort());
      expect(again.every((p) => p.status === "approved")).toBe(true);
      expect(await repo.listProposals(OWNER, ws.id)).toHaveLength(2);
      expect(await repo.listProposals(OWNER, ws.id, { status: "open" })).toEqual([]);
    });

    it("another user's meeting is still NotFound", async () => {
      const { repo, meetingId } = await world(make());
      await rejects(repo.saveProposals(COLLEAGUE, meetingId, [proposal()]), NotFound);
    });
  });

  describe(`${label}: R13 accept and reject are safe to retry`, () => {
    async function base() {
      const repo = make();
      const ws = await repo.createWorkspace(OWNER, "W");
      const m = await repo.saveMeeting(OWNER, ws.id, { title: "t", notes: "n" });
      const [p] = await repo.saveProposals(OWNER, m.id, [proposal()]);
      return { repo, ws, p };
    }

    it("accepting twice returns the same item, one item and one created event", async () => {
      const { repo, ws, p } = await base();
      const a = await repo.acceptProposal(OWNER, p.id);
      const b = await repo.acceptProposal(OWNER, p.id);
      expect(b.id).toBe(a.id);
      const items = (await repo.listItems(OWNER, ws.id)).filter((i) => i.proposalId === p.id);
      expect(items).toHaveLength(1);
      const events = await repo.listEvents(OWNER, a.id);
      expect(events.filter((e) => e.action === "created")).toHaveLength(1);
      expect(events).toHaveLength(1);
    });

    it("a retried accept with different edits does not change the item", async () => {
      const { repo, p } = await base();
      const a = await repo.acceptProposal(OWNER, p.id, { title: "First title" });
      const b = await repo.acceptProposal(OWNER, p.id, { title: "Retry title" });
      expect(b.id).toBe(a.id);
      expect((await repo.getItem(OWNER, a.id)).title).toBe("First title");
      expect(await repo.listEvents(OWNER, a.id)).toHaveLength(1);
    });

    it("a retried accept returns the item as it is now, after later moves", async () => {
      const { repo, p } = await base();
      const a = await repo.acceptProposal(OWNER, p.id);
      await repo.moveItem(OWNER, a.id, "done");
      const b = await repo.acceptProposal(OWNER, p.id);
      expect(b.id).toBe(a.id);
      expect(b.status).toBe("done");
    });

    it("rejecting twice is a no-op", async () => {
      const { repo, ws, p } = await base();
      await repo.rejectProposal(OWNER, p.id);
      await repo.rejectProposal(OWNER, p.id);
      const rows = await repo.listProposals(OWNER, ws.id);
      expect(rows).toHaveLength(1);
      expect(rows[0].status).toBe("rejected");
      expect(await repo.listItems(OWNER, ws.id)).toEqual([]);
    });

    it("accepting a rejected proposal throws Conflict and creates nothing", async () => {
      const { repo, ws, p } = await base();
      await repo.rejectProposal(OWNER, p.id);
      await rejects(repo.acceptProposal(OWNER, p.id), Conflict);
      expect(await repo.listItems(OWNER, ws.id)).toEqual([]);
      expect((await repo.listProposals(OWNER, ws.id))[0].status).toBe("rejected");
    });

    it("rejecting an approved proposal throws Conflict and keeps the item", async () => {
      const { repo, ws, p } = await base();
      const item = await repo.acceptProposal(OWNER, p.id);
      await rejects(repo.rejectProposal(OWNER, p.id), Conflict);
      expect((await repo.listProposals(OWNER, ws.id))[0].status).toBe("approved");
      expect((await repo.getItem(OWNER, item.id)).id).toBe(item.id);
    });

    it("a retried accept by another member is still NotFound", async () => {
      const { repo, ws, p } = await base();
      await repo.addMember(OWNER, ws.id, COLLEAGUE);
      await repo.acceptProposal(OWNER, p.id);
      await rejects(repo.acceptProposal(COLLEAGUE, p.id), NotFound);
      await rejects(repo.rejectProposal(COLLEAGUE, p.id), NotFound);
    });
  });

  describe(`${label}: R14 no-op changes and stale moves`, () => {
    it("moving to the current status returns the item and writes no event", async () => {
      const { repo, standard } = await world(make());
      const before = await repo.listEvents(OWNER, standard.id);
      const same = await repo.moveItem(OWNER, standard.id, standard.status);
      expect(same.id).toBe(standard.id);
      expect(same.status).toBe(standard.status);
      expect(await repo.listEvents(OWNER, standard.id)).toEqual(before);
    });

    it("setSealed to the current value returns the item and writes no event", async () => {
      const { repo, standard, sealed } = await world(make());
      const evStd = await repo.listEvents(OWNER, standard.id);
      const evSealed = await repo.listEvents(OWNER, sealed.id);
      expect((await repo.setSealed(OWNER, standard.id, false)).sealed).toBe(false);
      expect((await repo.setSealed(OWNER, sealed.id, true)).sealed).toBe(true);
      expect(await repo.listEvents(OWNER, standard.id)).toEqual(evStd);
      expect(await repo.listEvents(OWNER, sealed.id)).toEqual(evSealed);
    });

    it("a no-op move still needs read access", async () => {
      const { repo, sealed } = await world(make());
      await rejects(repo.moveItem(COLLEAGUE, sealed.id, sealed.status), NotFound);
      await rejects(repo.setSealed(COLLEAGUE, sealed.id, true), AccessDenied, NotFound);
    });

    it("moveItem with a stale expected status throws Conflict and changes nothing", async () => {
      const { repo, standard } = await world(make());
      await repo.moveItem(COLLEAGUE, standard.id, "in_progress");
      const before = await repo.listEvents(OWNER, standard.id);
      await rejects(repo.moveItem(OWNER, standard.id, "done", { expected: "open" }), Conflict);
      expect((await repo.getItem(OWNER, standard.id)).status).toBe("in_progress");
      expect(await repo.listEvents(OWNER, standard.id)).toEqual(before);
    });

    it("moveItem with the right expected status works", async () => {
      const { repo, standard } = await world(make());
      await repo.moveItem(COLLEAGUE, standard.id, "in_progress");
      const moved = await repo.moveItem(OWNER, standard.id, "done", { expected: "in_progress" });
      expect(moved.status).toBe("done");
      const events = await repo.listEvents(OWNER, standard.id);
      expect(events).toHaveLength(3);
      expect(events[2].before?.status).toBe("in_progress");
      expect(events[2].after?.status).toBe("done");
    });

    it("inviting the same person twice writes one invited event", async () => {
      const { repo, sealed } = await world(make());
      await repo.inviteToItem(OWNER, sealed.id, INVITEE);
      const invited = (await repo.listEvents(OWNER, sealed.id)).filter((e) => e.action === "invited");
      expect(invited).toHaveLength(1);
    });

    it("re-inviting someone who already accepted writes nothing and keeps their access", async () => {
      const { repo, sealed } = await world(make());
      await repo.acceptInvite(INVITEE, sealed.id);
      await repo.inviteToItem(OWNER, sealed.id, INVITEE);
      expect((await repo.listEvents(OWNER, sealed.id)).filter((e) => e.action === "invited")).toHaveLength(1);
      expect((await repo.getItem(INVITEE, sealed.id)).id).toBe(sealed.id);
    });

    it("inviting a new person still writes an invited event", async () => {
      const { repo, sealed } = await world(make());
      await repo.inviteToItem(OWNER, sealed.id, COLLEAGUE);
      expect((await repo.listEvents(OWNER, sealed.id)).filter((e) => e.action === "invited")).toHaveLength(2);
    });
  });

  describe(`${label}: R15 undo conflicts`, () => {
    const lastEvent = async (repo: Repo, itemId: string) => {
      const ev = await repo.listEvents(OWNER, itemId);
      return ev[ev.length - 1];
    };

    it("undoing the same event twice throws Conflict the second time, with one undo event", async () => {
      const { repo, standard } = await world(make());
      await repo.moveItem(OWNER, standard.id, "done");
      const move = await lastEvent(repo, standard.id);
      await repo.undoEvent(OWNER, move.id);
      const before = await repo.listEvents(OWNER, standard.id);
      await rejects(repo.undoEvent(OWNER, move.id), Conflict);
      const after = await repo.listEvents(OWNER, standard.id);
      expect(after).toEqual(before);
      expect(after.filter((e) => e.action === "undo")).toHaveLength(1);
      expect((await repo.getItem(OWNER, standard.id)).status).toBe(standard.status);
    });

    it("an event already undone stays undone even when its after value holds again", async () => {
      const { repo, standard } = await world(make());
      await repo.moveItem(OWNER, standard.id, "done");
      const move = await lastEvent(repo, standard.id);
      await repo.undoEvent(OWNER, move.id);
      await repo.moveItem(COLLEAGUE, standard.id, "done");
      const before = await repo.listEvents(OWNER, standard.id);
      await rejects(repo.undoEvent(OWNER, move.id), Conflict);
      expect((await repo.getItem(OWNER, standard.id)).status).toBe("done");
      expect(await repo.listEvents(OWNER, standard.id)).toEqual(before);
    });

    it("undo after someone else changed the field throws Conflict and changes nothing", async () => {
      const { repo, standard } = await world(make());
      await repo.moveItem(OWNER, standard.id, "done");
      const move = await lastEvent(repo, standard.id);
      await repo.moveItem(COLLEAGUE, standard.id, "in_progress");
      const before = await repo.listEvents(OWNER, standard.id);
      await rejects(repo.undoEvent(OWNER, move.id), Conflict);
      expect((await repo.getItem(OWNER, standard.id)).status).toBe("in_progress");
      expect(await repo.listEvents(OWNER, standard.id)).toEqual(before);
    });

    it("undoing a seal after it was unsealed since throws Conflict", async () => {
      const { repo, standard } = await world(make());
      await repo.setSealed(OWNER, standard.id, true);
      const seal = await lastEvent(repo, standard.id);
      await repo.setSealed(OWNER, standard.id, false);
      await rejects(repo.undoEvent(OWNER, seal.id), Conflict);
      expect((await repo.getItem(OWNER, standard.id)).sealed).toBe(false);
    });

    it("a later change to a different field does not block undo", async () => {
      const { repo, standard } = await world(make());
      await repo.moveItem(OWNER, standard.id, "done");
      const move = await lastEvent(repo, standard.id);
      await repo.setSealed(OWNER, standard.id, true);
      const restored = await repo.undoEvent(OWNER, move.id);
      expect(restored.status).toBe(standard.status);
      expect(restored.sealed).toBe(true);
    });

    it("undoing an undo (redo) still works", async () => {
      const { repo, standard } = await world(make());
      await repo.moveItem(OWNER, standard.id, "done");
      const move = await lastEvent(repo, standard.id);
      await repo.undoEvent(OWNER, move.id);
      const undo = await lastEvent(repo, standard.id);
      expect(undo.action).toBe("undo");
      const redone = await repo.undoEvent(OWNER, undo.id);
      expect(redone.status).toBe("done");
      expect((await repo.getItem(OWNER, standard.id)).status).toBe("done");
      const events = await repo.listEvents(OWNER, standard.id);
      expect(events.map((e) => e.action)).toEqual(["created", "moved", "undo", "undo"]);
      expect(events[3].undoes).toBe(undo.id);
    });
  });
  describe(`${label}: R16 projects and roles`, () => {
    it("a meeting keeps its project, trimmed, and the item inherits it with the RASCI names", async () => {
      const repo = make();
      const ws = await repo.createWorkspace(OWNER, "W");
      const m = await repo.saveMeeting(OWNER, ws.id, { title: "Kickoff", notes: "n", project: "  Open enrollment 2027  " });
      expect(m.project).toBe("Open enrollment 2027");
      const [p] = await repo.saveProposals(OWNER, m.id, [proposal({ rasci: { responsible: "Priya", approve: "Sam", consult: ["Dana"], support: [], inform: ["Lee"], basis: "stated" } })]);
      const item = await repo.acceptProposal(OWNER, p.id);
      expect(item.project).toBe("Open enrollment 2027");
      expect(item.roles).toEqual({ responsible: "Priya", approve: "Sam", consult: ["Dana"], support: [], inform: ["Lee"] });
      expect((await repo.getItem(OWNER, item.id)).project).toBe("Open enrollment 2027");
    });

    it("a blank project stays null and never borrows the creator-only meeting title", async () => {
      const repo = make();
      const ws = await repo.createWorkspace(OWNER, "W");
      await repo.addMember(OWNER, ws.id, COLLEAGUE);
      const m = await repo.saveMeeting(OWNER, ws.id, { title: "Dana Reyes 1:1 private notes", notes: "n" });
      expect(m.project).toBeNull();
      expect((await repo.saveMeeting(OWNER, ws.id, { title: "Second", notes: "n", project: "   " })).project).toBeNull();
      const [p] = await repo.saveProposals(OWNER, m.id, [proposal()]);
      await repo.acceptProposal(OWNER, p.id);
      expect(JSON.stringify(await repo.listItems(COLLEAGUE, ws.id))).not.toContain("private notes");
      expect(JSON.stringify(await repo.boardShareable(OWNER, ws.id))).not.toContain("private notes");
    });

    it("a project name the sensitivity net flags is not stored", async () => {
      const repo = make();
      const ws = await repo.createWorkspace(OWNER, "W");
      expect((await repo.saveMeeting(OWNER, ws.id, { title: "t", notes: "n", project: "Lee medical leave plan" })).project).toBeNull();
    });

    it("a project name over 80 characters is refused", async () => {
      const repo = make();
      const ws = await repo.createWorkspace(OWNER, "W");
      await rejects(repo.saveMeeting(OWNER, ws.id, { title: "t", notes: "n", project: "x".repeat(81) }), AccessDenied);
    });

    it("a sealed item's project and roles reach no one who cannot read it", async () => {
      const { repo, ws, sealed } = await world(make());
      const mine = await repo.getItem(OWNER, sealed.id);
      expect(mine.roles).not.toBeNull();
      const theirs = await repo.listItems(COLLEAGUE, ws.id);
      expect(JSON.stringify(theirs)).not.toContain(sealed.id);
      expect(JSON.stringify(theirs)).not.toContain("Lee");
    });
  });
}
