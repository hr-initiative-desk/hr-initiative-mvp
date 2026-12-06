// R-Tier 2. The live demo files in docs/demo: the transcript Mo imports on stage, the script read aloud for Granola or Tactiq, and the
// three lines pasted into Claude over MCP. They are read here with the built-in reader (no model key needed), so a change to the
// reader or the net that would spoil the demo shows up as a red test, not as a surprise on stage.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { importText, refuse } from "@/lib/import/transcript";
import { runExtraction } from "@/lib/ai/extract";
import { localProvider } from "@/lib/ai/local";
import { suggestDocs } from "@/lib/documents/suggest";
import { hrFit } from "@/lib/connectors/hrFit";
import { scanSensitivity } from "@/lib/sensitivity";
import type { Proposal } from "@/lib/extraction/postpass";
import { TOOL_NAMES } from "@/lib/mcp/server";
import { parseWorkflows } from "@/lib/mcp/workflows";
import { DEMO_PEOPLE } from "./script";

const ROSTER = DEMO_PEOPLE.map((p) => p.name);
const TRANSCRIPT = "2026-12-04 People ops weekly sync.md";
const read = (f: string) => readFileSync(`docs/demo/${f}`, "utf8");
/** The first fenced block in a doc, or "" (which the tests treat as a failure). */
const fenced = (s: string) => s.match(/^```[a-z]*\r?\n([\s\S]*?)^```$/m)?.[1]?.trim() ?? "";
const docsOf = (p: Proposal) => suggestDocs({ title: p.title, detail: p.detail, sourceQuote: p.source_quote, project: null });
const row = (p: Proposal) => [p.title, p.owner.name, p.due.date, p.sensitivity.level];

async function readNotes(notes: string, meetingDate: string | null, roster: string[]) {
  const r = await runExtraction({ notes, meetingDate, knownPeople: roster }, localProvider, "built-in reader");
  if (!r.ok) throw new Error(r.message);
  return r.proposals;
}

describe("demo transcript file", () => {
  const imported = importText(TRANSCRIPT, read(TRANSCRIPT));

  it("imports as an HR meeting with its date, and is a file type the importer takes", () => {
    expect(refuse(TRANSCRIPT, Buffer.byteLength(read(TRANSCRIPT)))).toBeNull();
    expect(imported).toMatchObject({ title: "People ops weekly sync", date: "2026-12-04", source: "text", cut: false });
    expect(hrFit(imported.title).fit).toBe("hr");
  });

  it("never reads as a review meeting (no performance words anywhere)", () => {
    expect(scanSensitivity(imported.notes).categories).not.toContain("performance");
  });

  for (const roster of [ROSTER, []]) {
    it(`reads into seven clean proposals ${roster.length ? "on the demo desk" : "with no roster"}`, async () => {
      const ps = await readNotes(imported.notes, imported.date, roster);
      expect(ps.map(row)).toEqual([
        ["Write the first week SOP for new hires", "Jordan Kim", "2026-12-15", "standard"],
        ["Confirm the start dates with Ravi Patel", "Elena Park", "2026-12-09", "standard"],
        ["Book a room for the January orientation day", null, null, "standard"],
        ["Draft the inclement weather policy", "Dana Reyes", "2026-12-11", "standard"],
        ["Update the contractor confidentiality agreement", "Elena Park", "2026-12-10", "standard"],
        ["Send the holiday office hours reminder to all managers", "Dana Reyes", "2026-12-09", "standard"],
        ["Route his accommodation request to Maya Chen", "Sam Okafor", "2026-12-10", "sealed"],
      ]);
      // Documents only where the work is a real document; the reminder is a message.
      expect(ps.map(docsOf)).toEqual([["sop", "checklist"], [], [], ["policy"], ["agreement"], [], []]);
      expect(ps[6].sensitivity.categories).toContain("medical");
    });
  }
});

