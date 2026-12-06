import { describe, it, expect } from "vitest";
import type { Item } from "@/lib/data/types";
import { buildBriefEmail, cleanEmail, esc, isDue, localNow, localParts, nextMonday, shareableForEmail } from "./email";

const base: Item = { id: "1", workspaceId: "w", createdBy: "u", proposalId: null, title: "Post the benefits FAQ", detail: null, status: "open", ownerName: "Ana Ortiz", dueDate: "2026-12-08", hrFunction: "Benefits", sealed: false, sourceQuote: "Ana posts the FAQ Tuesday", project: null };
const it_ = (o: Partial<Item>): Item => ({ ...base, ...o });
const now = new Date("2026-12-07T12:00:00Z");
const mail = (items: Item[], unsub: string | null = "https://desk.example/api/brief/unsubscribe?t=abc") => buildBriefEmail({ items, now, deskName: "People team", deskUrl: "https://desk.example/", unsubscribeUrl: unsub });

describe("E1 shared and unflagged only", () => {
  it("drops sealed (and anything not explicitly unsealed) and holds flagged cards without naming them", () => {
    const items = [
      base,
      it_({ id: "2", title: "SEALED one", sealed: true }),
      it_({ id: "3", title: "UNKNOWN seal", sealed: undefined as unknown as boolean }),
      it_({ id: "4", title: "Cover for Sam", sourceQuote: "Sam is out on medical leave" }),
      it_({ id: "5", title: "Plan", ownerName: "Ben", project: "FMLA paperwork" }),
    ];
    expect(shareableForEmail(items)).toMatchObject({ held: 2 });
    const e = mail(items);
    expect(e.count).toBe(1);
    expect(e.held).toBe(2);
    for (const s of [e.html, e.text, e.subject]) expect(s).not.toMatch(/SEALED|UNKNOWN|Cover for Sam|medical|FMLA/);
    expect(e.text).toContain("2 shareable cards were left out");
  });
});

describe("E2 and E3 content", () => {
  it("uses the card's own words and escapes everything", () => {
    const e = mail([it_({ title: `<script>alert(1)</script> & "go"`, sourceQuote: `<img src=x onerror=alert(1)>`, ownerName: "O'Neil" })]);
    expect(e.html).not.toMatch(/<script|<img|onerror=alert\(1\)>/);
    expect(e.html).toContain("&lt;script&gt;");
    expect(e.html).toContain("O&#39;Neil");
    expect(e.text).toContain(`<script>alert(1)</script> & "go"`); // plain text is not HTML
  });
  it("has no links except the desk and unsubscribe, and no images or scripts", () => {
    const e = mail([base]);
    const hrefs = [...e.html.matchAll(/href="([^"]+)"/g)].map((x) => x[1]);
    expect(hrefs.sort()).toEqual(["https://desk.example/", "https://desk.example/api/brief/unsubscribe?t=abc"]);
    expect(e.html).not.toMatch(/<img|<script|<form|<iframe/i);
    expect(mail([base], null).html).not.toContain("unsubscribe?t=");
  });
  it("says so when there is nothing to share, and never ranks people", () => {
    const e = mail([]);
    expect(e.text).toContain("Nothing shareable");
    expect(mail([base]).html + mail([base]).text).not.toMatch(/\b(rank|score|rating|top performer|worst)\b/i);
    expect(e.subject).toBe("The Monday brief for People team, Monday, December 7");
  });
  it("is deterministic", () => { expect(mail([base]).html).toBe(mail([base]).html); });
});

describe("E4 schedule", () => {
  it("reads the owner's local day and hour, with an offset fallback for unknown zones", () => {
    expect(localParts(new Date("2026-12-07T13:05:00Z"), "America/New_York", -300)).toEqual({ ymd: "2026-12-07", weekday: 1, hour: 8 });
    expect(localParts(new Date("2026-12-07T13:05:00Z"), "Asia/Tokyo", 540)).toEqual({ ymd: "2026-12-07", weekday: 1, hour: 22 });
    expect(localParts(new Date("2026-12-07T13:05:00Z"), "Not/AZone", -300)).toEqual({ ymd: "2026-12-07", weekday: 1, hour: 8 });
    expect(localNow({ ymd: "2026-12-07", weekday: 1, hour: 8 }).toISOString()).toBe("2026-12-07T12:00:00.000Z");
  });
  it("is due Monday 8 to 11, once per Monday", () => {
    const at = (hour: number, weekday = 1) => ({ ymd: "2026-12-07", weekday, hour });
    expect(isDue(at(7), null)).toBe(false);
    expect(isDue(at(8), null)).toBe(true);
    expect(isDue(at(11), null)).toBe(true);
    expect(isDue(at(12), null)).toBe(false);
    expect(isDue(at(8), "2026-12-07")).toBe(false);
    expect(isDue(at(8), "2026-11-30")).toBe(true);
    expect(isDue(at(9, 2), null)).toBe(false);
  });
  it("names the next Monday", () => {
    expect(nextMonday({ ymd: "2026-12-05", weekday: 6, hour: 17 }, null)).toBe("2026-12-07");
    expect(nextMonday({ ymd: "2026-12-07", weekday: 1, hour: 7 }, null)).toBe("2026-12-07");
    expect(nextMonday({ ymd: "2026-12-07", weekday: 1, hour: 9 }, "2026-12-07")).toBe("2026-12-14");
    expect(nextMonday({ ymd: "2026-12-07", weekday: 1, hour: 15 }, null)).toBe("2026-12-14");
  });
});

describe("addresses", () => {
  it("accepts one plain address and refuses lists and header tricks", () => {
    expect(cleanEmail(" A@B.co ")).toBe("a@b.co");
    for (const s of ["a@b", "a@b.com,c@d.com", "a@b.com\r\nBcc: x@y.com", "<a@b.com>", "a@-b.com", "", "a@b..com"]) expect(cleanEmail(s)).toBeNull();
    expect(esc(`<&>"'`)).toBe("&lt;&amp;&gt;&quot;&#39;");
  });
});
