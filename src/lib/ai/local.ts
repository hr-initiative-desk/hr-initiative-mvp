// Built-in reader for demos with no model key. Sentence heuristics only; output still passes the same schema and post-pass.
import type { Provider } from "./extract";
import type { ExtractionT, ItemT } from "@/lib/extraction/schema";

const COMMIT = /\b(will|I'll|we'll|can you|could you|needs? to|has to|have to|by (monday|tuesday|wednesday|thursday|friday|[A-Z][a-z]{2,8} \d{1,2}|the \d{1,2}(st|nd|rd|th)?))\b/i;
const DUE = /\b(by|on|before)\s+((monday|tuesday|wednesday|thursday|friday|saturday|sunday)|(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}|the\s+\d{1,2}(st|nd|rd|th)?)\b/i;
const OWNER = /^(?:[-*]\s*)?([A-Z][a-z]+)(?:\s+[A-Z][a-z]+)?\s*(?::|will|to|can|'ll)\b/;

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

export function localExtract(notes: string): ExtractionT {
  const sentences = notes.split(/(?<=[.!?])\s+|\n+/).map((x) => x.trim()).filter((x) => x.length > 12);
  const items: ItemT[] = [];
  for (const s of sentences) {
    if (!COMMIT.test(s) || items.length >= 40) continue;
    const due = s.match(DUE);
    const owner = s.match(OWNER)?.[1] ?? null;
    items.push({
      temp_id: `i${items.length + 1}`,
      title: s.replace(/^[-*]\s*/, "").slice(0, 90),
      detail: null,
      source_quote: s.slice(0, 400),
      hr_function: guessFunction(s),
      owner: { name: owner, status: owner ? "stated" : "missing", evidence: owner },
      due: { date: null, raw: due ? due[0] : null, status: due ? "relative_unresolved" : "missing" },
      sensitivity: { level: "standard", categories: [], reason: "No sensitive topic found by the built-in reader." },
      rasci: { responsible: owner, approve: null, consult: [], support: [], inform: [], basis: "inferred" },
    });
  }
  return { schema_version: "1", meeting: { title: "Meeting notes", date_stated: null }, items, warnings: items.length ? [] : ["No action items found"] };
}

export const localProvider: Provider = async (_system, user) => {
  const m = user.match(/<source[^>]*>([\s\S]*)<\/source>\s*$/);
  return { stop: "ok", output: localExtract(m ? m[1] : user) };
};
