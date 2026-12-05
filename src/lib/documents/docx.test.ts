// The .docx carries exactly what the preview shows: filled values, blanks as [Label], the legal note, and DRAFT only on a draft.
import { describe, expect, it } from "vitest";
import { unzipSync, strFromU8 } from "fflate";
import { toDocx } from "./docx";
import { render } from "./render";
import { localFill, sourcesOf, typed } from "./fill";

const src = sourcesOf({ id: "c", title: "Send the offer to Nina Alvarez", detail: null, ownerName: "Elena Park", dueDate: "2026-12-11", sealed: false, project: null,
  sourceQuote: "Elena will send the offer to Nina Alvarez for the Support Specialist role, starting January 12, reporting to Jordan Kim." });

async function text(blob: Blob) {
  const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  const xml = (name: string) => (files[name] ? strFromU8(files[name]).replace(/<[^>]+>/g, "") : "");
  return { body: xml("word/document.xml"), header: Object.keys(files).filter((n) => /word\/header\d*\.xml/.test(n)).map(xml).join(" ") };
}

describe("toDocx", () => {
  it("writes values, visible blanks, the legal note and a DRAFT header on a draft", async () => {
    const fields = typed(localFill("offer_letter", src), "pay", "$28 an hour");
    const t = await text(await toDocx(render({ type: "offer_letter", fields, today: "2026-12-05" }), { draft: true, title: "Offer" }));
    expect(t.body).toContain("Nina Alvarez");
    expect(t.body).toContain("$28 an hour");
    expect(t.body).toContain("[Company name]");
    expect(t.body).toContain("Not legal advice");
    expect(t.header).toContain("DRAFT");
  });
  it("has no DRAFT mark once approved", async () => {
    const t = await text(await toDocx(render({ type: "policy_ack", fields: localFill("policy_ack", src), today: "2026-12-05" }), { draft: false, title: "Policy" }));
    expect(t.header).not.toContain("DRAFT");
    expect(t.body).toContain("[Policy name]");
  });
});
