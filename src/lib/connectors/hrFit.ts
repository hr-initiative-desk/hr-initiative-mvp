// Does a listed meeting look like HR work? Title only: listing never reads a meeting, so the title is all the desk has.
// Why (Mo, 2026-12-06): an earlier auto-pull read every Granola and Tactiq meeting and filled Needs your yes with about 80
// items from webinars and calls that had nothing to do with HR. So auto-read only touches meetings whose titles name HR work;
// anything that names a webinar, a class or a sales or investor call never auto-reads, even if it also says HR; everything
// else waits on the pick list for the person. Pure, so it is tested exactly.

export type Fit = "hr" | "maybe" | "not";
export type HrFit = { fit: Fit; word: string | null };

/** Words that name HR work. Matched as whole words or phrases, case blind. */
export const HR_WORDS = [
  "hr", "human resources", "people ops", "people operations", "people team", "people partner", "hrbp",
  "onboarding", "offboarding", "open enrollment", "enrollment", "benefits", "payroll", "compensation", "comp review", "salary bands",
  "hiring", "hiring plan", "recruiting", "recruitment", "recruiter", "interview loop", "debrief", "headcount", "job description", "offer letter",
  "performance review", "performance reviews", "perf review", "calibration", "promotion", "promotions",
  "policy", "policies", "handbook", "leave", "pto", "parental leave", "accommodation", "employee relations", "investigation",
  "engagement survey", "pulse survey", "retention", "attrition", "workforce", "org design", "reorg", "succession",
  "learning and development", "l&d", "training plan", "compliance training", "dei", "inclusion", "wellbeing", "wellness", "401k", "eap",
] as const;

/** Words that name a meeting that is not HR work for this desk, even when its topic is HR (a webinar about benefits is still a webinar). */
export const NOT_WORDS = [
  "webinar", "webcast", "podcast", "livestream", "live stream", "conference", "summit", "keynote", "panel", "meetup", "masterclass",
  "office hours", "ama", "course", "lecture", "class", "cohort", "bootcamp", "hackathon", "demo day", "product demo",
  "sales call", "customer call", "discovery call", "investor", "pitch", "fundraising", "newsletter",
] as const;

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\&]/g, (m) => (m === "&" ? "&" : `\\${m}`));
const find = (title: string, words: readonly string[]) => {
  const t = ` ${title.toLowerCase().replace(/[^a-z0-9&]+/g, " ")} `;
  return words.find((w) => new RegExp(` ${esc(w)} `).test(t)) ?? null;
};

/** "not" wins over "hr": a title that names a webinar or a call outside HR work never auto-reads. */
export function hrFit(title: string | null | undefined): HrFit {
  const t = (title ?? "").trim();
  if (!t) return { fit: "maybe", word: null };
  const not = find(t, NOT_WORDS);
  if (not) return { fit: "not", word: not };
  const hr = find(t, HR_WORDS);
  return hr ? { fit: "hr", word: hr } : { fit: "maybe", word: null };
}

/** Only meetings that look like HR may be read without the person picking them. */
export const autoReadable = (title: string | null | undefined) => hrFit(title).fit === "hr";

/** Pick list order: HR first, then unsure, then not HR; newest first inside each group. */
export function byFit<T extends { title: string; date: string | null }>(rows: T[]): T[] {
  const rank: Record<Fit, number> = { hr: 0, maybe: 1, not: 2 };
  return [...rows].sort((a, b) => rank[hrFit(a.title).fit] - rank[hrFit(b.title).fit] || (b.date ?? "").localeCompare(a.date ?? ""));
}
