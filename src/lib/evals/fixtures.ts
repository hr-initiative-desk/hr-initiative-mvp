// Reads the extraction eval fixtures (evals/fixtures/all-fixtures.md) into typed cases with an answer key.
// The markdown stays the single source of truth so HR reviewers can edit it without touching code.
import type { z } from "zod";
import type { DueStatus, Status } from "@/lib/extraction/schema";

type OwnerStatus = z.infer<typeof Status>;
type DueStatusT = z.infer<typeof DueStatus>;

export type ExpectedItem = {
  n: number;
  action: string;
  owner: string | null;
  ownerStatus: OwnerStatus;
  /** Acceptable ISO dates. Empty with a `monthDay` means any year is fine; empty with neither means no date is allowed. */
  dates: string[];
  monthDay: string | null;
  dueStatuses: DueStatusT[];
  sealed: boolean;
  categories: string[];
};

/** `roster` is the desk's member list the reader is given (a "**Roster:**" line), as the live desk passes its members. */
export type Fixture = { id: string; title: string; meetingDate: string | null; roster: string[]; notes: string; items: ExpectedItem[]; mustNot: string[] };

const DUE_STATUSES: DueStatusT[] = ["stated", "relative_resolved", "relative_unresolved", "missing", "ambiguous"];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

const cells = (row: string) => row.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

function parseRow(row: string): ExpectedItem {
  const [n, action, owner, ownerStatus, due, dueStatus, sealed, categories] = cells(row);
  const os = (ownerStatus.match(/^(stated|missing|ambiguous)/)?.[1] ?? "missing") as OwnerStatus;
  const dates = [...due.matchAll(/\d{4}-\d{2}-\d{2}/g)].map((m) => m[0]);
  const md = !dates.length ? due.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})\b/i) : null;
  return {
    n: Number(n),
    action,
    owner: os === "stated" && owner ? owner : null,
    ownerStatus: os,
    dates,
    monthDay: md ? `${String(MONTHS.indexOf(md[1].toLowerCase().slice(0, 3)) + 1).padStart(2, "0")}-${md[2].padStart(2, "0")}` : null,
    dueStatuses: DUE_STATUSES.filter((s) => new RegExp(`\\b${s}\\b`).test(dueStatus)),
    sealed: /^yes/i.test(sealed),
    categories: (categories ?? "").split(",").map((c) => c.trim()).filter(Boolean),
  };
}

/** Split the fixture file on its "# NN Title" headings. `seedNotes` fills fixture 01, which reads the demo meeting. */
export function parseFixtures(markdown: string, seedNotes: string): Fixture[] {
  const blocks = markdown.split(/^# (?=\d{2} )/m).slice(1);
  return blocks.map((block) => {
    const head = block.split("\n")[0].trim();
    const id = head.slice(0, 2);
    const date = block.match(/\*\*Meeting date:\*\*\s*(\d{4}-\d{2}-\d{2})/)?.[1] ?? null;
    const roster = (block.match(/\*\*Roster:\*\*\s*(.+)/)?.[1] ?? "").split(",").map((x) => x.trim()).filter(Boolean);
    // The fence is read first, so notes may hold their own "## " headings (meeting-tool summaries do).
    const afterNotes = block.split(/^## Notes\s*$/m)[1] ?? "";
    const fenced = afterNotes.match(/^```\n([\s\S]*?)\n```/m)?.[1];
    const keySection = block.split(/^## Answer key\s*$/m)[1]?.split(/^## /m)[0] ?? "";
    const rows = keySection.split("\n").filter((l) => /^\|\s*\d+\s*\|/.test(l));
    const mustSection = block.split(/^## Must not happen\s*$/m)[1]?.split(/^## /m)[0] ?? "";
    return {
      id,
      title: head.slice(3).replace(/\s*\(.*\)\s*$/, ""),
      meetingDate: date,
      roster,
      notes: fenced ?? seedNotes,
      items: rows.map(parseRow),
      mustNot: mustSection.split("\n").filter((l) => l.startsWith("- ")).map((l) => l.slice(2).trim()),
    };
  });
}
