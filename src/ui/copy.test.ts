import { describe, expect, it } from "vitest";
import { copy } from "./copy";

describe("copy", () => {
  it("names the app and the three regions", () => {
    expect(copy.appName).toBe("HR Initiative Desk");
    expect(copy.regions.paste.title).toBe("Paste notes");
    expect(copy.regions.review.title).toBe("Review proposals");
    expect(copy.regions.board.title).toBe("Board");
  });

  it("has no em or en dashes in any string", () => {
    const all = JSON.stringify(copy);
    const dashes = new RegExp("[" + String.fromCharCode(0x2013, 0x2014) + "]");
    expect(all).not.toMatch(dashes);
  });
});
