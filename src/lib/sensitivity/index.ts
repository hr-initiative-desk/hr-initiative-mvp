// R-Tier 1. Sensitivity net: keyword and pattern list, versioned in terms.ts. Fail closed.
import type { CategoryT } from "@/lib/extraction/schema";
import { SAFE_PHRASES, TERMS } from "./terms";

export type Span = { start: number; end: number; category: CategoryT; text: string };
export type Scan = { categories: CategoryT[]; spans: Span[] };

/**
 * Contract:
 * - Returns every category whose terms or patterns appear in text (case-insensitive, whole words with an optional plural s or es: "repay" and "payroll" are not hits, "raises" is).
 * - spans: non-overlapping, sorted by start, text === input.slice(start, end). Overlapping hits merge into the earliest category.
 * - Categories covered at minimum: medical (medical leave, diagnosis, surgery, therapy, disability, accommodation), leave (FMLA, leave of absence, parental leave, out on leave),
 *   pay (salary, raise, compensation for a named person, pay cut, bonus amount, garnishment), discipline (write-up, PIP, performance improvement plan, warning, termination, fired),
 *   performance (90-day review, performance review, probation, not meeting expectations),
 * - A hit that starts one of SAFE_PHRASES (terms.ts: "raise the topic", "warning about rate limits") is skipped.
 *   investigation (investigation, complaint against, harassment, allegation, whistleblower).
 * - individual_employee is left to the model; the net does not guess names.
 * - Empty or whitespace text -> { categories: [], spans: [] }.
 */
const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/[\s-]+/g, "[\\s-]+");
const PATTERNS: Array<[CategoryT, RegExp]> = TERMS.map(([c, terms]) => [
  c,
  new RegExp(`(?<![A-Za-z0-9])(?:${[...terms].sort((a, b) => b.length - a.length).map(esc).join("|")})(?:s|es)?(?![A-Za-z0-9])`, "gi"),
]);

export function scanSensitivity(text: string): Scan {
  if (!text || !text.trim()) return { categories: [], spans: [] };
  const hits: Span[] = [];
  for (const [category, re] of PATTERNS) {
    re.lastIndex = 0;
    for (let m = re.exec(text); m; m = re.exec(text)) {
      if (m[0].length && SAFE_PHRASES.some((safe) => safe.test(text.slice(m!.index)))) continue;
      hits.push({ start: m.index, end: m.index + m[0].length, category, text: m[0] });
      if (m[0].length === 0) re.lastIndex++;
    }
  }
  hits.sort((a, b) => a.start - b.start || b.end - a.end);
  const spans: Span[] = [];
  for (const h of hits) {
    const last = spans[spans.length - 1];
    if (last && h.start < last.end) {
      if (h.end > last.end) { last.end = h.end; last.text = text.slice(last.start, last.end); }
      continue;
    }
    spans.push({ ...h });
  }
  const categories: CategoryT[] = [];
  for (const h of hits) if (!categories.includes(h.category)) categories.push(h.category);
  return { categories, spans };
}

/** Replace each span with a placeholder for viewers who are not allowed to see it. */
export function maskSensitive(text: string, placeholder = "[sensitive]"): string {
  const { spans } = scanSensitivity(text);
  let out = "";
  let at = 0;
  for (const s of spans) { out += text.slice(at, s.start) + placeholder; at = s.end; }
  return out + text.slice(at);
}
