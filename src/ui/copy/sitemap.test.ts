import { describe, expect, it } from "vitest";
import { sitemap } from "./sitemap";
import { filterMap } from "@/components/pages/SitemapPage";

describe("sitemap", () => {
  it("lists every page once, each with a path and a line", () => {
    const paths = sitemap.groups.flatMap((g) => g.pages.map((p) => p.path));
    expect(new Set(paths).size).toBe(paths.length);
    for (const g of sitemap.groups) for (const p of g.pages) { expect(p.path.startsWith("/")).toBe(true); expect(p.body.length).toBeGreaterThan(10); }
  });
  it("covers every Settings section and every rail page", () => {
    const paths = sitemap.groups.flatMap((g) => g.pages.map((p) => p.path));
    for (const s of ["overview", "ai", "usage", "insights", "connections", "team", "demo"]) expect(paths).toContain(`/settings#${s}`);
    for (const p of ["/", "/intake", "/work", "/people", "/room"]) expect(paths).toContain(p);
  });
  it("narrows by name, line or path and drops empty groups", () => {
    expect(filterMap("").length).toBe(sitemap.groups.length);
    const sealed = filterMap("SEALED");
    expect(sealed.flatMap((g) => g.pages.map((p) => p.name))).toEqual(expect.arrayContaining(["People", "Privacy"]));
    expect(filterMap("zzzz")).toEqual([]);
  });
});
