import { describe, expect, it } from "vitest";
import { claimable, isMine, myNames, normName } from "./mine";
import type { Profile } from "./profiles";

const P = (name: string, userId?: string | null): Profile => ({ name, title: null, areas: [], startDate: null, ...(userId ? { userId } : {}) });

describe("myNames: which names on cards mean the signed-in person", () => {
  it("a profile linked to this account counts; the sign-in handle does not", () => {
    // The Dec 5 bug: Clerk gave "applications.akbari", the cards say "Fakhruddin Akbari".
    const profiles = [P("Fakhruddin Akbari", "user_akbari"), P("Mohales Deis", "user_mo")];
    expect(myNames({ id: "user_akbari", name: "applications.akbari" }, profiles)).toEqual(["fakhruddin akbari"]);
  });
  it("a real display name counts on its own, exactly", () => {
    expect(myNames({ id: "u1", name: "Mohales  Deis" }, [])).toEqual(["mohales deis"]);
  });
  it("never a handle, an email or the account id", () => {
    expect(myNames({ id: "u1", name: "applications.akbari" }, [])).toEqual([]);
    expect(myNames({ id: "u1", name: "a@b.co" }, [])).toEqual([]);
    expect(myNames({ id: "user_2x", name: "user_2x" }, [])).toEqual([]);
  });
  it("a display name already linked to someone else does not count", () => {
    expect(myNames({ id: "u2", name: "Sam Okafor" }, [P("Sam Okafor", "u1")])).toEqual([]);
  });
  it("no fuzzy match: a first name or a short form is not you", () => {
    const names = myNames({ id: "u1", name: "Fakhruddin Akbari" }, []);
    expect(isMine("Fakhruddin", names)).toBe(false);
    expect(isMine("Akbari", names)).toBe(false);
    expect(isMine("fakhruddin  AKBARI", names)).toBe(true);
    expect(isMine(null, names)).toBe(false);
  });
});

describe("claimable: names a person may say are theirs", () => {
  it("owner names on the shareable board and unlinked profiles, never one linked to someone else", () => {
    const items = [{ ownerName: "Fakhruddin Akbari", sealed: false }, { ownerName: "Sam Okafor", sealed: false }, { ownerName: "Nia Brooks", sealed: true }, { ownerName: null, sealed: false }];
    const out = claimable(items, [P("Sam Okafor", "u_sam"), P("Dana Reyes")], "u_me");
    expect(out).toEqual(["Dana Reyes", "Fakhruddin Akbari"]);
  });
  it("normName folds case and spaces", () => {
    expect(normName("  Ann   Lee ")).toBe("ann lee");
  });
});

describe("the Dec 5 two-person case: Mo runs the room, Akbari owns cards", async () => {
  const { pickFollowups } = await import("@/lib/followups/rules");
  const { claimInto } = await import("./mine");
  const card = (id: string, ownerName: string, dueDate: string) => ({ id, title: `Card ${id}`, status: "open" as const, ownerName, dueDate, sealed: false, sourceQuote: `${ownerName} will do card ${id}.`, project: null });
  const board = [card("a", "Fakhruddin Akbari", "2026-12-07"), card("b", "Mohales Deis", "2026-12-08")];
  const mo = { id: "user_mo", name: "Mohales Deis" };
  const akbari = { id: "user_akbari", name: "applications.akbari" };
  const fail = (code: string): never => { throw new Error(code); };

  it("before Akbari says which name is his, nothing is his (no guess from the handle)", () => {
    expect(board.filter((c) => isMine(c.ownerName, myNames(akbari, [])))).toEqual([]);
  });
  it("after This is me, his card is his, and follow-ups never draft him a check-in about it", () => {
    const profiles = claimInto([], board, akbari.id, "Fakhruddin Akbari", true, fail);
    const his = myNames(akbari, profiles);
    expect(board.filter((c) => isMine(c.ownerName, his)).map((c) => c.id)).toEqual(["a"]);
    const nudges = pickFollowups(board.filter((c) => !isMine(c.ownerName, his)), "2026-12-05").list;
    expect(nudges.map((f) => f.owner)).toEqual(["Mohales Deis"]);
    // Mo's view: his own card is his, and the nudge goes to Akbari.
    const mos = myNames(mo, profiles);
    expect(pickFollowups(board.filter((c) => !isMine(c.ownerName, mos)), "2026-12-05").list.map((f) => f.owner)).toEqual(["Fakhruddin Akbari"]);
  });
  it("Mo cannot take Akbari's linked name, and Akbari cannot let go of Mo's", () => {
    const profiles = claimInto([], board, akbari.id, "Fakhruddin Akbari", true, fail);
    expect(() => claimInto(profiles, board, mo.id, "fakhruddin akbari", true, fail)).toThrow("Conflict");
    const both = claimInto(profiles, board, mo.id, "Mohales Deis", true, fail);
    expect(() => claimInto(both, board, akbari.id, "Mohales Deis", false, fail)).toThrow("AccessDenied");
  });
});
