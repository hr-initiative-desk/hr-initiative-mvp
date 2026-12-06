// What a person keeps in this browser, per desk: their document drafts and approvals, and the company name they typed once.
// Only documents drafted from shareable cards are kept; parsing drops anything malformed instead of showing it.
import type { Fields, Origin } from "./fill";
import type { Report, ReportLine } from "./report";
import { topicOf } from "./topics";
import { DOC_TYPES, SOURCE_KEYS, TEMPLATES, type DocType } from "./templates";

export type DocStatus = "draft" | "approved";
export type DocRecord = {
  id: string; type: DocType; cardId: string | null; cardTitle: string | null;
  fields: Fields; status: DocStatus; createdAt: string; approvedAt: string | null;
  by: "claude" | "openai" | "local" | "board"; dropped: number; today: string;
  report?: Report | null;
  /** The topic pack the document was drafted with (./topics.ts), so it renders the same every time. */
  topic?: string | null;
};
export type Kept = { docs: DocRecord[]; company: string };
export const KEEP_DOCS = 30;
export const EMPTY: Kept = { docs: [], company: "" };
export const storeKey = (scope: string) => `hrid-docs-v1:${scope}`;

const ORIGINS = new Set<string>([...SOURCE_KEYS, "you"]);
const str = (v: unknown, n = 400) => (typeof v === "string" ? v.slice(0, n) : "");

function fieldsOf(type: DocType, v: unknown): Fields {
  const o = v && typeof v === "object" ? (v as Record<string, { value?: unknown; from?: unknown }>) : {};
  return Object.fromEntries(TEMPLATES[type].fields.map((f) => {
    const x = o[f.key];
    const value = str(x?.value, 2000);
    const from = (typeof x?.from === "string" && ORIGINS.has(x.from) ? x.from : null) as Origin;
    // A value with no known origin is dropped, never relabelled as a person's own words.
    // A person-only field (pay, the company, the other party) can only hold a person's words, whatever the stored origin says.
    if (!f.from.length && from !== "you") return [f.key, { value: "", from: null }];
    return [f.key, from && value ? { value, from } : { value: "", from: null }];
  }));
}

const num = (v: unknown) => typeof v === "number" && Number.isFinite(v) && v >= 0;
const lineOk = (l: unknown) => !!l && typeof l === "object" && typeof (l as ReportLine).id === "string" && typeof (l as ReportLine).title === "string" && typeof (l as ReportLine).project === "string";
/** A stored report is kept only if it has the shape the renderer reads; anything else is dropped. */
export function reportOf(v: unknown): Report | null {
  if (!v || typeof v !== "object") return null;
  const r = v as Report;
  const t = r.totals as Record<string, unknown> | undefined;
  if (typeof r.today !== "string" || !t || !["open", "inProgress", "done", "late", "dueThisWeek", "noOwner", "waiting"].every((k) => num(t[k])) || !num(r.held)) return null;
  if (!Array.isArray(r.projects) || !r.projects.every((p) => p && typeof p.project === "string" && num(p.open) && num(p.inProgress) && num(p.done) && num(p.late))) return null;
  if (![r.late, r.dueThisWeek, r.noOwner, r.waiting].every((a) => Array.isArray(a) && a.every(lineOk))) return null;
  return r;
}

export function parseKept(raw: string | null): Kept {
  try {
    const v = JSON.parse(raw ?? "null");
    if (!v || typeof v !== "object") return EMPTY;
    const docs: DocRecord[] = [];
    for (const d of Array.isArray(v.docs) ? v.docs : []) {
      if (!d || typeof d !== "object" || typeof d.id !== "string" || !DOC_TYPES.includes(d.type)) continue;
      docs.push({
        id: d.id, type: d.type, cardId: typeof d.cardId === "string" ? d.cardId : null, cardTitle: typeof d.cardTitle === "string" ? str(d.cardTitle, 300) : null,
        fields: fieldsOf(d.type, d.fields), status: d.status === "approved" ? "approved" : "draft",
        createdAt: str(d.createdAt, 40), approvedAt: typeof d.approvedAt === "string" ? d.approvedAt : null,
        by: ["claude", "openai", "local", "board"].includes(d.by) ? d.by : "local", dropped: typeof d.dropped === "number" ? d.dropped : 0,
        today: /^\d{4}-\d{2}-\d{2}$/.test(d.today) ? d.today : str(d.createdAt, 10), report: d.type === "status_report" ? reportOf(d.report) : null,
        topic: typeof d.topic === "string" && topicOf(d.topic) ? d.topic : null,
      });
    }
    return { docs: docs.slice(0, KEEP_DOCS), company: str(v.company, 120) };
  } catch { return EMPTY; }
}

/** Newest first, capped; replacing a record keeps its place. */
export function upsert(k: Kept, d: DocRecord): Kept {
  const at = k.docs.findIndex((x) => x.id === d.id);
  const docs = at >= 0 ? k.docs.map((x) => (x.id === d.id ? d : x)) : [d, ...k.docs];
  return { ...k, docs: docs.slice(0, KEEP_DOCS) };
}

/** Documents tied to cards the viewer can no longer read (sealed since, or gone) are hidden, never shown. */
export const visible = (k: Kept, readable: ReadonlySet<string>) => k.docs.filter((d) => d.cardId === null || readable.has(d.cardId));

/** A stored report shows only lines for cards still readable and unflagged now; a card sealed since drops out of the saved report. */
export function scrubReport(r: Report, readable: ReadonlySet<string>): Report {
  const keep = (ls: ReportLine[]) => ls.filter((l) => readable.has(l.id));
  return { ...r, late: keep(r.late), dueThisWeek: keep(r.dueThisWeek), noOwner: keep(r.noOwner), waiting: keep(r.waiting) };
}
