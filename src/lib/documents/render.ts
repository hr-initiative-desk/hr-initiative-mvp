// One rendering of a document, shared by the preview, the print sheet and the .docx, so what a person approves is what downloads.
// Blank slots stay visible as [Label] and are marked, never filled with a guess.
import { documents as c } from "@/ui/copy/documents";
import { longDate, shown, type Fields } from "./fill";
import { headline, lineDue, type Report, type ReportLine } from "./report";
import { TEMPLATES, pieces, type DocType } from "./templates";

export type Run = { text: string } | { field: string; label: string; value: string; blank: boolean; from: string | null };
export type RBlock =
  | { kind: "title" | "meta" | "p" | "h" | "note" | "legal"; runs: Run[] }
  | { kind: "sign"; lines: string[] }
  | { kind: "table"; head: string[]; rows: string[][] }
  | { kind: "list"; items: string[] };

export type Doc = { type: DocType; fields: Fields; today: string; report?: Report | null };

const txt = (text: string): Run[] => [{ text }];

function runs(text: string, d: Doc): Run[] {
  const t = TEMPLATES[d.type];
  return pieces(text).flatMap((p): Run[] => {
    if ("text" in p) return [p];
    if (p.field === "today") return [{ text: longDate(d.today) }];
    const def = t.fields.find((f) => f.key === p.field);
    const f = d.fields[p.field];
    const value = shown(f);
    return [{ field: p.field, label: def?.label ?? p.field, value, blank: !value, from: value ? f?.from ?? null : null }];
  });
}

const reportLine = (l: ReportLine) => `${l.title}, ${l.project}, ${lineDue(l)}`;

export function render(d: Doc): RBlock[] {
  const t = TEMPLATES[d.type];
  const out: RBlock[] = [];
  if (t.legal) out.push({ kind: "legal", runs: txt(c.studio.legal) });
  const has = (k: string) => Boolean(d.fields[k]?.value.trim());
  for (const b of t.blocks) {
    if (b.kind === "p" && ((b.when && !has(b.when)) || (b.unless && has(b.unless)))) continue;
    out.push(b.kind === "sign" ? { kind: "sign", lines: b.lines } : { kind: b.kind, runs: runs(b.text, d) });
  }
  const r = d.report;
  if (d.type === "status_report" && r) {
    const n = c.report.n;
    out.push({ kind: "p", runs: txt(headline(r)) });
    out.push({ kind: "h", runs: txt(c.report.numbers) });
    out.push({ kind: "table", head: [n.open, n.inProgress, n.done, n.late, n.dueThisWeek, n.noOwner, n.waiting],
      rows: [[r.totals.open, r.totals.inProgress, r.totals.done, r.totals.late, r.totals.dueThisWeek, r.totals.noOwner, r.totals.waiting].map(String)] });
    if (r.projects.length) {
      const k = c.report.cols;
      out.push({ kind: "h", runs: txt(c.report.projects) });
      out.push({ kind: "table", head: [k.project, k.open, k.inProgress, k.done, k.late], rows: r.projects.map((p) => [p.project, String(p.open), String(p.inProgress), String(p.done), String(p.late)]) });
    }
    for (const [title, list] of [[c.report.late, r.late], [c.report.dueThisWeek, r.dueThisWeek], [c.report.noOwner, r.noOwner], [c.report.waiting, r.waiting]] as const) {
      out.push({ kind: "h", runs: txt(title) });
      out.push(list.length ? { kind: "list", items: list.map(reportLine) } : { kind: "p", runs: txt(c.report.none) });
    }
    if (r.held) out.push({ kind: "note", runs: txt(c.report.held(r.held)) });
    out.push({ kind: "note", runs: txt(c.report.footer) });
  }
  return out;
}

/** Plain text of a run list, blanks as [Label]. */
export const plain = (rs: Run[]) => rs.map((r) => ("text" in r ? r.text : r.blank ? c.studio.blank(r.label) : r.value)).join("");

/** A safe file name from the type and the first filled name or title. */
export function fileName(d: Doc, approved: boolean): string {
  const who = d.fields.candidate?.value || d.fields.policy?.value || "";
  const base = [TEMPLATES[d.type].name, who, d.today].filter(Boolean).join(" ").replace(/[^A-Za-z0-9 ]+/g, "").trim().replace(/\s+/g, "_");
  return `${base}${approved ? "" : "_DRAFT"}.docx`;
}
