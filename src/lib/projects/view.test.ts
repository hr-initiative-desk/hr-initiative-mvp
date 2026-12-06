import { describe, it, expect } from "vitest";
import { createLocalRepo } from "@/lib/data/local";
import { loadDemo } from "@/lib/demo/load";
import { DEMO_ANCHOR } from "@/lib/demo/dates";
import { ME } from "@/lib/demo/suite";
import { applyFilter, type BriefFilter } from "@/lib/brief/filter";
import type { Item } from "@/lib/data/types";
import { NO_PROJECT, inProject, summarize } from "./summary";
import { paramToKey, projectHref, projectView } from "./view";

const now = new Date(2026, 11, 6, 9);

async function demoDesk() {
  const repo = createLocalRepo();
  const w = await repo.createWorkspace(ME, "Demo");
  await loadDemo(repo, ME, w.id, undefined, DEMO_ANCHOR);
  return { items: await repo.listItems(ME, w.id), proposals: await repo.listProposals(ME, w.id, { status: "open" }), meetings: await repo.listMeetings(ME, w.id) };
}

describe("Today's project numbers match the cards they open", () => {
  it("every number equals the cards Work shows for that project and filter", async () => {
    const { items, proposals, meetings } = await demoDesk();
    const keys: [keyof ReturnType<typeof summarize>[number], BriefFilter][] = [["open", "open"], ["inProgress", "inProgress"], ["done", "done"], ["overdue", "overdue"], ["noOwner", "noOwner"]];
    const all = summarize(items, proposals, meetings, now);
    expect(all.length).toBe(4);
    for (const p of all) {
      const onWork = inProject(items, p.key);
      for (const [field, f] of keys) expect(p[field], `${p.name} ${f}`).toBe(applyFilter(onWork, f, now).length);
      // The status numbers partition the cards; sealed cards sit outside them.
      expect(p.open + p.inProgress + p.done).toBe(p.total);
      expect(p.total + p.sealed).toBe(onWork.length);
      // A late or unowned card is always one of the cards not done.
      expect(p.overdue).toBeLessThanOrEqual(p.open + p.inProgress);
      expect(p.noOwner).toBeLessThanOrEqual(p.open + p.inProgress);
    }
  });

  it("Open enrollment 2027 reads plainly: 4 shareable cards, 1 sealed, 1 proposal that is not a card, nothing late", async () => {
    const { items, proposals, meetings } = await demoDesk();
    const oe = summarize(items, proposals, meetings, now).find((p) => p.name === "Open enrollment 2027")!;
    expect(oe).toMatchObject({ total: 4, done: 1, inProgress: 1, open: 2, noOwner: 1, overdue: 0, waiting: 1, sealed: 1 });
  });

  it("the project page shows the same cards as the panel, and never a sealed one", async () => {
    const { items, proposals, meetings } = await demoDesk();
    for (const p of summarize(items, proposals, meetings, now)) {
      const v = projectView(p.key, items, proposals, meetings, now);
      expect([v.lanes.open.length, v.lanes.inProgress.length, v.lanes.done.length, v.total, v.overdue.length, v.noOwner.length, v.waiting.length, v.sealed])
        .toEqual([p.open, p.inProgress, p.done, p.total, p.overdue, p.noOwner, p.waiting, p.sealed]);
      const listed = [...v.lanes.open, ...v.lanes.inProgress, ...v.lanes.done, ...v.overdue, ...v.noOwner, ...v.blocked.flatMap((b) => [b.item, b.blocker])];
      expect(listed.every((i) => i.sealed === false)).toBe(true);
      const sealedTitles = new Set(items.filter((i) => i.sealed).map((i) => i.title));
      expect(v.involved.flatMap((x) => x.on).some((o) => sealedTitles.has(o.title))).toBe(false);
    }
  });
});

describe("project view", () => {
  const base: Item = { id: "x", workspaceId: "w", createdBy: "me", proposalId: null, title: "t", detail: null, status: "open", ownerName: "Dana", dueDate: "2026-12-20", hrFunction: "TR", sealed: false, sourceQuote: "q", project: "P" };
  const it_ = (o: Partial<Item>): Item => ({ ...base, ...o });

  it("orders next steps: late, unowned, blocked, undated, then soonest due, each card once", () => {
    const items = [
      it_({ id: "soon", title: "Soon", dueDate: "2026-12-08" }),
      it_({ id: "late", title: "Late", dueDate: "2026-12-01", ownerName: null }),
      it_({ id: "nobody", title: "Nobody", ownerName: null }),
      it_({ id: "blocked", title: "Blocked", waitsOn: "soon" }),
      it_({ id: "nodate", title: "No date", dueDate: null }),
      it_({ id: "done", title: "Done", status: "done", dueDate: "2026-11-01" }),
      it_({ id: "hidden", title: "Hidden", sealed: true, dueDate: "2026-11-01" }),
    ];
    const v = projectView("P", items, [], [], now);
    expect(v.next.map((s) => ("item" in s ? s.item.id : s.kind))).toEqual(["late", "nobody", "blocked", "nodate", "soon"]);
    expect(v.sealed).toBe(1);
  });

  it("never names a sealed card as a blocker", () => {
    const items = [it_({ id: "a", waitsOn: "s" }), it_({ id: "s", sealed: true })];
    expect(projectView("P", items, [], [], now).blocked).toEqual([]);
  });

  it("lists people alphabetically, with their part on each card, not a count", () => {
    const items = [it_({ id: "a", title: "A", ownerName: "Zed", roles: { responsible: "Zed", approve: "Amy", consult: [], support: ["Bo"], inform: [] } })];
    expect(projectView("P", items, [], [], now).involved).toEqual([
      { name: "Amy", on: [{ id: "a", title: "A", role: "approves" }] },
      { name: "Bo", on: [{ id: "a", title: "A", role: "supports" }] },
      { name: "Zed", on: [{ id: "a", title: "A", role: "owner" }] },
    ]);
  });

  it("links each project, and a project named \"other\" never collides with the no-project bucket", () => {
    expect(projectHref(NO_PROJECT)).toBe("/projects?other=1");
    expect(paramToKey(null, true)).toBe(NO_PROJECT);
    const href = new URL(projectHref("other"), "http://x").searchParams;
    expect(paramToKey(href.get("p"), href.get("other") === "1")).toBe("other");
    expect(paramToKey(null)).toBeNull();
  });

  it("does not offer a card due weeks away as the next step", () => {
    expect(projectView("P", [it_({ id: "far", dueDate: "2027-03-01" })], [], [], now).next).toEqual([]);
  });
});
