// Sensitivity net term list. Bump TERMS_VERSION when you change it. Whole words, case-insensitive; the matcher adds plural s or es, so list other forms (ed, ing) here.
import type { CategoryT } from "@/lib/extraction/schema";

export const TERMS_VERSION = "terms-v4 (2026-12-05)";

export const TERMS: Array<[CategoryT, string[]]> = [
  ["medical", ["medical leave", "medical", "diagnosis", "diagnosed", "surgery", "therapy", "disability", "accommodation", "illness", "hospital", "hospitalized", "mental health", "pregnant", "pregnancy", "injury", "injuries", "injured", "workers comp", "drug test", "drug screen"]],
  ["leave", ["fmla", "leave of absence", "parental leave", "maternity leave", "paternity leave", "out on leave", "on leave", "sick leave", "bereavement", "maternity", "paternity"]],
  ["pay", ["salary", "salaries", "pay raise", "merit raise", "raise", "pay cut", "pay rise", "compensation", "bonus amount", "garnishment", "wage garnishment", "pay grade", "salary band", "severance", "back pay", "pay increase", "pay adjustment"]],
  ["discipline", ["write-up", "written up", "pip", "performance improvement plan", "final warning", "warning", "termination", "terminate", "terminated", "fired", "suspension", "suspended", "firing", "warned", "terminating", "dismissed", "demotion", "demoted", "demote"]],
  ["performance", ["90-day review", "90 day review", "60-day review", "30-day review", "performance review", "performance evaluation", "performance appraisal", "probation", "probationary", "underperforming", "underperformance", "not meeting expectations", "performance concerns", "performance concern", "performance issue", "performance problem"]],
  ["investigation", ["investigation", "investigate", "complaint against", "harassment", "allegation", "allegations", "whistleblower", "retaliation", "misconduct", "investigated", "investigating", "complaints against", "harassed", "grievance", "discrimination", "discriminated", "bullying", "bullied", "hostile work environment"]],
];

/** Everyday phrases that contain a listed word but are not about a person. A hit that starts one of these is skipped.
 *  Keep this list short and literal: every entry is a place the net goes quiet. */
export const SAFE_PHRASES: RegExp[] = [
  /^rais(?:e|es|ed|ing)\s+(?:the|a|an|this|that|our|your|any|some)\s+(?:topic|question|concern|issue|point|flag|bar|idea)s?\b/i,
  /^rais(?:e|es|ed|ing)\s+(?:awareness|questions|concerns|issues|money|funds)\b/i,
  /^warnings?\s+(?:about|on|for)\s+(?:the\s+)?(?:api|rate\s+limits?|deadlines?|weather|storms?|traffic|phishing|scams?|security|system|server|build|tests?|browser)\b/i,
];
