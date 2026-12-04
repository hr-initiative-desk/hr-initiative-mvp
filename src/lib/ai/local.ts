// Built-in reader for demos with no model key. Sentence heuristics only; output still passes the same schema and post-pass.
import type { Provider } from "./extract";
import type { ExtractionT, ItemT } from "@/lib/extraction/schema";

const COMMIT =
  /\b(will|I'll|we'll|can you|could you|needs? to|has to|have to|by (monday|tuesday|wednesday|thursday|friday|[A-Z][a-z]{2,8} \d{1,2}|the \d{1,2}(st|nd|rd|th)?))\b/i;
const DUE =
  /\b(by|on|before)\s+((monday|tuesday|wednesday|thursday|friday|saturday|sunday)|(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}|the\s+\d{1,2}(st|nd|rd|th)?)\b/i;
const OWNER =
  /^(?:[-*]\s*)?([A-Z][a-z]+)(?:\s+[A-Z][a-z]+)?\s*(?::|will|to|can|'ll)\b/;

function guessFunction(t: string): ItemT["hr_function"] {
  const s = t.toLowerCase();
  if (/payroll|deduction|paycheck|cutover/.test(s)) return "PY";
  if (/benefit|enrollment|401k|insurance|faq/.test(s)) return "TR";
  if (/laptop|start date|new hire|onboard|buddy/.test(s)) return "ON";
  if (/hire|recruit|candidate|interview|req\b/.test(s)) return "TA";
  if (/review|goal|training|learning/.test(s)) return "PD";
  if (/offboard|exit|last day/.test(s)) return "OFF";
  if (/survey|engagement|event/.test(s)) return "EX";
  return "OPS";
}

const MONTHS = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
];
const DAYS = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Resolve "by Dec 12" or "by Friday" against the meeting date (ISO). Unknown stays unresolved. */
export function resolveDue(
  raw: string,
  meetingDate: string | null,
): ItemT["due"] {
  const words = raw.toLowerCase().replace(/\./g, "").split(/\s+/).slice(1);
  const base = meetingDate ? new Date(`${meetingDate}T12:00:00Z`) : null;
  const mi = MONTHS.indexOf(words[0]?.slice(0, 3) ?? "");
  if (mi >= 0 && words[1]) {
    if (!base) return { date: null, raw, status: "relative_unresolved" };
    const d = new Date(
      Date.UTC(base.getUTCFullYear(), mi, Number(words[1]), 12),
    );
    if (d < base) d.setUTCFullYear(d.getUTCFullYear() + 1);
    return { date: iso(d), raw, status: "stated" };
  }
  const di = DAYS.indexOf(words[0] ?? "");
  if (di >= 0 && base) {
    const d = new Date(base);
    d.setUTCDate(d.getUTCDate() + ((di - base.getUTCDay() + 7) % 7 || 7));
    return { date: iso(d), raw, status: "relative_resolved" };
  }
  return { date: null, raw, status: "relative_unresolved" };
}

export function localExtract(
  notes: string,
  meetingDate: string | null = null,
): ExtractionT {
  const items: ItemT[] = [];
  for (const line of notes
    .split(/\n+/)
    .map((x) => x.trim())
    .filter(Boolean)) {
    const sentences = line
      .split(/(?<=[.!?])\s+/)
      .map((x) => x.trim())
      .filter((x) => x.length > 12);
    for (const s of sentences) {
      if (!COMMIT.test(s) || items.length >= 40) continue;
      const due = s.match(DUE);
      const owner = s.match(OWNER)?.[1] ?? null;
      items.push({
        temp_id: `i${items.length + 1}`,
        title: s.replace(/^[-*]\s*/, "").slice(0, 90),
        // The whole line is the quote, so context like "Marcus is on medical leave" reaches the sensitivity net.
        detail: null,
        source_quote: line.slice(0, 400),
        hr_function: guessFunction(line),
        owner: {
          name: owner,
          status: owner ? "stated" : "missing",
          evidence: owner,
        },
        due: due
          ? resolveDue(due[0], meetingDate)
          : { date: null, raw: null, status: "missing" },
        sensitivity: {
          level: "standard",
          categories: [],
          reason: "No sensitive topic found by the built-in reader.",
        },
        rasci: {
          responsible: owner,
          approve: null,
          consult: [],
          support: [],
          inform: [],
          basis: "inferred",
        },
      });
    }
  }
  return {
    schema_version: "1",
    meeting: { title: "Meeting notes", date_stated: null },
    items,
    warnings: items.length ? [] : ["No action items found"],
  };
}

export const localProvider: Provider = async (_system, user) => {
  const m = user.match(/<source[^>]*>\n?([\s\S]*?)\n?<\/source>\s*$/);
  const date = user.match(/^Meeting date: (\d{4}-\d{2}-\d{2})$/m)?.[1] ?? null;
  return { stop: "ok", output: localExtract(m ? m[1] : user, date) };
};
