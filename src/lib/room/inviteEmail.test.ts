import { describe, expect, it } from "vitest";
import { buildInviteEmail, safeZone, whenText } from "./inviteEmail";

describe("room invite email", () => {
  const token = "a".repeat(43);
  it("escapes the sender's name and links only to the room and the off switch", () => {
    const m = buildInviteEmail({ fromName: "<b>Eve</b> & co", startsAt: null, site: "https://desk.example", token });
    expect(m.html).not.toContain("<b>Eve</b>");
    expect(m.html).toContain("&lt;b&gt;Eve&lt;/b&gt; &amp; co");
    const links = [...m.html.matchAll(/href="([^"]+)"/g)].map((x) => x[1]);
    expect(links).toEqual(["https://desk.example/room", `https://desk.example/api/room/unsubscribe?t=${token}`]);
    expect(m.subject).toBe("<b>Eve</b> & co invited you to the live room");
  });
  it("says the time in the sender's zone, and falls back to UTC", () => {
    expect(safeZone("Not/AZone")).toBe("UTC");
    expect(whenText(Date.UTC(2026, 11, 7, 15, 0), "America/New_York")).toMatch(/Monday, December 7.*10:00/);
    expect(whenText(null, "UTC")).toBeNull();
  });
});
