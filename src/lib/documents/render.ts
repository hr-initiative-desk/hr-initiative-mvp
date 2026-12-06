// One rendering of a document, shared by the preview, the print sheet and the .docx, so what a person approves is what downloads.
// Blank slots stay visible as [Label] and are marked, never filled with a guess.
import { documents as c } from "@/ui/copy/documents";
import { longDate, shown, type Fields } from "./fill";
import { headline, lineDue, type Report, type ReportLine } from "./report";
import { TEMPLATES, pieces, type Block, type DocType } from "./templates";
import { topicOf } from "./topics";

export type Run = { text: string } | { field: string; label: string; value: string; blank: boolean; from: string | null };
export type RBlock =
  | { kind: "title" | "subtitle" | "meta" | "p" | "h" | "note" | "legal"; runs: Run[]; num?: string; lead?: string }
  | { kind: "facts"; rows: { label: string; runs: Run[] }[] }
  | { kind: "grid"; head: string[]; rows: Run[][][] }
  | { kind: "items"; ordered: boolean; check: boolean; items: Run[][] }
  | { kind: "notice"; title: string; runs: Run[] }
  | { kind: "qa"; q: Run[]; a: Run[] }
  | { kind: "break" }
  | { kind: "rule"; count: number }
  | { kind: "sign"; lines: string[] }
  | { kind: "sign2"; cols: { head: string; lines: string[] }[] }
  | { kind: "table"; head: string[]; rows: string[][] }
  | { kind: "list"; items: string[] };

export type Doc = { type: DocType; fields: Fields; today: string; report?: Report | null; topic?: string | null };

const txt = (text: string): Run[] => [{ text }];

function runs(text: string, d: Doc, depth = 0): Run[] {
  const t = TEMPLATES[d.type];
  return pieces(text).flatMap((p): Run[] => {
    if ("text" in p) return [p];
    if (p.field === "today") return [{ text: longDate(d.today) }];
    // {{@name}}: words the topic pack sets, else the template's default, which may itself hold a slot.
    if (p.field.startsWith("@")) {
      const k = p.field.slice(1);
      const v = topicOf(d.topic)?.vars?.[k] ?? t.vars?.[k] ?? "";
      return depth < 2 ? runs(v, d, depth + 1) : [{ text: v }];
    }
    const def = t.fields.find((f) => f.key === p.field);
    const f = d.fields[p.field];
    const value = shown(f);
    return [{ field: p.field, label: def?.label ?? p.field, value, blank: !value, from: value ? f?.from ?? null : null }];
  });
}

/** The blocks a template prints for this document: topic sections swapped in, conditions applied. */
function expand(d: Doc): Block[] {
  const t = TEMPLATES[d.type];
  const topic = topicOf(d.topic);
  const use = topic && topic.docs.includes(d.type) ? topic : null;
  return t.blocks.flatMap((b) => (b.kind === "topic" ? (use?.slots[b.slot] ?? t.generic?.[b.slot] ?? []) : [b]));
}

const reportLine = (l: ReportLine) => `${l.title}, ${l.project}, ${lineDue(l)}`;

