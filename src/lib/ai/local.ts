// Built-in reader for demos with no model key. Sentence heuristics only; output still passes the same schema and post-pass.
import type { Provider } from "./extract";
import type { ExtractionT, ItemT } from "@/lib/extraction/schema";

const COMMIT =
  /\b(will|I'll|we'll|can you|could you|needs? to|has to|have to|by (monday|tuesday|wednesday|thursday|friday|[A-Z][a-z]{2,8} \d{1,2}|the \d{1,2}(st|nd|rd|th)?))\b/i;
const DUE =
  /\b(by|on|before)\s+((monday|tuesday|wednesday|thursday|friday|saturday|sunday)|(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}|the\s+\d{1,2}(st|nd|rd|th)?)\b/i;
const OWNER =
  /^(?:[-*]\s*)?([A-Z][a-z]+)(?:\s+[A-Z][a-z]+)?\s*(?::|will|to|can|'ll)\b/;
// A name that starts any sentence in the line, not only the first: "Email goes out Monday. Dana Ortiz sends it by Dec 8."
const MID_OWNER =
  /(?:^|[.;]\s+)(?:[-*]\s*)?([A-Z][a-z]+(?: [A-Z][a-z]+)?) (?:will|'ll|is going to|sends|owns)\b/;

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

const MONTHS = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
];
const DAYS = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Resolve "by Dec 12" or "by Friday" against the meeting date (ISO). Unknown stays unresolved. */
export function resolveDue(
  raw: string,
  meetingDate: string | null,
): ItemT["due"] {
  const words = raw.toLowerCase().replace(/\./g, "").split(/\s+/).slice(1);
  const base = meetingDate ? new Date(`${meetingDate}T12:00:00Z`) : null;
  const mi = MONTHS.indexOf(words[0]?.slice(0, 3) ?? "");
  if (mi >= 0 && words[1]) {
    if (!base) return { date: null, raw, status: "relative_unresolved" };
    const d = new Date(
      Date.UTC(base.getUTCFullYear(), mi, Number(words[1]), 12),
    );
    if (d < base) d.setUTCFullYear(d.getUTCFullYear() + 1);
    return { date: iso(d), raw, status: "stated" };
  }
  const di = DAYS.indexOf(words[0] ?? "");
  if (di >= 0 && base) {
    const d = new Date(base);
    d.setUTCDate(d.getUTCDate() + ((di - base.getUTCDay() + 7) % 7 || 7));
    return { date: iso(d), raw, status: "relative_resolved" };
  }
  return { date: null, raw, status: "relative_unresolved" };
}

const SPEAKER = /^([A-Z][a-z]+(?: [A-Z][a-z]+)?):\s+(.*)$/;
// Work words for shorthand bullets: "Elena posting", "Jordan owns", "-> Sam to publish", "no one took it", a numeric date.
const SHORT = /(\b[A-Z][a-z]+ (?:owns|posting|is on it|to [a-z]+)\b|->|\bno one took it\b|\bnobody took it\b|\bby \d{1,2}\/\d{1,2}\b|\bEOW\b|\bneeds? (?:a )?refresh\b)/;
const SOMEONE = /\b(somebody|someone) should\b/i;
const DUE_EXTRA = /\b(?:by\s+(\d{1,2}\/\d{1,2})(?![\d/]|\s+of\b)|(?:by\s+)?(EOW|end of next week|end of (?:the |this )?week|next week|tomorrow|today))\b/i;
const BARE_DAY = /\b(?:by|on|before|until|due)\s+(monday|tuesday|wednesday|thursday|friday)\b/i;
// "Wellness Week will open on January 11": the day an event opens, runs or happens is not a deadline anyone took.
const EVENT_VERB = /\b(?:opens?|starts?|begins?|runs?|closes?|launch(?:es)?|kicks? off|happens?|takes? place|is|are)\s+$/i;
/** The first match of `re` in `s` that is a deadline, skipping "on <date>" right after an event word. */
function deadline(s: string, re: RegExp): RegExpMatchArray | null {
  for (const m of s.matchAll(new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`))) {
    if (/^on\b/i.test(m[0]) && EVENT_VERB.test(s.slice(0, m.index))) continue;
    return m;
  }
  return null;
}
// Capitalized words that are never a person: pronouns, verbs, labels, days and months. An owner is only ever a name from the notes.
const NOT_NAMES = new Set([
  "I", "The", "A", "An", "We", "They", "You", "He", "She", "It", "This", "That", "There", "Someone", "Somebody", "Everyone", "Everybody", "Nobody", "Team", "Please",
  "So", "Ok", "Okay", "Yeah", "Yes", "Yep", "No", "Great", "Cool", "Thanks", "Then", "And", "But", "Also", "Next", "First", "Finally",
  "Need", "Needs", "Has", "Have", "Going", "Ready", "Want", "Plan", "Make", "Get", "Send", "Remember", "Note", "Action", "Decision", "Update",
  "Agenda", "Summary", "Owner", "Todo", "Follow", "Q1", "Q2", "Q3", "Q4", "AOB", "HR", "IT", "Payroll", "Legal", "Finance",
  "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday",
  "Jan", "January", "Feb", "February", "Mar", "March", "Apr", "April", "May", "Jun", "June", "Jul", "July", "Aug", "August", "Sep", "Sept", "September", "Oct", "October", "Nov", "November", "Dec", "December",
  // Meeting headers and common HR topics that open a sentence like a name would ("Open Enrollment will start Monday").
  "Attendees", "Participants", "Present", "Open", "Enrollment", "Benefits", "Fair", "Wellness", "Week", "Onboarding", "Offboarding",
  "Hiring", "Recruiting", "Training", "Policy", "Handbook", "Review", "Reviews", "Survey", "Program", "Kickoff", "Launch", "Event", "Party",
]);
// "Attendees: Dana Ortiz, Marcus Lee" lists the people in the meeting.
const ATTENDEES = /^(?:attendees|participants|present)\s*:\s*(.+)$/i;
const PERSON = /^[A-Z][a-z]+(?: [A-Z][a-z]+)?$/;
const isLabel = (w: string) => w.split(" ").some((x) => NOT_NAMES.has(x));

const MONTH_OR_DAY = "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?|Monday|Tuesday|Wednesday|Thursday|Friday|end of (?:day|week|month))";
const TRAILING_DUE = new RegExp(`\\s+(?:by|before|due)\\s+(?:the\\s+|next\\s+)?${MONTH_OR_DAY}\\b[^,;]*$`, "i");
const TITLE_MAX = 80;
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** "sends" -> "send", "fixes" -> "fix"; "owns the guide" becomes "deliver the guide". */
const baseVerb = (v: string) => (v === "owns" ? "deliver" : /(?:sh|ch|x|ss)es$/.test(v) ? v.slice(0, -2) : v.slice(0, -1));

/** Cut at a word boundary, never mid-word. */
function fit(t: string): string {
  if (t.length <= TITLE_MAX) return t;
  const cut = t.slice(0, TITLE_MAX + 1);
  return cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:]+$/, "");
}

/**
 * The clause that holds the commitment, as a plain task title. The due date is shown on its own, so a trailing
 * "by December 8" is dropped from the title (the quote keeps every word).
 * "I'll finish the FAQ" -> "Finish the FAQ"; "Kit is old; Priya Shah will update the kit" -> "Update the kit";
 * "Someone should ask IT for a plan" -> "Ask IT for a plan".
 */
export function taskTitle(s: string): string {
  const clauses = s.replace(/[.!?]+$/, "").split(/[,;]\s+|(?<=[a-z0-9])\.\s+(?=[A-Z])/);
  const own = clauses.find((c) => /\b(I'll|I will|I can)\b/.test(c));
  const named = clauses.find((c) => /^(?:[A-Z][a-z]+ ){1,2}(?:will|should|needs to|is going to)\s+[a-z]/.test(c));
  const anyone = clauses.find((c) => /^(?:someone|somebody|we)\s+(?:should|needs? to|will|must)\s+[a-z]/i.test(c));
  // "Dana Ortiz sends it": a present-tense verb after a name, made plain ("Send it").
  const doing = clauses.map((c) => c.match(/^(?:[A-Z][a-z]+ ){1,2}([a-z]{3,}s)\s+(.+)$/)).find((m) => m && !/^(?:is|was|has|does)$/.test(m[1]));
  let t: string;
  if (own) t = own.replace(/^.*?\b(?:I'll|I will|I can)\s+/, "");
  else if (named) t = named.replace(/^(?:[A-Z][a-z]+ ){1,2}(?:will|should|needs to|is going to)\s+/, "");
  else if (doing) t = `${baseVerb(doing[1])} ${doing[2]}`;
  else if (anyone) t = anyone.replace(/^(?:someone|somebody|we)\s+(?:should|needs? to|will|must)\s+/i, "");
  else t = s.replace(/^[-*]\s*/, "").replace(/[.!?]+$/, "");
  // "it" points back at the clause before ("Reminder email goes out Monday. Dana sends it" -> "Send the reminder email").
  const before = clauses[0].match(/^(.+?)\s+(?:goes|go|is|are|has|have|needs?|was|were|stays?)\b/)?.[1];
  if (before && clauses.length > 1 && /^\w+ (?:it|them)\b/.test(t)) t = t.replace(/\b(?:it|them)\b/, `the ${before.charAt(0).toLowerCase()}${before.slice(1)}`);
  const trimmed = t.replace(TRAILING_DUE, "").trim();
  // "Jordan will pick one" -> "Pick one" says too little on a card, so a short result keeps the whole sentence.
  const whole = s.replace(/^[-*]\s*/, "").replace(/[.!?]+$/, "");
  const words = trimmed.split(/\s+/).length;
  // A negated action ("Marcus will not post the roles") is not a task to do, so the sentence stays whole.
  const negated = /^(?:not|never|no longer)\b/i.test(trimmed);
  return cap(fit(words >= 3 && !negated ? trimmed : whole));
}

export function localExtract(
  notes: string,
  meetingDate: string | null = null,
): ExtractionT {
  const items: ItemT[] = [];
  const lines = notes.split(/\n+/).map((x) => x.trim()).filter(Boolean);
  // Speakers named in a transcript, so "Jordan, can you" can become "Jordan Kim".
  const speakerOf = (l: string) => { const m = l.match(SPEAKER); return m && !isLabel(m[1]) ? m : null; };
  const speakers = [...new Set(lines.map((l) => speakerOf(l)?.[1]).filter((x): x is string => !!x))];
  // "Sam, can you" becomes "Sam Okafor" only when exactly one speaker is called Sam.
  const fullName = (first: string) => { const m = speakers.filter((sp) => sp === first || sp.split(" ")[0] === first); return m.length === 1 ? m[0] : first; };
  // People the notes show are people: transcript speakers and names on an Attendees line.
  const attendees = lines.flatMap((l) => l.match(ATTENDEES)?.[1].split(/\s*(?:,|;|\band\b)\s*/) ?? []).map((x) => x.trim()).filter((x) => PERSON.test(x) && !isLabel(x));
  const known = [...new Set([...speakers, ...attendees])];
  // A name in the middle of a line counts only when it is one of those people, so a topic like "Open Enrollment" never becomes an owner.
  const knownPerson = (n: string) => { const m = known.filter((k) => k === n || (!n.includes(" ") && k.split(" ")[0] === n)); return m.length === 1 ? m[0] : undefined; };
  for (const line of lines) {
    const sp = speakerOf(line);
    const speaker = sp ? sp[1] : null;
    const body = sp ? sp[2] : line;
    // A short bullet is one thought ("laptops for Jan starts?? no one took it"), so it stays whole.
    const bullet = !speaker && /^[-*]\s/.test(line) && line.length <= 160;
    const sentences = (bullet ? [body] : body.split(/(?<=[.!?])\s+/))
      .map((x) => x.trim())
      .filter((x) => x.length > 12);
    for (const s of sentences) {
      const short = !speaker && /^[-*]\s/.test(line) && SHORT.test(s);
      const someone = SOMEONE.test(s);
      if ((!COMMIT.test(s) && !short && !someone) || items.length >= 40) continue;
      // "yeah I can do that" agrees to someone else's ask; it is not a new task.
      if (speaker && /^(yeah|yes|yep|sure|ok)\b/i.test(s) && !/\b(I'll|I will)\b/.test(s) && s.split(/\s+/).length <= 8) continue;
      let owner: string | null = null;
      if (someone || /\b(no one|nobody) took it\b/i.test(s)) owner = null;
      else if (speaker && /\b(I'll|I will)\b/.test(s)) owner = speaker;
      else {
        const asked = s.match(/\b([A-Z][a-z]+),\s+(?:can|could|would|will) you\b/);
        const shortOwner = s.match(/\b([A-Z][a-z]+) (?:owns|posting|is on it|to [a-z]+)\b/);
        const lead = s.match(OWNER)?.[1];
        const midName = s.match(MID_OWNER)?.[1];
        const mid = midName && !isLabel(midName) ? knownPerson(midName) : undefined;
        const pick = asked?.[1] ?? mid ?? shortOwner?.[1] ?? lead ?? null;
        owner = pick && !isLabel(pick) ? fullName(pick) : null;
      }
      const extra = s.match(DUE_EXTRA);
      const due = deadline(s, DUE) ?? (extra ? [extra[1] ? `by ${extra[1]}` : extra[2]] : null) ?? deadline(s, BARE_DAY);
      const title = taskTitle(s.replace(/^[-*]\s*/, "").replace(/^[A-Za-z0-9 ]{2,20}:\s+/, ""));
      if (!/[A-Za-z]/.test(title)) continue;
      items.push({
        temp_id: `i${items.length + 1}`,
        title,
        // The whole line is the quote, so context like "Marcus is on medical leave" reaches the sensitivity net.
        detail: null,
        source_quote: line.slice(0, 400),
        hr_function: guessFunction(line),
        owner: {
          name: owner,
          status: owner ? "stated" : "missing",
          evidence: owner,
        },
        due: due
          ? (DUE.test(due[0]) ? resolveDue(due[0], meetingDate) : { date: null, raw: due[0].trim(), status: "relative_unresolved" as const })
          : { date: null, raw: null, status: "missing" },
        sensitivity: {
          level: "standard",
          categories: [],
          reason: "No sensitive topic found by the built-in reader.",
        },
        rasci: {
          responsible: owner,
          approve: null,
          consult: [],
          support: [],
          inform: [],
          basis: "inferred",
        },
      });
    }
  }
  return {
    schema_version: "1",
    meeting: { title: "Meeting notes", date_stated: null },
    items,
    warnings: items.length ? [] : ["No action items found"],
  };
}

export const localProvider: Provider = async (_system, user) => {
  const m = user.match(/<source[^>]*>\n?([\s\S]*?)\n?<\/source>\s*$/);
  const date = user.match(/^Meeting date: (\d{4}-\d{2}-\d{2})$/m)?.[1] ?? null;
  return { stop: "ok", output: localExtract(m ? m[1] : user, date) };
};
