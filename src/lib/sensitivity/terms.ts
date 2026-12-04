// Sensitivity net term list. Bump TERMS_VERSION when you change it. Whole words, case-insensitive; the matcher adds plural s or es, so list other forms (ed, ing) here.
import type { CategoryT } from "@/lib/extraction/schema";

export const TERMS_VERSION = "terms-v2 (2026-12-04)";

export const TERMS: Array<[CategoryT, string[]]> = [
  ["medical", ["medical leave", "medical", "diagnosis", "diagnosed", "surgery", "therapy", "disability", "accommodation", "illness", "hospital", "hospitalized", "mental health", "pregnant", "pregnancy"]],
  ["leave", ["fmla", "leave of absence", "parental leave", "maternity leave", "paternity leave", "out on leave", "on leave", "sick leave", "bereavement"]],
  ["pay", ["salary", "salaries", "raise", "pay cut", "pay rise", "compensation", "bonus amount", "garnishment", "wage garnishment", "pay grade", "salary band"]],
  ["discipline", ["write-up", "written up", "pip", "performance improvement plan", "final warning", "warning", "termination", "terminate", "terminated", "fired", "suspension", "suspended", "firing", "warned", "terminating", "dismissed"]],
  ["investigation", ["investigation", "investigate", "complaint against", "harassment", "allegation", "allegations", "whistleblower", "retaliation", "misconduct", "investigated", "investigating", "complaints against", "harassed"]],
];
