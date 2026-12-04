// R-Tier 1. Sensitivity net: keyword and pattern list, versioned in terms.ts. Fail closed.
import type { CategoryT } from "@/lib/extraction/schema";

export type Span = { start: number; end: number; category: CategoryT; text: string };
export type Scan = { categories: CategoryT[]; spans: Span[] };

/**
 * Contract:
 * - Returns every category whose terms or patterns appear in text (case-insensitive, whole words only: "repay" and "payroll" are not hits).
 * - spans: non-overlapping, sorted by start, text === input.slice(start, end). Overlapping hits merge into the earliest category.
 * - Categories covered at minimum: medical (medical leave, diagnosis, surgery, therapy, disability, accommodation), leave (FMLA, leave of absence, parental leave, out on leave),
 *   pay (salary, raise, compensation for a named person, pay cut, bonus amount, garnishment), discipline (write-up, PIP, performance improvement plan, warning, termination, fired),
 *   investigation (investigation, complaint against, harassment, allegation, whistleblower).
 * - individual_employee is left to the model; the net does not guess names.
 * - Empty or whitespace text -> { categories: [], spans: [] }.
 */
export function scanSensitivity(text: string): Scan {
  void text;
  throw new Error("not implemented");
}

/** Replace each span with a placeholder for viewers who are not allowed to see it. */
export function maskSensitive(text: string, placeholder = "[sensitive]"): string {
  void text; void placeholder;
  throw new Error("not implemented");
}
