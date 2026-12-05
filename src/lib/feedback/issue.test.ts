import { describe, expect, it } from "vitest";
import { buildIssueUrl } from "./issue";

describe("buildIssueUrl", () => {
  it("points at the repo's new-issue page with title, body and label", () => {
    const u = new URL(buildIssueUrl("bug", "  Brief   won't copy ", "Clicked Copy brief\nnothing happened"));
    expect(u.origin + u.pathname).toBe("https://github.com/hr-initiative-desk/hr-initiative-mvp/issues/new");
    expect(u.searchParams.get("title")).toBe("Bug: Brief won't copy");
    expect(u.searchParams.get("labels")).toBe("bug");
    expect(u.searchParams.get("body")).toContain("Clicked Copy brief\nnothing happened");
  });
  it("caps long input and encodes anything unsafe", () => {
    const u = new URL(buildIssueUrl("idea", "x".repeat(500), "<script>alert(1)</script>".repeat(200)));
    expect(u.searchParams.get("title")!.length).toBeLessThanOrEqual(126);
    expect(u.searchParams.get("body")!.length).toBeLessThan(2100);
    expect(u.href).not.toContain("<script>");
  });
});
