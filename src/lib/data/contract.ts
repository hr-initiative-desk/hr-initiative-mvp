// R-Tier 1 contract suite for every Repo adapter (rules R1 to R17 in ./repo.ts). Not a test file on its own:
// each adapter's test file calls repoContract with a factory that returns a fresh, empty repo.
import { describe, it, expect, beforeEach } from "vitest";
import type { Repo } from "@/lib/data/repo";
import { AccessDenied, Conflict, MAX_GOALS, NotFound, type Item, type Workspace } from "@/lib/data/types";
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

/** Runs every R1 to R17 contract test against repos built by `make` (each call must return a fresh, empty repo). */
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

    it("reopening a rejected proposal puts it back to open, once; reopening an approved one is a Conflict", async () => {
      const { repo, ws, p } = await base();
      await repo.rejectProposal(OWNER, p.id);
      await repo.reopenProposal(OWNER, p.id);
      await repo.reopenProposal(OWNER, p.id);
      expect((await repo.listProposals(OWNER, ws.id))[0].status).toBe("open");
      const item = await repo.acceptProposal(OWNER, p.id);
      await rejects(repo.reopenProposal(OWNER, p.id), Conflict);
      expect((await repo.getItem(OWNER, item.id)).id).toBe(item.id);
    });

    it("only the creator can reopen a rejected proposal", async () => {
      const { repo, p } = await base();
      await repo.rejectProposal(OWNER, p.id);
      await rejects(repo.reopenProposal(COLLEAGUE, p.id), NotFound);
      await rejects(repo.reopenProposal(STRANGER, p.id), NotFound);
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

  describe(`${label}: R17 waits on`, () => {
    /** Adds standard items (owned by OWNER) to the world's workspace through a fresh meeting. */
    const moreItems = async (w: World, titles: string[], key = "extra"): Promise<Item[]> => {
      const m = await w.repo.saveMeeting(OWNER, w.ws.id, { title: `More ${key}`, notes: "n" });
      const stored = await w.repo.saveProposals(OWNER, m.id, titles.map((title, n) => proposal({ temp_id: `${key}${n}`, title, source_quote: `${title} quote.` })));
      const out: Item[] = [];
      for (const p of stored) out.push(await w.repo.acceptProposal(OWNER, p.id));
      return out;
    };
    /** Adds a second sealed item owned by OWNER (nobody invited). */
    const moreSealed = async (w: World): Promise<Item> => {
      const m = await w.repo.saveMeeting(OWNER, w.ws.id, { title: "More sealed", notes: "n" });
      const [p] = await w.repo.saveProposals(OWNER, m.id, [{ ...sealedProposal(), temp_id: "s9", title: "Plan for Dana's return from leave", source_quote: "Dana returns from leave in March." }]);
      return w.repo.acceptProposal(OWNER, p.id);
    };
    const events = (w: World, itemId: string) => w.repo.listEvents(OWNER, itemId);
    const lastEvent = async (w: World, itemId: string) => { const ev = await events(w, itemId); return ev[ev.length - 1]; };
    const waitsOnOf = async (repo: Repo, actor: string, itemId: string) => (await repo.getItem(actor, itemId)).waitsOn;

    it("items never linked come out with no blocker", async () => {
      const w = await world(make());
      for (const i of await w.repo.listItems(OWNER, w.ws.id)) expect(i.waitsOn ?? null).toBeNull();
      expect((await w.repo.getItem(OWNER, w.standard.id)).waitsOn ?? null).toBeNull();
    });

    it("links one item to another, writes one linked event, and every read shows it", async () => {
      const w = await world(make());
      const [b] = await moreItems(w, ["Book the benefits fair room"]);
      const before = await events(w, w.standard.id);
      const linked = await w.repo.setWaitsOn(OWNER, w.standard.id, b.id);
      expect(linked.id).toBe(w.standard.id);
      expect(linked.waitsOn).toBe(b.id);
      const after = await events(w, w.standard.id);
      expect(after).toHaveLength(before.length + 1);
      const e = after[after.length - 1];
      expect(e.action).toBe("linked");
      expect(e.actor).toBe(OWNER);
      expect(e.before).toEqual({ waitsOn: null });
      expect(e.after).toEqual({ waitsOn: b.id });
      expect(await waitsOnOf(w.repo, OWNER, w.standard.id)).toBe(b.id);
      expect(await waitsOnOf(w.repo, COLLEAGUE, w.standard.id)).toBe(b.id);
      expect((await w.repo.listItems(COLLEAGUE, w.ws.id)).find((i) => i.id === w.standard.id)?.waitsOn).toBe(b.id);
      expect((await w.repo.boardShareable(OWNER, w.ws.id)).find((i) => i.id === w.standard.id)?.waitsOn).toBe(b.id);
      expect((await w.repo.getItem(OWNER, b.id)).waitsOn ?? null).toBeNull();
    });

    it("setting the same blocker again returns the item and writes no event", async () => {
      const w = await world(make());
      const [b] = await moreItems(w, ["Book the benefits fair room"]);
      await w.repo.setWaitsOn(OWNER, w.standard.id, b.id);
      const before = await events(w, w.standard.id);
      const same = await w.repo.setWaitsOn(OWNER, w.standard.id, b.id);
      expect(same.waitsOn).toBe(b.id);
      expect(await events(w, w.standard.id)).toEqual(before);
    });

    it("clearing to null on a never-linked item writes no event", async () => {
      const w = await world(make());
      const before = await events(w, w.standard.id);
      const same = await w.repo.setWaitsOn(OWNER, w.standard.id, null);
      expect(same.waitsOn).toBeNull();
      expect(await events(w, w.standard.id)).toEqual(before);
    });

    it("null clears the link with one linked event", async () => {
      const w = await world(make());
      const [b] = await moreItems(w, ["Book the benefits fair room"]);
      await w.repo.setWaitsOn(OWNER, w.standard.id, b.id);
      const cleared = await w.repo.setWaitsOn(OWNER, w.standard.id, null);
      expect(cleared.waitsOn).toBeNull();
      expect(await waitsOnOf(w.repo, OWNER, w.standard.id)).toBeNull();
      const e = await lastEvent(w, w.standard.id);
      expect(e.action).toBe("linked");
      expect(e.before).toEqual({ waitsOn: b.id });
      expect(e.after).toEqual({ waitsOn: null });
      expect((await events(w, w.standard.id)).filter((x) => x.action === "linked")).toHaveLength(2);
    });

    it("changing the blocker records the old and new ids", async () => {
      const w = await world(make());
      const [b, c] = await moreItems(w, ["Book the room", "Order the banners"]);
      await w.repo.setWaitsOn(OWNER, w.standard.id, b.id);
      const moved = await w.repo.setWaitsOn(OWNER, w.standard.id, c.id);
      expect(moved.waitsOn).toBe(c.id);
      const e = await lastEvent(w, w.standard.id);
      expect(e.before).toEqual({ waitsOn: b.id });
      expect(e.after).toEqual({ waitsOn: c.id });
    });

    it("an item cannot wait on itself: Conflict, nothing changes", async () => {
      const w = await world(make());
      const before = await events(w, w.standard.id);
      await rejects(w.repo.setWaitsOn(OWNER, w.standard.id, w.standard.id), Conflict);
      expect(await events(w, w.standard.id)).toEqual(before);
      expect((await w.repo.getItem(OWNER, w.standard.id)).waitsOn ?? null).toBeNull();
    });

    it("a two-item cycle throws Conflict and changes nothing", async () => {
      const w = await world(make());
      const [b] = await moreItems(w, ["Book the room"]);
      await w.repo.setWaitsOn(OWNER, w.standard.id, b.id);
      const before = await events(w, b.id);
      await rejects(w.repo.setWaitsOn(COLLEAGUE, b.id, w.standard.id), Conflict);
      expect((await w.repo.getItem(OWNER, b.id)).waitsOn ?? null).toBeNull();
      expect(await events(w, b.id)).toEqual(before);
      expect(await waitsOnOf(w.repo, OWNER, w.standard.id)).toBe(b.id);
    });

    it("a longer cycle (A to B to C, then C to A) throws Conflict; a chain without a loop is fine", async () => {
      const w = await world(make());
      const [b, c, d] = await moreItems(w, ["Book the room", "Order the banners", "Print the guide"]);
      await w.repo.setWaitsOn(OWNER, w.standard.id, b.id);
      await w.repo.setWaitsOn(OWNER, b.id, c.id);
      const before = await events(w, c.id);
      await rejects(w.repo.setWaitsOn(OWNER, c.id, w.standard.id), Conflict);
      expect((await w.repo.getItem(OWNER, c.id)).waitsOn ?? null).toBeNull();
      expect(await events(w, c.id)).toEqual(before);
      expect((await w.repo.setWaitsOn(OWNER, c.id, d.id)).waitsOn).toBe(d.id);
      // D to B would close B, C, D into a loop.
      await rejects(w.repo.setWaitsOn(OWNER, d.id, b.id), Conflict);
      expect((await w.repo.getItem(OWNER, d.id)).waitsOn ?? null).toBeNull();
    });

    it("a blocker that does not exist, or lives in another workspace, is NotFound", async () => {
      const w = await world(make());
      const before = await events(w, w.standard.id);
      await rejects(w.repo.setWaitsOn(OWNER, w.standard.id, "no-such-item"), NotFound);
      const other = await w.repo.createWorkspace(OWNER, "Other team");
      const m = await w.repo.saveMeeting(OWNER, other.id, { title: "Other", notes: "n" });
      const [p] = await w.repo.saveProposals(OWNER, m.id, [proposal({ temp_id: "o1", title: "Other team task" })]);
      const foreign = await w.repo.acceptProposal(OWNER, p.id);
      await rejects(w.repo.setWaitsOn(OWNER, w.standard.id, foreign.id), NotFound);
      await rejects(w.repo.setWaitsOn(OWNER, foreign.id, w.standard.id), NotFound);
      expect(await events(w, w.standard.id)).toEqual(before);
      expect((await w.repo.getItem(OWNER, w.standard.id)).waitsOn ?? null).toBeNull();
      expect((await w.repo.getItem(OWNER, foreign.id)).waitsOn ?? null).toBeNull();
    });

    it("a stranger cannot link anything", async () => {
      const w = await world(make());
      const [b] = await moreItems(w, ["Book the room"]);
      await rejects(w.repo.setWaitsOn(STRANGER, w.standard.id, b.id), NotFound, AccessDenied);
      await rejects(w.repo.setWaitsOn(STRANGER, w.standard.id, null), NotFound, AccessDenied);
      expect((await w.repo.getItem(OWNER, w.standard.id)).waitsOn ?? null).toBeNull();
      expect((await events(w, w.standard.id)).some((e) => e.action === "linked")).toBe(false);
    });

    it("a colleague who can read both standard items may link them", async () => {
      const w = await world(make());
      const [b] = await moreItems(w, ["Book the room"]);
      const linked = await w.repo.setWaitsOn(COLLEAGUE, w.standard.id, b.id);
      expect(linked.waitsOn).toBe(b.id);
      const e = await lastEvent(w, w.standard.id);
      expect(e.action).toBe("linked");
      expect(e.actor).toBe(COLLEAGUE);
    });

    it("someone who cannot read the item or the blocker gets NotFound, even for a sealed pair", async () => {
      const w = await world(make());
      // Colleague cannot read the sealed item: neither as the item nor as the blocker.
      await rejects(w.repo.setWaitsOn(COLLEAGUE, w.sealed.id, w.standard.id), NotFound);
      await rejects(w.repo.setWaitsOn(COLLEAGUE, w.sealed.id, null), NotFound);
      await rejects(w.repo.setWaitsOn(COLLEAGUE, w.standard.id, w.sealed.id), NotFound);
      // A pending invite grants nothing (R4).
      await rejects(w.repo.setWaitsOn(INVITEE, w.sealed.id, w.standard.id), NotFound);
      expect((await w.repo.getItem(OWNER, w.sealed.id)).waitsOn ?? null).toBeNull();
      expect((await w.repo.getItem(OWNER, w.standard.id)).waitsOn ?? null).toBeNull();
      expect((await events(w, w.sealed.id)).some((e) => e.action === "linked")).toBe(false);
      expect((await events(w, w.standard.id)).some((e) => e.action === "linked")).toBe(false);
    });

    it("a standard item may not wait on a sealed item: AccessDenied, nothing changes", async () => {
      const w = await world(make());
      await w.repo.acceptInvite(INVITEE, w.sealed.id);
      const before = await events(w, w.standard.id);
      await rejects(w.repo.setWaitsOn(OWNER, w.standard.id, w.sealed.id), AccessDenied);
      await rejects(w.repo.setWaitsOn(INVITEE, w.standard.id, w.sealed.id), AccessDenied);
      expect(await events(w, w.standard.id)).toEqual(before);
      expect((await w.repo.getItem(OWNER, w.standard.id)).waitsOn ?? null).toBeNull();
    });

    it("a sealed item may wait on a standard item and its creator sees the link", async () => {
      const w = await world(make());
      const linked = await w.repo.setWaitsOn(OWNER, w.sealed.id, w.standard.id);
      expect(linked.waitsOn).toBe(w.standard.id);
      expect(await waitsOnOf(w.repo, OWNER, w.sealed.id)).toBe(w.standard.id);
      expect((await w.repo.listItems(OWNER, w.ws.id)).find((i) => i.id === w.sealed.id)?.waitsOn).toBe(w.standard.id);
      expect((await w.repo.listItems(COLLEAGUE, w.ws.id)).some((i) => i.id === w.sealed.id)).toBe(false);
      expect(JSON.stringify(await w.repo.boardShareable(OWNER, w.ws.id))).not.toContain(w.sealed.id);
    });

    it("an accepted invitee can link the sealed item to a standard item and sees the link", async () => {
      const w = await world(make());
      await w.repo.acceptInvite(INVITEE, w.sealed.id);
      expect((await w.repo.setWaitsOn(INVITEE, w.sealed.id, w.standard.id)).waitsOn).toBe(w.standard.id);
      expect(await waitsOnOf(w.repo, INVITEE, w.sealed.id)).toBe(w.standard.id);
    });

    it("sealing the blocker of a standard item hides the link from every read, the creator included", async () => {
      const w = await world(make());
      const [b] = await moreItems(w, ["Book the room"]);
      await w.repo.setWaitsOn(OWNER, w.standard.id, b.id);
      await w.repo.setSealed(OWNER, b.id, true);

      expect(await waitsOnOf(w.repo, COLLEAGUE, w.standard.id)).toBeNull();
      const colleagueA = (await w.repo.listItems(COLLEAGUE, w.ws.id)).find((i) => i.id === w.standard.id);
      expect(colleagueA).toBeDefined();
      expect(colleagueA!.waitsOn).toBeNull();
      expect(JSON.stringify(await w.repo.listItems(COLLEAGUE, w.ws.id))).not.toContain(b.id);

      const board = await w.repo.boardShareable(OWNER, w.ws.id);
      const boardA = board.find((i) => i.id === w.standard.id);
      expect(boardA).toBeDefined();
      expect(boardA!.waitsOn).toBeNull();
      expect(JSON.stringify(board)).not.toContain(b.id);

      expect(await waitsOnOf(w.repo, OWNER, w.standard.id)).toBeNull();
      expect((await w.repo.listItems(OWNER, w.ws.id)).find((i) => i.id === w.standard.id)?.waitsOn).toBeNull();
    });

    it("unsealing the blocker shows the stored link again", async () => {
      const w = await world(make());
      const [b] = await moreItems(w, ["Book the room"]);
      await w.repo.setWaitsOn(OWNER, w.standard.id, b.id);
      await w.repo.setSealed(OWNER, b.id, true);
      await w.repo.setSealed(OWNER, b.id, false);
      expect(await waitsOnOf(w.repo, COLLEAGUE, w.standard.id)).toBe(b.id);
    });

    it("a sealed item waiting on another sealed item hides the link from an invitee who cannot read the blocker", async () => {
      const w = await world(make());
      const s2 = await moreSealed(w);
      await w.repo.setWaitsOn(OWNER, w.sealed.id, s2.id);
      expect(await waitsOnOf(w.repo, OWNER, w.sealed.id)).toBe(s2.id);
      await w.repo.acceptInvite(INVITEE, w.sealed.id);
      expect(await waitsOnOf(w.repo, INVITEE, w.sealed.id)).toBeNull();
      const theirs = await w.repo.listItems(INVITEE, w.ws.id);
      expect(theirs.find((i) => i.id === w.sealed.id)?.waitsOn).toBeNull();
      expect(JSON.stringify(theirs)).not.toContain(s2.id);
    });

    describe("review fixes: a hidden link never shows, even indirectly", () => {
      it("history leaves out a link to a card the viewer cannot read (invitee, then colleague after unsealing)", async () => {
        const w = await world(make());
        await w.repo.acceptInvite(INVITEE, w.sealed.id);
        const s2 = await moreSealed(w);
        await w.repo.setWaitsOn(OWNER, w.sealed.id, s2.id);
        const inv = await w.repo.listEvents(INVITEE, w.sealed.id);
        expect(inv.some((e) => e.action === "linked")).toBe(false);
        expect(JSON.stringify(inv)).not.toContain(s2.id);
        expect((await w.repo.listEvents(OWNER, w.sealed.id)).some((e) => e.action === "linked")).toBe(true);
        await w.repo.setSealed(OWNER, w.sealed.id, false);
        const col = await w.repo.listEvents(COLLEAGUE, w.sealed.id);
        expect(col.some((e) => e.action === "linked")).toBe(false);
        expect(JSON.stringify(col)).not.toContain(s2.id);
      });

      it("the loop check only follows links the actor can see", async () => {
        const w = await world(make());
        const s2 = await moreSealed(w);
        const [x] = await moreItems(w, ["Print the enrollment posters"]);
        await w.repo.setWaitsOn(OWNER, w.sealed.id, s2.id);
        await w.repo.setWaitsOn(OWNER, s2.id, x.id);
        await w.repo.setSealed(OWNER, w.sealed.id, false);
        // Through visible links, x -> w.sealed is not a loop for the colleague; refusing it would reveal the hidden chain.
        const out = await w.repo.setWaitsOn(COLLEAGUE, x.id, w.sealed.id);
        expect(out.waitsOn).toBe(w.sealed.id);
      });

      it("clearing a link the actor cannot see is a no-op that writes nothing", async () => {
        const w = await world(make());
        const s2 = await moreSealed(w);
        await w.repo.setWaitsOn(OWNER, w.sealed.id, s2.id);
        await w.repo.setSealed(OWNER, w.sealed.id, false);
        const n = (await w.repo.listEvents(OWNER, w.sealed.id)).length;
        const out = await w.repo.setWaitsOn(COLLEAGUE, w.sealed.id, null);
        expect(out.waitsOn).toBeNull();
        expect(await w.repo.listEvents(OWNER, w.sealed.id)).toHaveLength(n);
      });

      it("undo never restores a link to a card the actor cannot read", async () => {
        const w = await world(make());
        await w.repo.acceptInvite(INVITEE, w.sealed.id);
        const s2 = await moreSealed(w);
        const [x] = await moreItems(w, ["Print the enrollment posters"]);
        await w.repo.setWaitsOn(OWNER, w.sealed.id, s2.id);
        await w.repo.setWaitsOn(OWNER, w.sealed.id, x.id);
        const all = await w.repo.listEvents(OWNER, w.sealed.id);
        const last = all[all.length - 1];
        await rejects(w.repo.undoEvent(INVITEE, last.id), Conflict, NotFound);
        expect(await waitsOnOf(w.repo, OWNER, w.sealed.id)).toBe(x.id);
      });
    });

    describe("undo", () => {
      it("undoing a link restores the previous blocker and writes one undo event", async () => {
        const w = await world(make());
        const [b] = await moreItems(w, ["Book the room"]);
        await w.repo.setWaitsOn(OWNER, w.standard.id, b.id);
        const link = await lastEvent(w, w.standard.id);
        const restored = await w.repo.undoEvent(OWNER, link.id);
        expect(restored.waitsOn).toBeNull();
        expect(await waitsOnOf(w.repo, OWNER, w.standard.id)).toBeNull();
        const ev = await events(w, w.standard.id);
        expect(ev.map((e) => e.action)).toEqual(["created", "linked", "undo"]);
        expect(ev[2].undoes).toBe(link.id);
        expect(ev[1]).toEqual(link);
      });

      it("undoing a change of blocker restores the old blocker", async () => {
        const w = await world(make());
        const [b, c] = await moreItems(w, ["Book the room", "Order the banners"]);
        await w.repo.setWaitsOn(OWNER, w.standard.id, b.id);
        await w.repo.setWaitsOn(OWNER, w.standard.id, c.id);
        const change = await lastEvent(w, w.standard.id);
        expect((await w.repo.undoEvent(OWNER, change.id)).waitsOn).toBe(b.id);
        expect(await waitsOnOf(w.repo, COLLEAGUE, w.standard.id)).toBe(b.id);
      });

      it("undoing a clear restores the link", async () => {
        const w = await world(make());
        const [b] = await moreItems(w, ["Book the room"]);
        await w.repo.setWaitsOn(OWNER, w.standard.id, b.id);
        await w.repo.setWaitsOn(OWNER, w.standard.id, null);
        const clear = await lastEvent(w, w.standard.id);
        expect((await w.repo.undoEvent(OWNER, clear.id)).waitsOn).toBe(b.id);
      });

      it("undoing an undone link (redo) links it again", async () => {
        const w = await world(make());
        const [b] = await moreItems(w, ["Book the room"]);
        await w.repo.setWaitsOn(OWNER, w.standard.id, b.id);
        const link = await lastEvent(w, w.standard.id);
        await w.repo.undoEvent(OWNER, link.id);
        const undo = await lastEvent(w, w.standard.id);
        expect((await w.repo.undoEvent(OWNER, undo.id)).waitsOn).toBe(b.id);
        expect((await events(w, w.standard.id)).map((e) => e.action)).toEqual(["created", "linked", "undo", "undo"]);
      });

      it("undoing the same link twice throws Conflict the second time", async () => {
        const w = await world(make());
        const [b] = await moreItems(w, ["Book the room"]);
        await w.repo.setWaitsOn(OWNER, w.standard.id, b.id);
        const link = await lastEvent(w, w.standard.id);
        await w.repo.undoEvent(OWNER, link.id);
        const before = await events(w, w.standard.id);
        await rejects(w.repo.undoEvent(OWNER, link.id), Conflict);
        expect(await events(w, w.standard.id)).toEqual(before);
      });

      it("undo after the blocker was changed since throws Conflict and changes nothing (R15)", async () => {
        const w = await world(make());
        const [b, c] = await moreItems(w, ["Book the room", "Order the banners"]);
        await w.repo.setWaitsOn(OWNER, w.standard.id, b.id);
        const link = await lastEvent(w, w.standard.id);
        await w.repo.setWaitsOn(COLLEAGUE, w.standard.id, c.id);
        const before = await events(w, w.standard.id);
        await rejects(w.repo.undoEvent(OWNER, link.id), Conflict);
        expect(await waitsOnOf(w.repo, OWNER, w.standard.id)).toBe(c.id);
        expect(await events(w, w.standard.id)).toEqual(before);
      });

      it("undo that would restore a link to a now-sealed blocker on a standard item throws Conflict and changes nothing", async () => {
        const w = await world(make());
        const [b, c] = await moreItems(w, ["Book the room", "Order the banners"]);
        await w.repo.setWaitsOn(OWNER, w.standard.id, b.id);
        await w.repo.setWaitsOn(OWNER, w.standard.id, c.id);
        const change = await lastEvent(w, w.standard.id);
        await w.repo.setSealed(OWNER, b.id, true);
        const before = await events(w, w.standard.id);
        await rejects(w.repo.undoEvent(OWNER, change.id), Conflict);
        expect(await waitsOnOf(w.repo, OWNER, w.standard.id)).toBe(c.id);
        expect(await events(w, w.standard.id)).toEqual(before);
      });

      it("undo that would restore a link making a cycle throws Conflict and changes nothing", async () => {
        const w = await world(make());
        const [b, c] = await moreItems(w, ["Book the room", "Order the banners"]);
        await w.repo.setWaitsOn(OWNER, w.standard.id, b.id);
        await w.repo.setWaitsOn(OWNER, w.standard.id, c.id);
        const change = await lastEvent(w, w.standard.id);
        await w.repo.setWaitsOn(OWNER, b.id, w.standard.id);
        const before = await events(w, w.standard.id);
        await rejects(w.repo.undoEvent(OWNER, change.id), Conflict);
        expect(await waitsOnOf(w.repo, OWNER, w.standard.id)).toBe(c.id);
        expect(await waitsOnOf(w.repo, OWNER, b.id)).toBe(w.standard.id);
        expect(await events(w, w.standard.id)).toEqual(before);
      });
    });
  });

  describe(`${label}: R18 areas`, () => {
    it("moves a card to a built-in or custom area, logs it, and undo puts it back", async () => {
      const w = await world(make());
      expect(await w.repo.listAreas(OWNER, w.ws.id)).toEqual([]);
      await rejects(w.repo.setAreas(COLLEAGUE, w.ws.id, ["Benefits renewal"]), AccessDenied);
      expect(await w.repo.myRole(OWNER, w.ws.id)).toBe("owner");
      expect(await w.repo.myRole(COLLEAGUE, w.ws.id)).toBe("member");
      expect(await w.repo.myRole(STRANGER, w.ws.id)).toBe(null);
      expect(await w.repo.setAreas(OWNER, w.ws.id, ["Benefits renewal", " benefits  renewal ", "TA", "", "Policy <refresh>"])).toEqual(["Benefits renewal", "Policy refresh"]);
      expect(await w.repo.listAreas(STRANGER, w.ws.id)).toEqual([]);
      await rejects(w.repo.setAreas(STRANGER, w.ws.id, ["X"]), AccessDenied, NotFound);
      await rejects(w.repo.setArea(COLLEAGUE, w.standard.id, "Benefits renewal"), AccessDenied);
      const moved = await w.repo.setArea(OWNER, w.standard.id, "Benefits renewal");
      expect(moved.hrFunction).toBe("Benefits renewal");
      const ev = (await w.repo.listEvents(OWNER, w.standard.id)).at(-1)!;
      expect(ev.action).toBe("area");
      const n = (await w.repo.listEvents(OWNER, w.standard.id)).length;
      await w.repo.setArea(OWNER, w.standard.id, "Benefits renewal");
      expect((await w.repo.listEvents(OWNER, w.standard.id)).length).toBe(n);
      expect((await w.repo.undoEvent(OWNER, ev.id)).hrFunction).toBe("TR");
      expect((await w.repo.setArea(OWNER, w.standard.id, "OPS")).hrFunction).toBe("OPS");
    });

    it("refuses unknown areas and unreadable cards, and approval takes an area edit", async () => {
      const w = await world(make());
      await rejects(w.repo.setArea(OWNER, w.standard.id, "Made up"), AccessDenied);
      await rejects(w.repo.setArea(COLLEAGUE, w.sealed.id, "OPS"), NotFound, AccessDenied);
      await w.repo.setAreas(OWNER, w.ws.id, ["Policy refresh"]);
      const m = await w.repo.saveMeeting(OWNER, w.ws.id, { title: "Policy", notes: "Priya will send the benefits guide to managers by Friday." });
      const [p, q] = await w.repo.saveProposals(OWNER, m.id, [proposal(), proposal({ temp_id: "i3" })]);
      await rejects(w.repo.acceptProposal(OWNER, p.id, { hrFunction: "Nope" }), AccessDenied);
      expect((await w.repo.acceptProposal(OWNER, p.id, { hrFunction: "Policy refresh" })).hrFunction).toBe("Policy refresh");
      expect((await w.repo.acceptProposal(OWNER, q.id, { hrFunction: "PD" })).hrFunction).toBe("PD");
      const cm = await w.repo.saveMeeting(COLLEAGUE, w.ws.id, { title: "Mine", notes: "Priya will send the benefits guide to managers by Friday." });
      const [cp] = await w.repo.saveProposals(COLLEAGUE, cm.id, [proposal({ temp_id: "c1" })]);
      const mine = await w.repo.acceptProposal(COLLEAGUE, cp.id);
      expect((await w.repo.setArea(COLLEAGUE, mine.id, "Policy refresh")).hrFunction).toBe("Policy refresh");
      expect((await w.repo.setArea(OWNER, mine.id, "OPS")).hrFunction).toBe("OPS");
      await w.repo.setAreas(OWNER, w.ws.id, []);
      expect((await w.repo.listItems(OWNER, w.ws.id)).some((i) => i.hrFunction === "Policy refresh")).toBe(true);
    });
  });

  describe(`${label}: R20 meeting stats`, () => {
    it("owners get one row per meeting with times only; sealed cards never count; members are refused", async () => {
      const w = await world(make());
      await rejects(w.repo.meetingStats(COLLEAGUE, w.ws.id), AccessDenied);
      await rejects(w.repo.meetingStats(STRANGER, w.ws.id), AccessDenied, NotFound);
      const rows = await w.repo.meetingStats(OWNER, w.ws.id);
      expect(rows.length).toBeGreaterThanOrEqual(1);
      for (const r of rows) expect(Object.keys(r).sort()).toEqual(["at", "firstApprovedAt"]);
      const m = await w.repo.saveMeeting(OWNER, w.ws.id, { title: "Secret title", notes: "Priya will send the benefits guide to managers by Friday." });
      const [p] = await w.repo.saveProposals(OWNER, m.id, [proposal({ temp_id: "z1" })]);
      const it = await w.repo.acceptProposal(OWNER, p.id);
      const after = await w.repo.meetingStats(OWNER, w.ws.id);
      expect(after.length).toBe(rows.length + 1);
      expect(JSON.stringify(after)).not.toContain("Secret");
      // Sealing the only card of a meeting removes its row entirely, so a sealed-only meeting is invisible here.
      await w.repo.setSealed(OWNER, it.id, true);
      const sealedNow = await w.repo.meetingStats(OWNER, w.ws.id);
      expect(sealedNow.length).toBe(rows.length);
      // A meeting with only an open proposal has no row either.
      const m2 = await w.repo.saveMeeting(OWNER, w.ws.id, { title: "Draft only", notes: "Sam will book the room by Monday." });
      await w.repo.saveProposals(OWNER, m2.id, [proposal({ temp_id: "z2" })]);
      expect((await w.repo.meetingStats(OWNER, w.ws.id)).length).toBe(rows.length);
    });
  });

  describe(`${label}: R19 profiles`, () => {
    it("members read, only owners write, and the list is cleaned", async () => {
      const w = await world(make());
      expect(await w.repo.listProfiles(OWNER, w.ws.id)).toEqual([]);
      const dana = { name: " Dana  Reyes ", title: "Benefits partner", areas: ["tr", "Wellbeing"], startDate: "2021-08-16" };
      await rejects(w.repo.setProfiles(COLLEAGUE, w.ws.id, [dana]), AccessDenied);
      await rejects(w.repo.setProfiles(STRANGER, w.ws.id, [dana]), AccessDenied, NotFound);
      const saved = await w.repo.setProfiles(OWNER, w.ws.id, [dana, { name: "", title: null, areas: [], startDate: null }, { name: "Ann", title: null, areas: ["ON"], startDate: "2024-02-30" }]);
      expect(saved).toEqual([{ name: "Ann", title: null, areas: ["ON"], startDate: null }, { name: "Dana Reyes", title: "Benefits partner", areas: ["TR", "Wellbeing"], startDate: "2021-08-16" }]);
      expect(await w.repo.listProfiles(COLLEAGUE, w.ws.id)).toEqual(saved);
      expect(await w.repo.listProfiles(STRANGER, w.ws.id)).toEqual([]);
      expect(await w.repo.setProfiles(OWNER, w.ws.id, [])).toEqual([]);
    });
    it("upsertProfile changes one person and keeps the rest", async () => {
      const w = await world(make());
      await w.repo.setProfiles(OWNER, w.ws.id, [{ name: "Ann", title: "A", areas: [], startDate: null }, { name: "Bo", title: "B", areas: [], startDate: null }]);
      await rejects(w.repo.upsertProfile(COLLEAGUE, w.ws.id, { name: "Ann", title: "X", areas: [], startDate: null }), AccessDenied);
      await rejects(w.repo.upsertProfile(OWNER, w.ws.id, { name: "  ", title: "X", areas: [], startDate: null }), AccessDenied);
      const out = await w.repo.upsertProfile(OWNER, w.ws.id, { name: "ann", title: "Lead", areas: ["ON"], startDate: null });
      expect(out.map((p) => [p.name, p.title])).toEqual([["ann", "Lead"], ["Bo", "B"]]);
    });
  });

  describe(`${label}: R23 this is me`, () => {
    it("one account links at most MAX_CLAIMS names", async () => {
      const w = await world(make());
      await w.repo.setProfiles(OWNER, w.ws.id, ["A One", "B Two", "C Three", "D Four"].map((name) => ({ name, title: null, areas: [], startDate: null })));
      for (const n of ["A One", "B Two", "C Three"]) await w.repo.claimProfile(COLLEAGUE, w.ws.id, n, true);
      await rejects(w.repo.claimProfile(COLLEAGUE, w.ws.id, "D Four", true), Conflict);
      await rejects(w.repo.claimProfile(COLLEAGUE, w.ws.id, "Priya", true), Conflict);
      await w.repo.claimProfile(COLLEAGUE, w.ws.id, "A One", false);
      expect((await w.repo.claimProfile(COLLEAGUE, w.ws.id, "D Four", true)).filter((p) => p.userId === COLLEAGUE)).toHaveLength(3);
    });
    it("a member links a name on a shareable card to their own account, once; never a sealed-only name or someone else's", async () => {
      const w = await world(make());
      await rejects(w.repo.claimProfile(STRANGER, w.ws.id, "Priya", true), NotFound, AccessDenied);
      await rejects(w.repo.claimProfile(COLLEAGUE, w.ws.id, "Nobody Here", true), AccessDenied);
      // Lee is named only on the sealed card: claiming it would tell the desk that a sealed card exists.
      await rejects(w.repo.claimProfile(INVITEE, w.ws.id, "Lee", true), AccessDenied);
      const out = await w.repo.claimProfile(COLLEAGUE, w.ws.id, " priya ", true);
      expect(out).toEqual([{ name: "Priya", title: null, areas: [], startDate: null, userId: COLLEAGUE }]);
      expect(await w.repo.claimProfile(COLLEAGUE, w.ws.id, "Priya", true)).toEqual(out);
      await rejects(w.repo.claimProfile(INVITEE, w.ws.id, "Priya", true), Conflict);
      await rejects(w.repo.claimProfile(INVITEE, w.ws.id, "Priya", false), AccessDenied);
      const off = await w.repo.claimProfile(COLLEAGUE, w.ws.id, "Priya", false);
      expect(off).toEqual([{ name: "Priya", title: null, areas: [], startDate: null }]);
    });
    it("claiming an owner's profile keeps what the owner wrote", async () => {
      const w = await world(make());
      await w.repo.setProfiles(OWNER, w.ws.id, [{ name: "Ann Lee", title: "Payroll lead", areas: ["TR"], startDate: "2024-01-02" }]);
      const out = await w.repo.claimProfile(INVITEE, w.ws.id, "ann lee", true);
      expect(out).toEqual([{ name: "Ann Lee", title: "Payroll lead", areas: ["TR"], startDate: "2024-01-02", userId: INVITEE }]);
      // An owner can still move the link (People, edit).
      const moved = await w.repo.upsertProfile(OWNER, w.ws.id, { ...out[0], userId: COLLEAGUE });
      expect(moved[0].userId).toBe(COLLEAGUE);
      // An owner's edit that leaves userId out keeps the link (a teammate's claim is never wiped by a title change).
      const edited = await w.repo.upsertProfile(OWNER, w.ws.id, { name: "Ann Lee", title: "Payroll manager", areas: ["TR"], startDate: null });
      expect(edited[0]).toMatchObject({ title: "Payroll manager", userId: COLLEAGUE });
      const cleared = await w.repo.upsertProfile(OWNER, w.ws.id, { name: "Ann Lee", title: "Payroll manager", areas: ["TR"], startDate: null, userId: null });
      expect(cleared[0].userId).toBeUndefined();
    });
  });

  describe(`${label}: R21 due dates`, () => {
    it("a reader sets and clears a date with one undoable event; others cannot", async () => {
      const w = await world(make());
      await rejects(w.repo.setDue(STRANGER, w.standard.id, "2026-12-20"), NotFound, AccessDenied);
      await rejects(w.repo.setDue(COLLEAGUE, w.sealed.id, "2026-12-20"), NotFound);
      await rejects(w.repo.setDue(COLLEAGUE, w.standard.id, "2026-02-30"), AccessDenied);
      await rejects(w.repo.setDue(COLLEAGUE, w.standard.id, "Friday"), AccessDenied);
      const before = (await w.repo.listEvents(OWNER, w.standard.id)).length;
      const set = await w.repo.setDue(COLLEAGUE, w.standard.id, "2026-12-20");
      expect(set.dueDate).toBe("2026-12-20");
      // Same value: no event.
      await w.repo.setDue(COLLEAGUE, w.standard.id, "2026-12-20");
      const evs = await w.repo.listEvents(OWNER, w.standard.id);
      expect(evs.length).toBe(before + 1);
      const ev = evs[evs.length - 1];
      expect(ev.action).toBe("due");
      expect(ev.before).toEqual({ dueDate: "2026-12-11" });
      expect(ev.after).toEqual({ dueDate: "2026-12-20" });
      expect((await w.repo.undoEvent(OWNER, ev.id)).dueDate).toBe("2026-12-11");
      await rejects(w.repo.undoEvent(OWNER, ev.id), Conflict);
      expect((await w.repo.setDue(OWNER, w.standard.id, null)).dueDate).toBeNull();
      // An invitee who accepted can read the sealed card, so it can date it.
      await w.repo.acceptInvite(INVITEE, w.sealed.id);
      expect((await w.repo.setDue(INVITEE, w.sealed.id, "2026-12-15")).dueDate).toBe("2026-12-15");
    });
    it("undo refuses when the date changed since", async () => {
      const w = await world(make());
      await w.repo.setDue(OWNER, w.standard.id, "2026-12-20");
      const ev = (await w.repo.listEvents(OWNER, w.standard.id)).pop()!;
      await w.repo.setDue(COLLEAGUE, w.standard.id, "2026-12-22");
      await rejects(w.repo.undoEvent(OWNER, ev.id), Conflict);
      expect((await w.repo.getItem(OWNER, w.standard.id)).dueDate).toBe("2026-12-22");
    });
  });

  describe(`${label}: company name`, () => {
    it("members read, only owners set, the name is cleaned", async () => {
      const w = await world(make());
      expect(await w.repo.getCompany(OWNER, w.ws.id)).toBe("");
      await rejects(w.repo.setCompany(COLLEAGUE, w.ws.id, "Acme"), AccessDenied);
      await rejects(w.repo.setCompany(STRANGER, w.ws.id, "Acme"), AccessDenied, NotFound);
      await rejects(w.repo.setCompany(OWNER, w.ws.id, "   "), AccessDenied);
      await rejects(w.repo.setCompany(OWNER, w.ws.id, "x".repeat(121)), AccessDenied);
      expect(await w.repo.setCompany(OWNER, w.ws.id, "  Northwind   Outfitters ")).toBe("Northwind Outfitters");
      expect(await w.repo.getCompany(COLLEAGUE, w.ws.id)).toBe("Northwind Outfitters");
      expect(await w.repo.getCompany(STRANGER, w.ws.id)).toBe("");
    });
  });

  describe(`${label}: R22 goal dates`, () => {
    it("members read, only owners set, names and dates are checked", async () => {
      const w = await world(make());
      expect(await w.repo.listGoals(OWNER, w.ws.id)).toEqual([]);
      await rejects(w.repo.setGoal(COLLEAGUE, w.ws.id, "Launch", "2026-12-06"), AccessDenied);
      await rejects(w.repo.setGoal(STRANGER, w.ws.id, "Launch", "2026-12-06"), AccessDenied, NotFound);
      await rejects(w.repo.setGoal(OWNER, w.ws.id, "   ", "2026-12-06"), AccessDenied);
      await rejects(w.repo.setGoal(OWNER, w.ws.id, "Launch", "Sunday"), AccessDenied);
      await rejects(w.repo.setGoal(OWNER, w.ws.id, "Launch", "2026-02-30"), AccessDenied);
      expect(await w.repo.setGoal(OWNER, w.ws.id, "  Launch ", "2026-12-06")).toEqual([{ project: "Launch", date: "2026-12-06" }]);
      await w.repo.setGoal(OWNER, w.ws.id, "Benefits", "2026-12-20");
      // One goal per project, whatever the case.
      expect(await w.repo.setGoal(OWNER, w.ws.id, "launch", "2026-12-07")).toEqual([{ project: "Benefits", date: "2026-12-20" }, { project: "launch", date: "2026-12-07" }]);
      expect(await w.repo.listGoals(COLLEAGUE, w.ws.id)).toEqual([{ project: "Benefits", date: "2026-12-20" }, { project: "launch", date: "2026-12-07" }]);
      expect(await w.repo.listGoals(STRANGER, w.ws.id)).toEqual([]);
      expect(await w.repo.setGoal(OWNER, w.ws.id, "Launch", null)).toEqual([{ project: "Benefits", date: "2026-12-20" }]);
      // Too long a name is refused, never cut.
      await rejects(w.repo.setGoal(OWNER, w.ws.id, "x".repeat(81), "2026-12-20"), AccessDenied);
    });
    it("holds at most MAX_GOALS goals", async () => {
      const w = await world(make());
      for (let k = 1; k <= MAX_GOALS; k++) await w.repo.setGoal(OWNER, w.ws.id, `Project ${k}`, "2026-12-20");
      expect((await w.repo.listGoals(OWNER, w.ws.id)).length).toBe(MAX_GOALS);
      await rejects(w.repo.setGoal(OWNER, w.ws.id, "One too many", "2026-12-20"), AccessDenied);
      // Changing an existing goal still works at the cap.
      expect((await w.repo.setGoal(OWNER, w.ws.id, "Project 1", "2026-12-21")).length).toBe(MAX_GOALS);
    });
  });

  describe(`${label}: R27 project basics`, () => {
    it("the creator or an owner moves a card between projects, with one undoable event", async () => {
      const w = await world(make());
      await rejects(w.repo.setItemProject(COLLEAGUE, w.standard.id, "Benefits"), AccessDenied);
      await rejects(w.repo.setItemProject(STRANGER, w.standard.id, "Benefits"), NotFound, AccessDenied);
      await rejects(w.repo.setItemProject(OWNER, w.standard.id, "x".repeat(81)), AccessDenied);
      const moved = await w.repo.setItemProject(OWNER, w.standard.id, "  Benefits ");
      expect(moved.project).toBe("Benefits");
      await w.repo.setItemProject(OWNER, w.standard.id, "Benefits");
      const evs = await w.repo.listEvents(OWNER, w.standard.id);
      const ev = evs[evs.length - 1];
      expect(evs.filter((e) => e.action === "project")).toHaveLength(1);
      expect(ev.before).toEqual({ project: null });
      expect(ev.after).toEqual({ project: "Benefits" });
      expect((await w.repo.undoEvent(OWNER, ev.id)).project ?? null).toBeNull();
      expect((await w.repo.setItemProject(OWNER, w.standard.id, "   ")).project ?? null).toBeNull();
    });
    it("the creator or an owner sets a card's owner, undoable; members cannot", async () => {
      const w = await world(make());
      await rejects(w.repo.setOwner(COLLEAGUE, w.standard.id, "Jordan Kim"), AccessDenied);
      await rejects(w.repo.setOwner(COLLEAGUE, w.sealed.id, "Jordan Kim"), NotFound);
      await rejects(w.repo.setOwner(OWNER, w.standard.id, "123"), AccessDenied);
      await rejects(w.repo.setOwner(OWNER, w.standard.id, "x".repeat(81)), AccessDenied);
      const was = w.standard.ownerName;
      expect((await w.repo.setOwner(OWNER, w.standard.id, " Jordan  Kim ")).ownerName).toBe("Jordan Kim");
      const ev = (await w.repo.listEvents(OWNER, w.standard.id)).pop()!;
      expect(ev.action).toBe("owner");
      expect(ev.before).toEqual({ ownerName: was });
      // Undo follows the same rule as the change: a member who is not the creator cannot put the owner back.
      await rejects(w.repo.undoEvent(COLLEAGUE, ev.id), AccessDenied);
      expect((await w.repo.undoEvent(OWNER, ev.id)).ownerName).toBe(was);
      expect((await w.repo.setOwner(OWNER, w.standard.id, null)).ownerName).toBeNull();
    });
    it("members read project status; only owners set it; bad values and flagged notes are refused", async () => {
      const w = await world(make());
      expect(await w.repo.listProjectInfo(COLLEAGUE, w.ws.id)).toEqual([]);
      await rejects(w.repo.setProjectInfo(COLLEAGUE, w.ws.id, "Launch", { status: "active" }), AccessDenied);
      await rejects(w.repo.setProjectInfo(STRANGER, w.ws.id, "Launch", { status: "active" }), AccessDenied, NotFound);
      await rejects(w.repo.setProjectInfo(OWNER, w.ws.id, "Launch", { status: "late" as never }), AccessDenied);
      await rejects(w.repo.setProjectInfo(OWNER, w.ws.id, "   ", { status: "active" }), AccessDenied);
      await rejects(w.repo.setProjectInfo(OWNER, w.ws.id, "Launch", { status: "active", note: "x".repeat(161) }), AccessDenied);
      await rejects(w.repo.setProjectInfo(OWNER, w.ws.id, "Launch", { status: "at_risk", note: "Dana is on medical leave" }), AccessDenied);
      const set = await w.repo.setProjectInfo(OWNER, w.ws.id, " Launch ", { status: "at_risk", note: " Vendor slipped a week ", lead: "Sam Okafor" });
      expect(set).toEqual([{ project: "Launch", status: "at_risk", note: "Vendor slipped a week", lead: "Sam Okafor" }]);
      expect(await w.repo.listProjectInfo(COLLEAGUE, w.ws.id)).toEqual(set);
      expect(await w.repo.listProjectInfo(STRANGER, w.ws.id)).toEqual([]);
      expect(await w.repo.setProjectInfo(OWNER, w.ws.id, "launch", { status: "done" })).toEqual([{ project: "launch", status: "done", note: null, lead: null }]);
      expect(await w.repo.setProjectInfo(OWNER, w.ws.id, "Launch", null)).toEqual([]);
    });
    it("only owners rename a project; cards, goal and status follow; a taken name is refused", async () => {
      const w = await world(make());
      await w.repo.setItemProject(OWNER, w.standard.id, "Open enrollment");
      await w.repo.setItemProject(OWNER, w.sealed.id, "Open enrollment");
      await w.repo.setGoal(OWNER, w.ws.id, "Open enrollment", "2026-12-20");
      await w.repo.setProjectInfo(OWNER, w.ws.id, "Open enrollment", { status: "active" });
      await w.repo.setGoal(OWNER, w.ws.id, "Benefits", "2026-12-21");
      await rejects(w.repo.renameProject(COLLEAGUE, w.ws.id, "Open enrollment", "OE 2027"), AccessDenied);
      await rejects(w.repo.renameProject(STRANGER, w.ws.id, "Open enrollment", "OE 2027"), AccessDenied, NotFound);
      await rejects(w.repo.renameProject(OWNER, w.ws.id, "Open enrollment", "benefits"), Conflict);
      await rejects(w.repo.renameProject(OWNER, w.ws.id, "Open enrollment", "  "), AccessDenied);
      // A name only on a card the owner cannot read does not count as taken (no Conflict that would reveal it).
      const m2 = await w.repo.saveMeeting(COLLEAGUE, w.ws.id, { title: "Private", notes: "n", project: "Hidden plan" });
      const [p2] = await w.repo.saveProposals(COLLEAGUE, m2.id, [sealedProposal()]);
      await w.repo.acceptProposal(COLLEAGUE, p2.id);
      expect(await w.repo.renameProject(OWNER, w.ws.id, "Benefits", "Hidden plan")).toBe("Hidden plan");
      expect(await w.repo.renameProject(OWNER, w.ws.id, "Hidden plan", "Benefits")).toBe("Benefits");
      expect((await w.repo.getItem(OWNER, w.standard.id)).project).toBe("Open enrollment");
      expect(await w.repo.renameProject(OWNER, w.ws.id, "Open enrollment", " OE 2027 ")).toBe("OE 2027");
      expect((await w.repo.getItem(OWNER, w.standard.id)).project).toBe("OE 2027");
      expect((await w.repo.getItem(OWNER, w.sealed.id)).project).toBe("OE 2027");
      expect((await w.repo.listGoals(OWNER, w.ws.id)).map((g) => g.project)).toEqual(["Benefits", "OE 2027"]);
      expect((await w.repo.listProjectInfo(OWNER, w.ws.id)).map((x) => x.project)).toEqual(["OE 2027"]);
      const ev = (await w.repo.listEvents(OWNER, w.standard.id)).pop()!;
      expect(ev.action).toBe("project");
      expect(ev.after).toEqual({ project: "OE 2027" });
      // A colleague who cannot read the sealed card sees nothing new about it.
      await rejects(w.repo.getItem(COLLEAGUE, w.sealed.id), NotFound);
      // Undo is a rename back.
      expect(await w.repo.renameProject(OWNER, w.ws.id, "OE 2027", "Open enrollment")).toBe("Open enrollment");
      expect((await w.repo.getItem(OWNER, w.standard.id)).project).toBe("Open enrollment");
    });
  });
}