export function render(d: Doc): RBlock[] {
  const t = TEMPLATES[d.type];
  const out: RBlock[] = [];
  if (t.legal) out.push({ kind: "legal", runs: txt(c.studio.legal) });
  const has = (k: string) => Boolean(d.fields[k]?.value.trim());
  const skip = (b: { when?: string; unless?: string }) => Boolean((b.when && !has(b.when)) || (b.unless && has(b.unless)));
  let sec = 0, clause = 0;
  for (const b of expand(d)) {
    if (b.kind === "topic") continue;
    if (b.kind !== "break" && b.kind !== "sign" && b.kind !== "sign2" && b.kind !== "lines" && b.kind !== "rule" && skip(b)) continue;
    switch (b.kind) {
      case "h": {
        if (b.num) { sec++; clause = 0; out.push({ kind: "h", runs: runs(b.text, d), num: `${sec}.` }); }
        else { sec = 0; out.push({ kind: "h", runs: runs(b.text, d) }); }
        break;
      }
      case "p": {
        if (b.lead && sec) { clause++; out.push({ kind: "p", runs: runs(b.text, d), lead: b.lead, num: `${sec}.${clause}` }); }
        else out.push({ kind: "p", runs: runs(b.text, d), lead: b.lead });
        break;
      }
      case "title": case "subtitle": case "meta": case "note": out.push({ kind: b.kind, runs: runs(b.text, d) }); break;
      case "ul": out.push({ kind: "items", ordered: Boolean(b.ordered), check: false, items: b.items.map((x) => runs(x, d)) }); break;
      case "checks": out.push({ kind: "items", ordered: false, check: true, items: b.items.map((x) => runs(x, d)) }); break;
      case "lines": {
        const f = d.fields[b.field];
        const def = t.fields.find((x) => x.key === b.field);
        const lines = (f?.value ?? "").split(/\n+/).map((x) => x.replace(/^\s*(?:\d+[.)]|[-*\u2022])\s*/, "").trim()).filter(Boolean);
        const from = f?.from ?? null;
        out.push({ kind: "items", ordered: !b.check, check: Boolean(b.check), items: lines.length
          ? lines.map((x) => [{ field: b.field, label: def?.label ?? b.field, value: x, blank: false, from }])
          : [[{ field: b.field, label: def?.label ?? b.field, value: "", blank: true, from: null }]] });
        break;
      }
      case "facts": out.push({ kind: "facts", rows: b.rows.filter((r) => !skip(r)).map((r) => ({ label: r.label, runs: runs(r.text, d) })) }); break;
      case "grid": out.push({ kind: "grid", head: b.head, rows: b.rows.map((r) => r.map((x) => runs(x, d))) }); break;
      case "notice": out.push({ kind: "notice", title: b.title, runs: runs(b.text, d) }); break;
      case "qa": out.push({ kind: "qa", q: runs(b.q, d), a: runs(b.a, d) }); break;
      case "break": out.push({ kind: "break" }); break;
      case "rule": out.push({ kind: "rule", count: b.count }); break;
      case "sign": out.push({ kind: "sign", lines: b.lines }); break;
      case "sign2": out.push({ kind: "sign2", cols: b.cols }); break;
    }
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

/** Every word on the page, for the page estimate and for tests. */
export function textOf(b: RBlock): string {
  switch (b.kind) {
    case "facts": return b.rows.map((r) => `${r.label} ${plain(r.runs)}`).join("\n");
    case "grid": return [b.head.join(" "), ...b.rows.map((r) => r.map(plain).join(" "))].join("\n");
    case "items": return b.items.map(plain).join("\n");
    case "notice": return `${b.title} ${plain(b.runs)}`;
    case "qa": return `${plain(b.q)}\n${plain(b.a)}`;
    case "sign": return b.lines.join("\n");
    case "sign2": return b.cols.map((c) => [c.head, ...c.lines].join("\n")).join("\n");
    case "table": return [b.head.join(" "), ...b.rows.map((r) => r.join(" "))].join("\n");
    case "list": return b.items.join("\n");
    case "break": case "rule": return "";
    default: return `${b.lead ?? ""} ${plain(b.runs)}`;
  }
}
/** Letter pages, roughly: words per page at the print size, tables and signature blocks counted as the room they take, and a
 *  new page at every break. Shown as "About N pages"; the .docx paginates for real. */
export function pageCount(blocks: RBlock[]): number {
  let pages = 0, room = 0;
  const PAGE = 520;
  for (const b of blocks) {
    if (b.kind === "break") { pages += Math.max(1, Math.ceil(room / PAGE)); room = 0; continue; }
    const words = textOf(b).split(/\s+/).filter(Boolean).length;
    const extra = b.kind === "grid" ? b.rows.length * 14 : b.kind === "facts" ? b.rows.length * 10 : b.kind === "sign2" ? 90 : b.kind === "sign" ? b.lines.length * 18 : b.kind === "h" ? 18 : b.kind === "items" ? b.items.length * 6 : b.kind === "rule" ? b.count * 14 : 8;
    room += words + extra;
  }
  return pages + Math.max(1, Math.ceil(room / PAGE));
}

/** A safe file name from the type and the first filled name or title. */
export function fileName(d: Doc, approved: boolean): string {
  const f = d.fields;
  const who = f.candidate?.value || f.policy?.value || f.process?.value || f.work?.value || f.faq?.value || f.list?.value || f.section?.value || "";
  const base = [TEMPLATES[d.type].name, who, d.today].filter(Boolean).join(" ").replace(/[^A-Za-z0-9 ]+/g, "").trim().replace(/\s+/g, "_");
  return `${base}${approved ? "" : "_DRAFT"}.docx`;
}
