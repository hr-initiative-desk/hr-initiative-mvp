// Does a listed meeting look like HR work? Title only: listing never reads a meeting, so the title is all the desk has.
// Why (Mo, 2026-12-06): an earlier auto-pull read every Granola and Tactiq meeting and filled Needs your yes with about 80
// items from webinars and calls that had nothing to do with HR. So auto-read only touches meetings whose titles name HR work;
// anything that names a webinar, a class or a sales or investor call never auto-reads, even if it also says HR; everything
// else waits on the pick list for the person. Pure, so it is tested exactly.

export type Fit = "hr" | "maybe" | "not";
export type HrFit = { fit: Fit; word: string | null };

/** Words that name HR work on their own. Matched as whole words or phrases, case blind. */
export const HR_WORDS = [
  "hr", "human resources", "people ops", "people operations", "people team", "people partner", "hrbp",
  "offboarding", "open enrollment", "payroll", "compensation", "comp review", "salary bands",
  "hiring", "hiring plan", "recruiting", "recruitment", "recruiter", "interview loop", "headcount", "job description", "offer letter",
  "performance review", "performance reviews", "perf review", "handbook", "pto", "parental leave", "accommodation", "employee relations",
  "engagement survey", "pulse survey", "attrition", "workforce", "org design", "reorg", "succession",
  "learning and development", "l&d", "l and d", "compliance training", "dei", "wellbeing", "401k", "401 k", "eap", "new hire", "new hires",
] as const;

/** Words that are HR only next to a word about staff: "Customer onboarding" or "Refund policy" is not HR work. */
export const WEAK_WORDS = ["onboarding", "benefits", "enrollment", "retention", "investigation", "debrief", "promotion", "promotions",
  "policy", "policies", "leave", "calibration", "inclusion", "wellness", "training", "interview", "interviews", "candidate", "candidates"] as const;
export const STAFF_WORDS = ["employee", "employees", "staff", "manager", "managers", "team member", "team members", "hire", "hires", "people", "workplace", "role", "roles"] as const;

/** Titles that are never HR work for this desk, even when the topic is HR (a webinar about benefits is still a webinar). */
export const NOT_WORDS = [
  "webinar", "webcast", "podcast", "livestream", "live stream", "conference", "summit", "keynote", "meetup", "masterclass",
  "ama", "hackathon", "demo day", "product demo", "sales", "customer", "customers", "client", "clients", "marketing", "incident",
  "security", "investor", "investors", "pitch", "fundraising", "newsletter",
] as const;
/** Words that usually mean a class or an event, but are normal in HR titles too ("Interview panel debrief", "New hire cohort"). */
export const SOFT_NOT_WORDS = ["panel", "class", "cohort", "bootcamp", "office hours", "course", "lecture"] as const;

/** Lower case, words joined by single spaces. "Re-org" and "Off-boarding" join up; "L & D" becomes "l&d"; "24 hr" loses its hour. */
const norm = (title: string) => ` ${title.toLowerCase().replace(/(\w)-(\w)/g, "$1$2").replace(/\s*&\s*/g, "&").replace(/[^a-z0-9&]+/g, " ").replace(/\b\d+ ?hrs?\b/g, " ")} `.replace(/ +/g, " ");
const find = (t: string, words: readonly string[]) => words.find((w) => t.includes(` ${w} `)) ?? null;

/** Webinars, events and outside calls never auto-read. Clear HR words, or a weaker one next to a word about staff, do. */
export function hrFit(title: string | null | undefined): HrFit {
  const raw = (title ?? "").trim();
  if (!raw) return { fit: "maybe", word: null };
  const t = norm(raw);
  const not = find(t, NOT_WORDS);
  if (not) return { fit: "not", word: not };
  const strong = find(t, HR_WORDS);
  const weak = find(t, WEAK_WORDS);
  const hr = strong ?? (weak && find(t, STAFF_WORDS) ? weak : null);
  if (hr) return { fit: "hr", word: hr };
  const soft = find(t, SOFT_NOT_WORDS);
  if (soft && !weak) return { fit: "not", word: soft };
  return { fit: "maybe", word: null };
}

/** Only meetings that look like HR may be read without the person picking them. */
export const autoReadable = (title: string | null | undefined) => hrFit(title).fit === "hr";

/** Pick list order: HR first, then unsure, then not HR; newest first inside each group. */
export function byFit<T extends { title: string; date: string | null }>(rows: T[]): T[] {
  const rank: Record<Fit, number> = { hr: 0, maybe: 1, not: 2 };
  return [...rows].sort((a, b) => rank[hrFit(a.title).fit] - rank[hrFit(b.title).fit] || (b.date ?? "").localeCompare(a.date ?? ""));
}
