import { describe, it, expect } from "vitest";
import type { Item, StoredProposal } from "@/lib/data/types";
import { NO_FILTER, areasOf, blastOf, blockCounts, buildNodes, isFiltered, matches, ownersOf, type VizNode } from "./nodes";

const now = new Date(2026, 11, 5, 9);
const item = (id: string, o: Partial<Item> = {}): Item => ({
  id, workspaceId: "w", createdBy: "u", proposalId: null, title: `Card ${id}`, detail: null, status: "open",
  ownerName: "Ana", dueDate: "2026-12-08", hrFunction: "TA", sealed: false, sourceQuote: "q", roles: null, waitsOn: null, ...o,
});
const prop = (id: string, level: "standard" | "sealed" = "standard"): StoredProposal => ({
  id, meetingId: "m", workspaceId: "w", createdBy: "u", status: "open",
  data: {
    title: `Proposal ${id}`, owner: { name: null }, due: { date: null, raw: null }, hr_function: "PD",
    sensitivity: { level }, rasci: { responsible: null, approve: null, consult: [], support: [], inform: [] },
  } as unknown as StoredProposal["data"],
});

describe("viz nodes", () => {
  it("drops sealed and done work, and any link to a card that is not shown", () => {
    const nodes = buildNodes([
      item("a"), item("s", { sealed: true }), item("d", { status: "done" }),
      item("b", { waitsOn: "s" }), item("c", { waitsOn: "a", status: "in_progress" }),
    ], [prop("p"), prop("q", "sealed")]);
    expect(nodes.map((n) => n.id)).toEqual(["a", "b", "c", "p"]);
    expect(nodes.find((n) => n.id === "b")!.waitsOn).toBeNull();
    expect(nodes.find((n) => n.id === "c")!.status).toBe("in_progress");
    expect(nodes.find((n) => n.id === "p")!.kind).toBe("proposal");
    expect(JSON.stringify(nodes)).not.toContain("Card s");
  });

  it("names people once each, from roles when present", () => {
    const [n] = buildNodes([item("a", { roles: { responsible: "Ana", approve: "Bo", consult: ["ana ", "Cy"], support: [], inform: ["Bo"] } })], []);
    expect(n.people).toEqual(["Ana", "Bo", "Cy"]);
  });
});

describe("blast radius", () => {
  // a <- b <- c, a <- d ; a waits on z
  const nodes: VizNode[] = buildNodes([
    item("z", { ownerName: "Zed" }),
    item("a", { waitsOn: "z", ownerName: "Ana" }),
    item("b", { waitsOn: "a", ownerName: "Bo" }),
    item("c", { waitsOn: "b", roles: { responsible: "Cy", approve: "Ana", consult: [], support: [], inform: ["Di"] } }),
    item("d", { waitsOn: "a", ownerName: null }),
    item("e", { ownerName: "Eve" }),
  ], []);

  it("finds everything that waits on a card, down the chain, and what it waits on", () => {
    const b = blastOf(nodes, "a");
    expect(b.blocks.sort()).toEqual(["b", "c", "d"]);
    expect(b.waitsOn).toEqual(["z"]);
    expect(b.reach).toEqual(["Ana", "Bo", "Cy", "Di"]);
    expect(b.links).toContainEqual(["c", "b"]);
    expect(b.links).toContainEqual(["a", "z"]);
  });

  it("is empty for a card with no links, and for an unknown or hidden id", () => {
    expect(blastOf(nodes, "e")).toEqual({ blocks: [], waitsOn: [], reach: ["Eve"], links: [] });
    expect(blastOf(nodes, "nope").blocks).toEqual([]);
    expect(blastOf(nodes, null).reach).toEqual([]);
  });

  it("survives a loop without hanging", () => {
    const loop = nodes.map((n) => (n.id === "z" ? { ...n, waitsOn: "c" } : n));
    const b = blastOf(loop, "a");
    expect(new Set(b.blocks)).toEqual(new Set(["b", "c", "d", "z"]));
    expect(b.waitsOn.length).toBeLessThanOrEqual(4);
  });

  it("counts what each card holds up", () => {
    const c = blockCounts(nodes);
    expect(c.get("z")).toBe(4);
    expect(c.get("a")).toBe(3);
    expect(c.get("e")).toBe(0);
  });
});

describe("filters", () => {
  const nodes = buildNodes([
    item("a", { title: "Send the offer", ownerName: "Ana", hrFunction: "TA", dueDate: "2026-12-01" }),
    item("b", { title: "Book training", ownerName: null, hrFunction: "PD", dueDate: null, roles: { responsible: null, approve: "Bo", consult: [], support: [], inform: [] } }),
  ], [prop("p")]);

  it("filters by area, owner, status and search", () => {
    const ids = (f: Partial<typeof NO_FILTER>) => nodes.filter((n) => matches(n, { ...NO_FILTER, ...f }, now)).map((n) => n.id);
    expect(ids({})).toEqual(["a", "b", "p"]);
    expect(ids({ areas: ["PD"] })).toEqual(["b", "p"]);
    expect(ids({ owner: "Ana" })).toEqual(["a"]);
    expect(ids({ owner: "" })).toEqual(["b", "p"]);
    expect(ids({ status: "board" })).toEqual(["a", "b"]);
    expect(ids({ status: "proposal" })).toEqual(["p"]);
    expect(ids({ status: "gaps" })).toEqual(["b", "p"]);
    expect(ids({ status: "late" })).toEqual(["a"]);
    expect(ids({ q: "bo" })).toEqual(["b"]);
    expect(isFiltered(NO_FILTER)).toBe(false);
    expect(isFiltered({ ...NO_FILTER, q: " x " })).toBe(true);
  });

  it("lists owners (no owner last) and areas", () => {
    expect(ownersOf(nodes)).toEqual(["Ana", ""]);
    expect(areasOf(nodes)).toEqual(["PD", "TA"]);
  });
});
