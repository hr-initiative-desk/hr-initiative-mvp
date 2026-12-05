// Shared demo desk checks, run on every adapter (src/lib/demo/load.test.ts, convex/demoLoad.test.ts).
import { describe, it, expect } from "vitest";
import type { Repo } from "@/lib/data/repo";
import { NotFound } from "@/lib/data/types";
import { loadDemo } from "./load";

export const ME = "me";
export const MATE = "mate";

/** Shared checks for any adapter; convex/demoLoad.test.ts runs the same suite on Convex. */
export function demoSuite(label: string, make: () => Promise<{ repo: Repo; ws: string }>) {
  describe(`demo desk (${label})`, () => {
    it("fills every lane across five projects, seals two cards and leaves six proposals for review", async () => {
      const { repo, ws } = await make();
      const r = await loadDemo(repo, ME, ws);
      expect(r).toEqual({ approved: 15, waiting: 6, sealed: 2 });
      const items = await repo.listItems(ME, ws);
      const lanes = items.reduce<Record<string, number>>((a, i) => { const k = i.sealed ? "sealed" : i.status; a[k] = (a[k] ?? 0) + 1; return a; }, {});
      expect(lanes).toEqual({ open: 7, in_progress: 4, done: 2, sealed: 2 });
      expect((await repo.listProposals(ME, ws, { status: "open" })).length).toBe(6);
      expect(new Set(items.map((i) => i.project))).toEqual(new Set(["Open enrollment 2027", "Year-end reviews", "Handbook refresh", "Benefits vendor RFP", "Q1 hiring and onboarding"]));
      expect(items.every((i) => i.roles)).toBe(true);
    });

    it("keeps the sealed card from a teammate and out of AI summaries", async () => {
      const { repo, ws } = await make();
      await loadDemo(repo, ME, ws);
      const sealed = (await repo.listItems(ME, ws)).find((i) => i.sealed)!;
      expect((await repo.listItems(MATE, ws)).some((i) => i.sealed)).toBe(false);
      await expect(repo.getItem(MATE, sealed.id)).rejects.toBeInstanceOf(NotFound);
      expect((await repo.boardShareable(ME, ws)).some((i) => i.sealed)).toBe(false);
      expect(await repo.listMeetings(MATE, ws)).toEqual([]);
    });

    it("is safe to load twice: no second meeting, item or event", async () => {
      const { repo, ws } = await make();
      await loadDemo(repo, ME, ws);
      const items = await repo.listItems(ME, ws);
      const events = await Promise.all(items.map((i) => repo.listEvents(ME, i.id)));
      await loadDemo(repo, ME, ws);
      expect((await repo.listMeetings(ME, ws)).length).toBe(5);
      expect((await repo.listItems(ME, ws)).map((i) => i.id).sort()).toEqual(items.map((i) => i.id).sort());
      expect(await Promise.all(items.map((i) => repo.listEvents(ME, i.id)))).toEqual(events);
    });

    it("two loads at once make one set of cards and both report success", async () => {
      const { repo, ws } = await make();
      const [a, b] = await Promise.all([loadDemo(repo, ME, ws), loadDemo(repo, ME, ws)]);
      expect(a).toEqual(b);
      expect((await repo.listItems(ME, ws)).length).toBe(15);
    });

    it("never moves a card someone moved after the first load", async () => {
      const { repo, ws } = await make();
      await loadDemo(repo, ME, ws);
      const done = (await repo.listItems(ME, ws)).find((i) => i.status === "done")!;
      await repo.moveItem(MATE, done.id, "open");
      await loadDemo(repo, ME, ws);
      expect((await repo.getItem(ME, done.id)).status).toBe("open");
    });

    it("writes one event per change, so undo works on demo cards", async () => {
      const { repo, ws } = await make();
      await loadDemo(repo, ME, ws);
      const done = (await repo.listItems(ME, ws)).find((i) => i.status === "done" && i.title.startsWith("Send the payroll"))!;
      const evs = await repo.listEvents(ME, done.id);
      expect(evs.map((e) => e.action)).toEqual(["created", "moved", "moved"]);
      expect((await repo.undoEvent(ME, evs[2].id)).status).toBe("in_progress");
    });
  });
}

