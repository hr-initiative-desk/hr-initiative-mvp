// R-Tier 1 (grounding). Who can own a card: a person, never a tool, an AI, a team or a word that only looks like a name.
// Shared by the built-in reader, the post-pass (which checks every reader, paid ones too) and the eval scorer, so all three
// agree on what a person is. Names are matched to the desk's roster (members, profiles, meeting attendees) the way people
// actually say them: a first name ("Ricky"), a last name ("Okonkwo") or a short form ("Mo" for "Mohales", "Jas" for "Jasmine").
// A match must be unique: two people who fit equally means no owner, and a person picks.

/** Words that do work in a meeting but never own a card: AI tools, apps, teams, departments and roles. Lowercase. */
const NOT_PEOPLE = new Set([
  // AI assistants and model names
  "claude", "code", "claude code", "chatgpt", "gpt", "openai", "anthropic", "copilot", "gemini", "bard", "codex", "cursor", "llama", "mistral",
  "perplexity", "grok", "ai", "bot", "agent", "assistant", "the ai", "the agent", "the bot", "the desk", "desk", "model", "llm",
  // Apps the team uses
  "slack", "zoom", "teams", "whatsapp", "github", "gitlab", "vercel", "convex", "clerk", "livekit", "loom", "granola", "tactiq", "otter",
  "fireflies", "fathom", "notion", "jira", "linear", "asana", "trello", "excel", "sheets", "google", "gmail", "outlook", "workday", "bamboohr",
  "rippling", "gusto", "adp", "paylocity", "greenhouse", "lever", "canva", "figma", "lovable", "elevenlabs", "supabase", "docusign",
  // Teams and roles: a group is not an owner; a person on it is
  "team", "the team", "hr", "hr team", "people team", "people ops", "payroll", "legal", "finance", "it", "ops", "operations", "engineering",
  "product", "design", "marketing", "sales", "recruiting", "talent", "benefits", "leadership", "management", "managers", "everyone", "all",
  "group", "committee", "vendor", "the vendor", "client", "customer", "we", "they", "someone", "somebody", "nobody", "anyone",
]);

/** Capitalized words that open sentences or label things; never a short form of a name. */
const NOT_NAME_WORDS = new Set(
  ("the a an and but or so if in on at to of by as is it be do go he me my no up us we am hi ok yes not all any one two our new next this that then "
  + "there they you she his her its was are has have had will can may use set get let see add make send also just only into from with when what "
  + "who why how each both more most some such than very well open done date dates due owner team note notes action actions item items decision "
  + "decisions update summary overview agenda attendees participants present direction status deliverables immediate short long term next steps "
  + "today tomorrow friday monday tuesday wednesday thursday saturday sunday week month risk risks "
  + "jan feb mar apr jun jul aug sep sept oct nov dec mon tue tues wed thu thur thurs fri sat sun").split(" "),
);

const norm = (s: string) => s.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();

/** True for a tool, app, team or role name: something that may never be an owner. */
export function isNotPerson(name: string | null | undefined): boolean {
  if (!name) return true;
  const n = norm(name).replace(/^(?:the|our|a)\s+/, "");
  if (NOT_PEOPLE.has(n) || NOT_PEOPLE.has(`the ${n}`)) return true;
  // "Claude Code", "the payroll team", "HR ops": any phrase whose words are all tool or team words.
  const parts = n.split(" ");
  return parts.length > 1 && parts.every((w) => NOT_PEOPLE.has(w) || w === "the" || w === "our");
}

/**
 * The roster person a token from the notes refers to, or null. Order: exact full name, unique first name, unique last name,
 * then a unique short form (a token of two or more letters that starts the person's first name: "Mo" for "Mohales").
 * Never matches a tool or team word, or a common word that only looks like a name ("The" is not "Theodore").
 */
export type MatchOpts = { shortForms?: boolean; two?: boolean };
export function resolveName(token: string, roster: readonly string[], opts: MatchOpts = {}): string | null {
  const t = norm(token);
  if (!t || isNotPerson(t)) return null;
  const people = [...new Set(roster.map((r) => r.replace(/\s+/g, " ").trim()).filter((r) => r && !isNotPerson(r)))];
  const one = (xs: string[]) => (xs.length === 1 ? xs[0] : null);
  const exact = people.filter((p) => norm(p) === t);
  if (exact.length) return one(exact);
  if (t.includes(" ")) return null; // a two-word name that is not on the roster stays as written
  if (NOT_NAME_WORDS.has(t)) return null;
  const first = people.filter((p) => norm(p).split(" ")[0] === t);
  if (first.length) return one(first);
  const last = people.filter((p) => { const w = norm(p).split(" "); return w.length > 1 && w[w.length - 1] === t; });
  if (last.length) return one(last);
  // Short forms only where the caller asks, from a word written like a name ("Jas", not "JAS"), three letters or more.
  // Two letters ("Mo") count only through nameInNotes, where the word must be followed by a commitment.
  if (opts.shortForms === false || t.length < 2) return null;
  if (t.length < 3 && !opts.two) return null;
  return one(people.filter((p) => norm(p).split(" ")[0].startsWith(t)));
}

/** Words written like a name in the text ("Mo", "Jas", "Okonkwo"; never an all-caps "TA"). */
const nameTokens = (text: string) => [...new Set([...text.matchAll(/(?<![\p{L}\p{N}])\p{Lu}\p{Ll}[\p{Ll}'-]*(?![\p{L}\p{N}])/gu)].map((m) => m[0]))];
const escRe = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** "Mo will", "Mo (lead) will", "Mo:", "Mo to": the notes use this word as a name, right before a commitment. Two-letter short forms need it. */
export const saidAsDoer = (tok: string, notes: string) =>
  new RegExp(`(?<![\\p{L}\\p{N}])${escRe(tok)}\\s*(?:\\([^)]{0,30}\\)\\s*)?(?:will\\b|'ll\\b|to\\s|owns\\b|is going to\\b|:)`, "u").test(notes);

/**
 * Is this owner grounded? Either the name itself is written in `notes`, or it is a roster person and a name written in `near`
 * (the item's own quote and evidence, never the whole meeting) resolves to exactly them: "Mo will review" grounds "Mohales Deis"
 * when he is the only Mo on the roster. A stray "TA" or "Jan" elsewhere in the notes grounds no one.
 */
export function nameInNotes(name: string, notes: string, roster: readonly string[], near: string = notes): boolean {
  if (isNotPerson(name)) return false;
  const esc = norm(name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (new RegExp(`(?<![\\p{L}\\p{N}])${esc}(?![\\p{L}\\p{N}])`, "u").test(norm(notes))) return true;
  const target = norm(name);
  if (!roster.some((r) => norm(r) === target)) return false;
  return nameTokens(near).some((tok) => {
    if (!new RegExp(`(?<![\\p{L}\\p{N}])${escRe(tok)}(?![\\p{L}\\p{N}])`, "u").test(notes)) return false; // evidence must be real
    const r = resolveName(tok, roster, { two: tok.length === 2 && saidAsDoer(tok, notes) });
    return r !== null && norm(r) === target;
  });
}
