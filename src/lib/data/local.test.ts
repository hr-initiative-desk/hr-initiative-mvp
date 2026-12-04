import { describe, it, expect } from "vitest";
import { createLocalRepo, type KV } from "@/lib/data/local";
import { NotFound } from "@/lib/data/types";
import { repoContract, world, rejects, deniedOrEmpty, OWNER, COLLEAGUE, INVITEE } from "@/lib/data/contract";

repoContract("local", () => createLocalRepo());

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
