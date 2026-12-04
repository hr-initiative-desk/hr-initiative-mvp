import { describe, it, expect, beforeEach } from "vitest";
import { createLocalRepo, type KV } from "@/lib/data/local";
import type { Repo } from "@/lib/data/repo";
import { AccessDenied, NotFound, type Item, type Workspace } from "@/lib/data/types";
import type { Proposal } from "@/lib/extraction/postpass";

const OWNER = "owner";
const COLLEAGUE = "colleague"; // member, never invited
const INVITEE = "invitee"; // member, invited to the sealed item
const STRANGER = "stranger"; // not a member

function proposal(over: Partial<Proposal> = {}): Proposal {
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

function sealedProposal(): Proposal {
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

async function rejects(p: Promise<unknown>, ...types: Array<new (...a: never[]) => Error>) {
  let err: unknown = null;
  try {
    await p;
  } catch (e) {
    err = e;
  }
  expect(err, "expected the call to reject").not.toBeNull();
  if (types.length) expect(types.some((t) => err instanceof t), `unexpected error: ${String(err)}`).toBe(true);
}

async function deniedOrEmpty(p: Promise<unknown[]>) {
  try {
    const rows = await p;
    expect(rows).toEqual([]);
  } catch (e) {
    expect(e).toBeInstanceOf(AccessDenied);
  }
}

type World = { repo: Repo; ws: Workspace; standard: Item; sealed: Item; meetingId: string };

async function world(repo: Repo = createLocalRepo()): Promise<World> {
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

describe("local repo: setup", () => {
  it("creates a workspace owned by the actor", async () => {
    const repo = createLocalRepo();
    const ws = await repo.createWorkspace(OWNER, "People team");
    expect(ws.ownerId).toBe(OWNER);
    expect(ws.name).toBe("People team");
    expect(await repo.listItems(OWNER, ws.id)).toEqual([]);
  });

  it("only the workspace owner can add members", async () => {
    const { repo, ws } = await world();
    await rejects(repo.addMember(COLLEAGUE, ws.id, "someone"), AccessDenied, NotFound);
    await rejects(repo.addMember(STRANGER, ws.id, STRANGER), AccessDenied, NotFound);
    await deniedOrEmpty(repo.listItems(STRANGER, ws.id));
  });
});

describe("R1 non-members", () => {
  let w: World;
  beforeEach(async () => { w = await world(); });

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

describe("R2 meetings and proposals are creator only", () => {
  it("other members, including the workspace owner, cannot see or act on them", async () => {
    const { repo, ws } = await world();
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
    const { repo, ws } = await world();
    const m = await repo.saveMeeting(COLLEAGUE, ws.id, { title: "Colleague notes", notes: "n" });
    const [p] = await repo.saveProposals(COLLEAGUE, m.id, [proposal()]);
    await rejects(repo.saveProposals(OWNER, m.id, [proposal()]), NotFound);
    await rejects(repo.acceptProposal(OWNER, p.id), NotFound);
    await rejects(repo.rejectProposal(OWNER, p.id), NotFound);
    expect((await repo.listProposals(COLLEAGUE, ws.id))[0].status).toBe("open");
  });

  it("filters proposals by status", async () => {
    const { repo, ws } = await world();
    const approved = await repo.listProposals(OWNER, ws.id, { status: "approved" });
    expect(approved).toHaveLength(2);
    expect(await repo.listProposals(OWNER, ws.id, { status: "open" })).toEqual([]);
  });
});

describe("R3 sealed items", () => {
  let w: World;
  beforeEach(async () => { w = await world(); });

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

describe("R4 invites", () => {
  let w: World;
  beforeEach(async () => { w = await world(); });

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

describe("R5 events are append-only", () => {
  it("exposes no update or delete method for events", () => {
    const repo = createLocalRepo() as unknown as Record<string, unknown>;
    for (const name of ["updateEvent", "deleteEvent", "removeEvent", "deleteItem", "createItem"]) {
      expect(repo[name]).toBeUndefined();
    }
  });

  it("mutating returned events never changes stored data", async () => {
    const { repo, standard } = await world();
    const first = await repo.listEvents(OWNER, standard.id);
    const snapshot = structuredClone(first);
    first[0].action = "undo";
    first[0].after = { title: "tampered" };
    first.push({ ...first[0], id: "fake" });
    first.splice(0, 1);
    expect(await repo.listEvents(OWNER, standard.id)).toEqual(snapshot);
  });

  it("mutating returned items never changes stored data", async () => {
    const { repo, ws, standard } = await world();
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

describe("R6 boardShareable", () => {
  it("never returns a sealed item, even to its creator", async () => {
    const { repo, ws, standard, sealed } = await world();
    await repo.acceptInvite(INVITEE, sealed.id);
    for (const u of [OWNER, INVITEE, COLLEAGUE]) {
      const ids = (await repo.boardShareable(u, ws.id)).map((i) => i.id);
      expect(ids).toContain(standard.id);
      expect(ids).not.toContain(sealed.id);
    }
  });

  it("drops an item once it is sealed", async () => {
    const { repo, ws, standard } = await world();
    await repo.setSealed(OWNER, standard.id, true);
    expect((await repo.boardShareable(OWNER, ws.id)).map((i) => i.id)).not.toContain(standard.id);
  });
});

describe("R7 seal and unseal", () => {
  it("only the creator can seal or unseal", async () => {
    const { repo, standard, sealed } = await world();
    await repo.acceptInvite(INVITEE, sealed.id);
    await rejects(repo.setSealed(COLLEAGUE, standard.id, true), AccessDenied, NotFound);
    await rejects(repo.setSealed(INVITEE, sealed.id, false), AccessDenied, NotFound);
    await rejects(repo.setSealed(COLLEAGUE, sealed.id, false), AccessDenied, NotFound);
    await rejects(repo.setSealed(STRANGER, standard.id, true), AccessDenied, NotFound);
    expect((await repo.getItem(OWNER, standard.id)).sealed).toBe(false);
    expect((await repo.getItem(OWNER, sealed.id)).sealed).toBe(true);
  });

  it("each change writes an event", async () => {
    const { repo, standard, sealed } = await world();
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
    const { repo, ws, standard } = await world();
    await repo.setSealed(OWNER, standard.id, true);
    expect((await repo.listItems(COLLEAGUE, ws.id)).map((i) => i.id)).not.toContain(standard.id);
    await rejects(repo.getItem(COLLEAGUE, standard.id), NotFound);
  });
});

describe("R8 items only through acceptProposal", () => {
  it("no items exist before a proposal is accepted", async () => {
    const repo = createLocalRepo();
    const ws = await repo.createWorkspace(OWNER, "W");
    const m = await repo.saveMeeting(OWNER, ws.id, { title: "t", notes: "n" });
    const stored = await repo.saveProposals(OWNER, m.id, [proposal()]);
    expect(stored[0].status).toBe("open");
    expect(stored[0].createdBy).toBe(OWNER);
    expect(stored[0].data.title).toBe("Send benefits guide to managers");
    expect(await repo.listItems(OWNER, ws.id)).toEqual([]);
  });

  it("accepting maps the proposal, writes a created event and approves it", async () => {
    const repo = createLocalRepo();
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
    const repo = createLocalRepo();
    const ws = await repo.createWorkspace(OWNER, "W");
    const m = await repo.saveMeeting(OWNER, ws.id, { title: "t", notes: "n" });
    const [p] = await repo.saveProposals(OWNER, m.id, [proposal()]);
    const item = await repo.acceptProposal(OWNER, p.id, { title: "Send the guide", ownerName: "Dana", dueDate: "2026-12-12" });
    expect(item.title).toBe("Send the guide");
    expect(item.ownerName).toBe("Dana");
    expect(item.dueDate).toBe("2026-12-12");
  });

  it("a sealed proposal creates a sealed item", async () => {
    const { sealed } = await world();
    expect(sealed.sealed).toBe(true);
  });

  it("other members cannot accept the proposal and nothing is created", async () => {
    const repo = createLocalRepo();
    const ws = await repo.createWorkspace(OWNER, "W");
    await repo.addMember(OWNER, ws.id, COLLEAGUE);
    const m = await repo.saveMeeting(OWNER, ws.id, { title: "t", notes: "n" });
    const [p] = await repo.saveProposals(OWNER, m.id, [proposal()]);
    await rejects(repo.acceptProposal(COLLEAGUE, p.id), NotFound);
    expect(await repo.listItems(OWNER, ws.id)).toEqual([]);
  });

  it("a rejected proposal creates nothing and cannot be accepted after", async () => {
    const repo = createLocalRepo();
    const ws = await repo.createWorkspace(OWNER, "W");
    const m = await repo.saveMeeting(OWNER, ws.id, { title: "t", notes: "n" });
    const [p] = await repo.saveProposals(OWNER, m.id, [proposal()]);
    await repo.rejectProposal(OWNER, p.id);
    expect((await repo.listProposals(OWNER, ws.id))[0].status).toBe("rejected");
    await rejects(repo.acceptProposal(OWNER, p.id));
    expect(await repo.listItems(OWNER, ws.id)).toEqual([]);
  });
});

describe("R9 one event per change, undo appends", () => {
  it("writes exactly one event for each change", async () => {
    const { repo, standard } = await world();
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
    const { repo, standard } = await world();
    await repo.moveItem(OWNER, standard.id, "done");
    const events = await repo.listEvents(OWNER, standard.id);
    const move = events[events.length - 1];
    expect(move.action).toBe("moved");
    expect(move.actor).toBe(OWNER);
    expect(move.before?.status).toBe(standard.status);
    expect(move.after?.status).toBe("done");
  });

  it("undo restores the before state and appends an undo event without deleting the original", async () => {
    const { repo, standard } = await world();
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
    const { repo, standard } = await world();
    await repo.setSealed(OWNER, standard.id, true);
    const events = await repo.listEvents(OWNER, standard.id);
    const restored = await repo.undoEvent(OWNER, events[events.length - 1].id);
    expect(restored.sealed).toBe(false);
  });

  it("a member who cannot read the item cannot undo its events", async () => {
    const { repo, sealed } = await world();
    await repo.moveItem(OWNER, sealed.id, "done");
    const events = await repo.listEvents(OWNER, sealed.id);
    await rejects(repo.undoEvent(COLLEAGUE, events[events.length - 1].id), NotFound, AccessDenied);
    expect((await repo.getItem(OWNER, sealed.id)).status).toBe("done");
  });
});

describe("R10 move", () => {
  it("any member who can read a standard item may move it", async () => {
    const { repo, standard } = await world();
    const moved = await repo.moveItem(COLLEAGUE, standard.id, "in_progress");
    expect(moved.status).toBe("in_progress");
    const events = await repo.listEvents(OWNER, standard.id);
    expect(events[events.length - 1].actor).toBe(COLLEAGUE);
  });

  it("a non-invited member gets NotFound moving a sealed item", async () => {
    const { repo, sealed } = await world();
    await rejects(repo.moveItem(COLLEAGUE, sealed.id, "done"), NotFound);
    expect((await repo.getItem(OWNER, sealed.id)).status).toBe(sealed.status);
  });

  it("an accepted invitee may move a sealed item", async () => {
    const { repo, sealed } = await world();
    await repo.acceptInvite(INVITEE, sealed.id);
    expect((await repo.moveItem(INVITEE, sealed.id, "done")).status).toBe("done");
  });
});

describe("persistence", () => {
  function fakeStorage(): KV & { map: Map<string, string> } {
    const map = new Map<string, string>();
    return { map, getItem: (k) => (map.has(k) ? map.get(k)! : null), setItem: (k, v) => { map.set(k, v); } };
  }

  it("a second repo on the same storage sees the same data", async () => {
    const storage = fakeStorage();
    const { ws, standard, sealed } = await world(createLocalRepo({ storage, key: "hrid" }));
    const repo2 = createLocalRepo({ storage, key: "hrid" });
    const ids = (await repo2.listItems(OWNER, ws.id)).map((i) => i.id).sort();
    expect(ids).toEqual([standard.id, sealed.id].sort());
    expect((await repo2.getItem(OWNER, standard.id)).title).toBe("Send benefits guide to managers");
    expect((await repo2.listEvents(OWNER, standard.id)).length).toBe(1);
  });

  it("stored data survives and rules still hold after reload", async () => {
    const storage = fakeStorage();
    const { ws, sealed } = await world(createLocalRepo({ storage, key: "hrid" }));
    const raw = storage.getItem("hrid");
    expect(raw).not.toBeNull();
    expect(() => JSON.parse(raw!)).not.toThrow();

    const repo2 = createLocalRepo({ storage, key: "hrid" });
    expect((await repo2.listItems(COLLEAGUE, ws.id)).map((i) => i.id)).not.toContain(sealed.id);
    await rejects(repo2.getItem(INVITEE, sealed.id), NotFound);
    await repo2.acceptInvite(INVITEE, sealed.id);

    const repo3 = createLocalRepo({ storage, key: "hrid" });
    expect((await repo3.getItem(INVITEE, sealed.id)).id).toBe(sealed.id);
  });

  it("writes after reload are saved too", async () => {
    const storage = fakeStorage();
    const { standard } = await world(createLocalRepo({ storage, key: "hrid" }));
    const repo2 = createLocalRepo({ storage, key: "hrid" });
    await repo2.moveItem(OWNER, standard.id, "done");
    const repo3 = createLocalRepo({ storage, key: "hrid" });
    expect((await repo3.getItem(OWNER, standard.id)).status).toBe("done");
  });

  it("separate keys do not share data", async () => {
    const storage = fakeStorage();
    const { ws } = await world(createLocalRepo({ storage, key: "a" }));
    const other = createLocalRepo({ storage, key: "b" });
    await deniedOrEmpty(other.listItems(OWNER, ws.id));
  });
});
