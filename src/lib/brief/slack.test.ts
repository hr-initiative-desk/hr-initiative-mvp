import { describe, it, expect } from "vitest";
import type { Item } from "@/lib/data/types";
import { buildBriefSlack, cleanLabel, cleanWebhook, mrk } from "./slack";

// A made-up webhook, assembled at run time so secret scanners do not mistake it for a real one.
const FAKE = ["https://hooks.slack", ".com/services/", "T0ABCDEF1/", "B0ABCDEF2/", "abcdefghij", "klmnopqrstuvwx"].join("");
const base: Item = { id: "1", workspaceId: "w", createdBy: "u", proposalId: null, title: "Post the benefits FAQ", detail: null, status: "open", ownerName: "Ana Ortiz", dueDate: "2026-12-08", hrFunction: "Benefits", sealed: false, sourceQuote: "Ana posts the FAQ Tuesday", project: null };
const now = new Date("2026-12-07T12:00:00Z");
const post = (items: Item[]) => buildBriefSlack({ items, now, deskName: "People <team>", deskUrl: "https://desk.example/" });

describe("S1 to S3", () => {
  it("drops sealed, holds flagged, never names them", () => {
    const p = post([base, { ...base, id: "2", title: "SEALED", sealed: true }, { ...base, id: "3", title: "Cover", sourceQuote: "out on medical leave" }]);
    const all = JSON.stringify(p);
    expect(p.count).toBe(1);
    expect(p.held).toBe(1);
    expect(all).not.toMatch(/SEALED|medical/);
  });
  it("escapes mentions, links and the desk name", () => {
    const p = post([{ ...base, title: "<!channel> <@U123> <https://evil.example|click> & go", ownerName: "<!here>" }]);
    const all = JSON.stringify(p.blocks);
    expect(all).not.toMatch(/<!channel>|<@U123>|<https:\/\/evil|<!here>|People <team>/);
    expect(all).toContain("&lt;!channel&gt;");
    // The only URL in the message is the desk button.
    expect([...all.matchAll(/"url":"([^"]+)"/g)].map((x) => x[1])).toEqual(["https://desk.example/"]);
    expect(mrk("a<b>&")).toBe("a&lt;b&gt;&amp;");
    // The notification text is escaped too.
    expect(buildBriefSlack({ items: [base], now, deskName: "<!channel> desk", deskUrl: "https://desk.example/" }).text).not.toContain("<!channel>");
    // Long text is cut at whole lines, under Slack's limit.
    const long = post([{ ...base, sourceQuote: "x ".repeat(5000) }]);
    for (const b of long.blocks as { text?: { text: string } }[]) expect((b.text?.text ?? "").length).toBeLessThan(3000);
  });
  it("says so when empty, and never ranks", () => {
    expect(JSON.stringify(post([]).blocks)).toContain("Nothing shareable");
    expect(JSON.stringify(post([base]))).not.toMatch(/\b(rank(ed|ing)?|score|rating)\b(?! or rates)/i);
  });
  it("accepts only Slack incoming webhooks", () => {
    expect(cleanWebhook(` ${FAKE} `)).toBe(FAKE);
    for (const u of ["https://hooks.slack.com/services/x", FAKE.replace("slack.com", "slack.com.evil.io"), `${FAKE}?x=1`]) expect(cleanWebhook(u)).toBeNull();
    expect(cleanLabel(" #people​<>& ")).toBe("#people");
    expect(cleanLabel("  ")).toBeNull();
  });
});
