// After a meeting: which project the notes belong to, and a title for the meeting. Rules only, so it is instant, free,
// and works for guests. Project names are visible to everyone on the desk, so a NEW project is only ever one of the
// generic names below, never words lifted from the notes (a sealed note can never name a project). An existing project
// is matched by the words of its own name, which everyone can already see. The person always sees the reason and can
// change or undo it; nothing here is applied without being shown.
import { shortDate } from "@/ui/format";

export type Topic = { key: string; project: string; title: string; label: string; words: readonly string[] };

/** Generic HR topics. `words` are lowercase stems matched at the start of a word; a stem ending in "=" must be a whole word. */
export const TOPICS: readonly Topic[] = [
  { key: "onboarding", project: "Onboarding", title: "Onboarding check-in", label: "onboarding", words: ["onboard", "new hire", "start date", "first day", "orientation", "welcome pack", "i-9", "laptop"] },
  { key: "benefits", project: "Benefits", title: "Benefits planning", label: "benefits", words: ["benefit", "open enrollment", "enrollment", "401k", "401(k)", "insurance", "dental", "medical plan", "hsa", "fsa"] },
  { key: "hiring", project: "Hiring", title: "Hiring sync", label: "hiring", words: ["hiring", "hire", "recruit", "candidate", "interview", "job post", "req=", "reqs=", "offer letter", "sourcing", "pipeline"] },
  { key: "policy", project: "Policy updates", title: "Policy review", label: "policy", words: ["policy", "policies", "handbook", "acknowledg", "code of conduct"] },
  { key: "training", project: "Training", title: "Training planning", label: "training", words: ["training", "courses", "certif", "workshop", "e-learning", "lms="] },
  { key: "reviews", project: "Review cycle", title: "Review cycle planning", label: "the review cycle", words: ["review cycle", "calibration", "self-review", "self review", "feedback form", "goal setting"] },
  { key: "compliance", project: "Compliance", title: "Compliance check-in", label: "compliance", words: ["compliance", "audit", "osha", "eeo", "filing", "regulat", "labor poster"] },
  { key: "payroll", project: "Payroll", title: "Payroll sync", label: "payroll", words: ["payroll", "pay period", "paycheck", "timesheet", "pay run", "expense"] },
  { key: "engagement", project: "Team engagement", title: "Team engagement planning", label: "team engagement", words: ["survey", "engagement", "offsite", "culture", "team event", "recognition", "town hall"] },
];

const STOP = new Set(["team", "project", "projects", "work", "plan", "planning", "update", "updates", "with", "from", "this", "that", "the", "and", "for", "2025", "2026", "2027"]);

function count(text: string, stem: string): number {
  // Start of a word, then the stem; a stem may end mid word ("onboard" matches "onboarding") unless it ends in "=".
  // No lookbehind: Safari before 16.4 throws on it, and this runs while Intake draws.
  const whole = stem.endsWith("=");
  const esc = (whole ? stem.slice(0, -1) : stem).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return (text.match(new RegExp(`(?:^|[^\\p{L}\\p{N}])${esc}${whole ? "(?![\\p{L}\\p{N}])" : ""}`, "giu")) ?? []).length;
}

export type TopicHit = { topic: Topic; hits: number; word: string };

/** The topic the notes talk about most, if it is said at least twice. Ties go to the earlier topic in the list. */
export function topicOf(notes: string): TopicHit | null {
  const text = notes.toLowerCase();
  let best: TopicHit | null = null;
  for (const t of TOPICS) {
    let hits = 0, word = "", top = 0;
    for (const w of t.words) { const n = count(text, w); hits += n; if (n > top) { top = n; word = w.replace(/=$/, ""); } }
    if (hits >= 2 && (!best || hits > best.hits)) best = { topic: t, hits, word };
  }
  return best;
}

export type ProjectWhy =
  | { kind: "name"; word: string; times: number }
  | { kind: "topic"; topic: string }
  | { kind: "new"; topic: string };
export type ProjectSuggestion = { name: string; existing: boolean; why: ProjectWhy };

const nameWords = (name: string) => name.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 4 && !STOP.has(w));
const topicOfName = (name: string) => TOPICS.find((t) => t.project.toLowerCase() === name.trim().toLowerCase() || t.words.some((w) => count(name.toLowerCase(), w) > 0)) ?? null;

/** Which existing project fits the notes, or else a generic new one. Null when the notes give no clear topic. */
export function suggestProject(notes: string, projects: readonly string[]): ProjectSuggestion | null {
  if (!notes.trim()) return null;
  const text = notes.toLowerCase();
  const topic = topicOf(notes);
  let best: { name: string; score: number; why: ProjectWhy } | null = null;
  for (const name of projects) {
    if (!name.trim()) continue;
    let score = 0, why: ProjectWhy | null = null, top = 0;
    for (const w of nameWords(name)) {
      const n = count(text, w);
      score += n;
      if (n > top) { top = n; why = { kind: "name", word: w, times: n }; }
    }
    const nt = topicOfName(name);
    if (topic && nt?.key === topic.topic.key) { score += 2; if (!why || top < 2) why = { kind: "topic", topic: topic.topic.label }; }
    if (why && score >= 2 && (!best || score > best.score)) best = { name, score, why };
  }
  if (best) return { name: best.name, existing: true, why: best.why };
  if (!topic) return null;
  return { name: topic.topic.project, existing: false, why: { kind: "new", topic: topic.topic.label } };
}

export type TitleSuggestion = { title: string; topic: string | null };

/** A plain meeting title: the topic and the day, like "Onboarding check-in, Dec 5". Never words from the notes. */
export function suggestTitle(notes: string, date: string | null): TitleSuggestion | null {
  if (!notes.trim()) return null;
  const topic = topicOf(notes);
  const day = shortDate(date);
  const base = topic ? topic.topic.title : "Team meeting";
  return { title: day ? `${base}, ${day}` : base, topic: topic ? topic.topic.label : null };
}
