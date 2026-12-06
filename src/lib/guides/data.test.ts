import { describe, expect, it } from "vitest";
import { ARTICLES, SHOTS, articleById, filterArticles, matches } from "./data";
import { helpTips } from "@/ui/copy/helpTips";

describe("guides data", () => {
  it("has unique article ids", () => {
    const ids = ARTICLES.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("links only to articles that exist", () => {
    for (const a of ARTICLES) for (const r of a.related) expect(articleById(r), `${a.id} -> ${r}`).toBeTruthy();
    for (const [k, t] of Object.entries(helpTips.tips)) expect(articleById(t.guide), `tip ${k}`).toBeTruthy();
    expect(articleById("auto")).toBeTruthy();
  });
  it("uses only shots and hotspot targets that were taken", () => {
    for (const a of ARTICLES) for (const b of a.blocks) {
      if ("shot" in b) expect(SHOTS[b.shot], `${a.id} shot ${b.shot}`).toBeTruthy();
      if ("demo" in b) {
        expect(SHOTS[b.demo], `${a.id} demo ${b.demo}`).toBeTruthy();
        for (const s of b.spots) expect(SHOTS[b.demo].targets[s.target], `${a.id} ${b.demo}.${s.target}`).toBeTruthy();
      }
    }
  });
  it("searches every word by prefix", () => {
    const sealed = articleById("sealed-lane")!;
    expect(matches(sealed, "seal")).toBe(true);
    expect(matches(sealed, "seal private")).toBe(true);
    expect(matches(sealed, "seal zebra")).toBe(false);
    expect(matches(sealed, "  ")).toBe(true);
  });
  it("splits hits between the shelf shown and the others", () => {
    const { shown, elsewhere } = filterArticles({ shelf: "guides", topic: null, query: "auto" });
    expect(shown.every((a) => a.shelf === "guides")).toBe(true);
    expect(shown[0].id).toBe("auto");
    expect(elsewhere.length).toBeGreaterThan(0);
    expect(filterArticles({ shelf: "faq", topic: "ai", query: "" }).shown.every((a) => a.topic === "ai")).toBe(true);
  });
});
