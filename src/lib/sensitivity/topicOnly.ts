// "Topic only" check for a proposal the net sealed: may it be approved as shared in one click?
// Fail closed: any sign of a person other than the one doing the work keeps it sealed (the creator can still unseal on the board).
import type { Proposal } from "@/lib/extraction/postpass";

const MONTHS = "january february march april may june july august september october november december jan feb mar apr jun jul aug sep sept oct nov dec";
const DAYS = "monday tuesday wednesday thursday friday saturday sunday mon tue tues wed thu thur thurs fri sat sun";
const COMMON = "i the a an this that these those our we you they it all each every new next last q1 q2 q3 q4 eow eod hr ok";
const NOT_NAMES = new Set(`${MONTHS} ${DAYS} ${COMMON}`.split(" "));
/** After a sentence-start word, these mean the word is a person ("Dana will", "Ana's", "Kim asked"). */
const PERSON_NEXT = /^(?:'s|’s|\s+(?:will|to|is|was|has|had|asked|needs|wants|said|and|from|at|who|would|should|can|could|says|told|shared|mentioned))\b/;

/** Pure: words that look like people's names. Sentence-start words count only when they read as a person. Exported for tests. */
export function nameLike(text: string): string[] {
  const out: string[] = [];
  const re = /\p{Lu}\p{Ll}+/gu;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const w = m[0];
    if (NOT_NAMES.has(w.toLowerCase())) continue;
    const before = text.slice(0, m.index);
    const start = /^[-*\d.)\s\u2022]*$/.test(before) || /[.!?:;]\s*$/.test(before) || /\n[-*\d.)\s\u2022]*$/.test(before);
    if (start && !PERSON_NEXT.test(text.slice(m.index + w.length))) continue;
    out.push(w);
  }
  return out;
}

/** Pure: a proposal sealed only because the net matched a topic word, naming no one but the person doing it. */
export function topicOnly(d: Proposal, edited?: { title?: string; ownerName?: string | null }): boolean {
  if (d.sensitivity.level !== "sealed" || !d.flags.includes("sealed_by_net")) return false;
  if (d.flags.includes("review_meeting") || d.flags.includes("quote_not_found")) return false;
  if (d.sensitivity.categories.includes("individual_employee")) return false;
  const owner = edited?.ownerName !== undefined ? edited.ownerName : d.owner.name;
  const doer = new Set([owner].flatMap((n) => (n ?? "").split(/\s+/)).filter(Boolean).map((n) => n.toLowerCase()));
  const text = [edited?.title ?? d.title, d.detail ?? "", d.source_quote].join("\n");
  return nameLike(text).every((n) => doer.has(n.toLowerCase()));
}