describe("live meeting script", () => {
  const doc = read("LIVE_MEETING_SCRIPT.md");
  // Reading numbers ("01. ") and stage directions ("[short pause]") are for the readers, never spoken.
  const lines = fenced(doc).replace(/^\d+\.\s+/gm, "").replace(/\[[^\]]*\]\s*/g, "");
  const TEAM = ["Mohales Deis", "Fakhruddin Akbari", "Ricky Garrard"];

  it("uses a title the connector auto reads", () => {
    const title = doc.match(/\*\*Meeting title, exactly:\*\* `([^`]+)`/)?.[1];
    expect(title).toBe("People ops sync: January onboarding");
    expect(hrFit(title).fit).toBe("hr");
  });

  it("numbers every reading line in order", () => {
    const nums = [...fenced(doc).matchAll(/^(\d+)\. /gm)].map((m) => Number(m[1]));
    expect(nums.length).toBeGreaterThan(20);
    expect(nums).toEqual(nums.map((_, i) => i + 1));
  });

  it("is long enough for Tactiq (over 2 minutes read aloud) and short enough for the slot", () => {
    const words = lines.replace(/^[A-Z][a-z]+ [A-Z][a-z]+:\s*/gm, "").split(/\s+/).length;
    // The desk skips Tactiq meetings under 2 minutes; 360 words is about 2.4 minutes at 150 words a minute.
    expect(words).toBeGreaterThan(360);
    expect(words).toBeLessThan(450);
  });

  it("says each title once, in the introduction, never in a task line", () => {
    const titled = lines.split("\n").filter((l) => /Compensation|Employee Experience|HR and People|Head of|Director of/.test(l));
    expect(titled).toHaveLength(1);
  });

  it("reads as a transcript into exactly the proposals the doc promises, with the private one sealed", async () => {
    expect(lines).not.toBe("");
    const ps = await readNotes(importText("live.txt", lines).notes, "2026-12-07", TEAM);
    expect(ps.map(row)).toEqual([
      ["Update the new hire welcome checklist", "Fakhruddin Akbari", "2026-12-14", "standard"],
      ["Ask Ravi Patel for five laptop setups", "Fakhruddin Akbari", "2026-12-11", "standard"],
      ["Draft the remote work stipend policy", "Ricky Garrard", "2026-12-16", "standard"],
      ["Send the January start reminder to all hiring managers", "Mohales Deis", "2026-12-09", "standard"],
      ["Run the benefits overview session in the first week", null, null, "standard"],
      ["Update the offer letter template", "Ricky Garrard", "2026-12-11", "standard"],
      ["Handle Theo's leave of absence request", "Mohales Deis", "2026-12-10", "sealed"],
    ]);
    expect(ps[1].due.status).toBe("relative_resolved");
    expect(ps[6].sensitivity.categories).toContain("leave");
    expect(ps.map(docsOf)).toEqual([["checklist"], [], ["policy"], [], [], ["offer_letter"], []]);
  });
});

describe("MCP sheet: the three lines pasted into Claude", () => {
  const sheet = read("MCP_DEMO_SHEET.md");
  const three = fenced(sheet);

  it("propose two shared cards and one sealed one", async () => {
    expect(three.split("\n")).toHaveLength(3);
    const ps = await readNotes(three, "2026-12-06", ROSTER);
    expect(ps.map(row)).toEqual([
      ["Send the January orientation agenda to the five new hires", "Jordan Kim", "2026-12-11", "standard"],
      ["Update the benefits FAQ with the 2027 deductibles", "Dana Reyes", "2026-12-15", "standard"],
      // The sealed title is never shown back over MCP, so only its owner, date and seal matter here.
      expect.arrayContaining(["Sam Okafor", "2026-12-10", "sealed"]),
    ]);
  });

  it("on a signed-in desk whose members are not the demo team, the built-in reader blanks owners but keeps the seal", async () => {
    const ps = await readNotes(three, "2026-12-06", ["Mo Test"]);
    expect(ps.map((p) => [p.owner.name, p.sensitivity.level])).toEqual([[null, "standard"], [null, "standard"], [null, "sealed"]]);
  });

  it("names only tools and workflows the desk really serves, and covers all of them", () => {
    const flows = parseWorkflows(readFileSync("prompts/mcp-workflows.md", "utf8")).list.map((w) => w.name);
    const real = new Set<string>([...TOOL_NAMES, ...flows]);
    const PARAMS = new Set(["dry_run"]); // tool arguments the sheet mentions, not tools
    const named = new Set([...sheet.matchAll(/`([a-z]+(?:_[a-z]+)*)`/g)].map((m) => m[1]).filter((n) => n.includes("_") && !PARAMS.has(n)));
    for (const n of named) expect(real.has(n), n).toBe(true);
    for (const n of real) expect(named.has(n), `${n} missing from the sheet`).toBe(true);
  });
});
