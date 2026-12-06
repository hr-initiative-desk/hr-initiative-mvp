// Built-in reader for demos with no model key. Sentence heuristics only; output still passes the same schema and post-pass.
import type { Provider } from "./extract";
import type { ExtractionT, ItemT } from "@/lib/extraction/schema";
import { isNotPerson, resolveName } from "@/lib/extraction/people";
import { teamOf } from "@/lib/people/teams";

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
const SOMEONE = /\b(somebody|someone|we) should\b/i;
// Headings whose bullets are all tasks, even with no "will" in them.
const TASK_HEADING = /\b(next steps?|action items?|to ?dos?|follow[- ]?ups?|open items|assigned|tasks?|immediate|short[- ]term|this week|next week)\b/i;
const DUE_EXTRA = /\b(?:by\s+(\d{1,2}\/\d{1,2})(?![\d/]|\s+of\b)|(?:by\s+)?(EOW|EOM|end of next week|end of (?:the |this )?week|end of (?:the |this )?month|next week|tomorrow|today))\b/i;
// An event with no date on it ("before demo day", "by launch"): kept as the words, so the card can ask for a date and say why.
const VAGUE_DUE = /\b(?:by|before|until|ahead of)\s+(?:the\s+)?(?:(?:demo|launch|submission|kickoff|go-live|go live|deadline|offsite|board meeting|all-hands|all hands|review)(?:\s+(?:day|date|deadline|meeting))?)\b/i;
// A heading that dates everything under it: "By Friday:", "Next week:", "Immediate (today):", "Short-term (by launch):".
const HEADING = /^(?:#{1,6}\s+|(?:[-*]|\d+[.)])\s+)?([^:]{1,60}):\s*$/;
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
  // "Kofi to record the video" and "Kofi already drafted the deck and will finalize it": the task is what comes after.
  const toDo = clauses.find((c) => /^(?:[A-Z][a-z]+ ){1,2}to\s+[a-z]/.test(c));
  const andWill = clauses.find((c) => /^(?:[A-Z][a-z]+ ){1,2}[a-z].*?\b(?:and|then) will\s+[a-z]/.test(c));
  const anyone = clauses.find((c) => /^(?:someone|somebody|we)\s+(?:should|needs? to|will|must)\s+[a-z]/i.test(c));
  // "Dana Ortiz sends it": a present-tense verb after a name, made plain ("Send it").
  // "Team members claim tasks" is a group doing something, not a name and a verb.
  const doing = clauses.map((c) => c.match(/^((?:[A-Z][a-z]+ ){1,2})([a-z]{2,}[^s\W]s)\s+(.+)$/)).find((m) => m && !/^(?:is|was|has|does)$/.test(m[2]) && !isNotPerson(m[1].trim()) && !/^(?:members|people|managers|leads|folks)$/.test(m[2]))?.slice(1);
  let t: string;
  if (own) t = own.replace(/^.*?\b(?:I'll|I will|I can)\s+/, "");
  else if (named) t = named.replace(/^(?:[A-Z][a-z]+ ){1,2}(?:will|should|needs to|is going to)\s+/, "");
  else if (toDo) t = toDo.replace(/^(?:[A-Z][a-z]+ ){1,2}to\s+/, "");
  else if (andWill) t = andWill.replace(/^.*?\b(?:and|then) will\s+/, "");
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
  roster: readonly string[] = [],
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
  // The desk's people (members, profiles, meeting attendees) come first, then the people the notes show.
  const known = [...new Set([...roster.filter((r) => !isNotPerson(r)), ...speakers, ...attendees])];
  // A name in the middle of a line counts only when it is one of those people, so a topic like "Open Enrollment" never becomes an owner.
  // Matching is by full name, first name, last name or short form ("Mo", "Jas"), and only when exactly one person fits.
  const knownPerson = (n: string) => resolveName(n, known) ?? undefined;
  // Any name the reader picks: never a tool, an AI or a team ("Claude", "Code", "Payroll"). With people on record, it must be one of them.
  const person = (n: string | null | undefined): string | null => {
    if (!n || isLabel(n) || isNotPerson(n)) return null;
    const k = knownPerson(n);
    if (k) return k;
    // Two known people share the name ("Sam Okafor", "Sam Lee"): keep it as said, and a person picks which Sam.
    if (!n.includes(" ") && known.filter((k) => k.split(" ")[0] === n).length > 1) return n;
    return known.length ? null : fullName(n);
  };
  // State carried down the notes by headings: "- Ines:" owns the bullets under it; "By Friday:" dates them.
  let sectionOwner: string | null = null;
  let sectionLabel: string | null = null; // the heading's own words ("Fakhruddin"), kept as the owner's evidence
  let sectionDue: string | null = null;
  let taskSection = false;
  for (const rawLine of lines) {
    const line = rawLine.replace(/\*\*/g, "");
    // A heading is short and commits to nothing: "Leo will send the offer by Friday:" is a task, not a heading.
    const headMatch = !SPEAKER.test(line) || /^[-*#\d]/.test(line) ? line.match(HEADING) : null;
    const head = headMatch && headMatch[1].replace(/\([^)]*\)/g, "").trim().split(/\s+/).length <= 6 && !/\b(?:will|I'll|we'll|'ll|can you|could you|needs? to|has to|have to)\b/i.test(headMatch[1]) ? headMatch : null;
    if (head) {
      const label = head[1].replace(/^[-*]\s*/, "").trim();
      const who = PERSON.test(label) ? person(label) : null;
      if (who) { sectionOwner = who; sectionLabel = label; continue; }
      const inner = label.match(/\(([^)]*)\)/)?.[1] ?? label;
      const d = inner.match(DUE) ?? inner.match(BARE_DAY) ?? inner.match(DUE_EXTRA) ?? inner.match(VAGUE_DUE);
      // "(by launch)" names an event with no date: kept as words, so the card asks for a date and says why.
      const dated = d ? d[0].trim() : /^(?:by|before)\s/i.test(inner) ? inner.trim() : null;
      sectionOwner = null;
      sectionDue = dated;
      taskSection = !!dated || TASK_HEADING.test(label) || (taskSection && !/^#/.test(line));
      continue;
    }
    if (/^#/.test(line)) { sectionOwner = null; sectionDue = null; taskSection = TASK_HEADING.test(line); continue; }
    // A prose or transcript line (not a bullet) ends a heading's section: its owner and its date stop here.
    if (!/^(?:[-*]|\d+[.)])\s/.test(line)) { sectionOwner = null; sectionDue = null; taskSection = false; }
    const sp = speakerOf(line);
    const speaker = sp ? sp[1] : null;
    const body = sp ? sp[2] : line;
    // "Print the booth banner (Jas)": a meeting tool's task with its owner in brackets at the end.
    const tagged = !speaker && body.length <= 500 ? body.match(/^(?:[-*]\s*)?(.{6,}?)\s*\(([A-Z][\p{L}'-]+(?: [A-Z][\p{L}'-]+)?)\)\s*$/u) : null;
    const taggedOwner = tagged ? person(tagged[2]) : null;
    // A short bullet is one thought ("laptops for Jan starts?? no one took it"), so it stays whole.
    const bullet = !speaker && /^[-*]\s/.test(line) && line.length <= 160;
    const sentences = (bullet ? [body] : body.split(/(?<=[.!?])\s+/))
      // "Kofi to record the video; Nadia will signal when to redo it" is two tasks for two people.
      .flatMap((x) => { const parts = x.split(/;\s+/); return parts.length > 1 && parts.filter((q) => COMMIT.test(q) || SHORT.test(q)).length > 1 ? parts : [x]; })
      .map((x) => x.trim())
      .filter((x) => x.length > 12);
    for (const s0 of sentences) {
      // A role in brackets after a name ("Nadia (project lead) will") is not part of the task.
      const s = s0.length > 500 ? s0 : (tagged && taggedOwner ? tagged[1] : s0).replace(/\s*\((?![A-Z][\p{L}'-]+\)\s*$)[^)]*\)/gu, "").replace(/\s+/g, " ").trim();
      const short = !speaker && /^[-*]\s/.test(line) && SHORT.test(s);
      const someone = SOMEONE.test(s);
      // Under an owner's heading, or "Name: task", or a task tagged "(Name)", every bullet is a task.
      const inline = !speaker ? s.match(/^(?:(?:[-*]|\d+[.)])\s*)?([A-Z][\p{L}'-]+(?: [A-Z][\p{L}'-]+)?):\s+[a-z]/u) : null;
      const inlineOwner = inline ? person(inline[1]) : null;
      // A numbered line under "Open items" is usually a topic ("1. Pitch deck finalization"), so only a dash bullet counts by section alone.
      const owned = !speaker && /^(?:[-*]|\d+[.)])\s/.test(line) && (!!sectionOwner || !!inlineOwner || !!taggedOwner || (taskSection && /^[-*]\s/.test(line)));
      if ((!COMMIT.test(s) && !short && !someone && !owned) || items.length >= 40) continue;
      // "yeah I can do that" agrees to someone else's ask; it is not a new task.
      if (speaker && /^(yeah|yes|yep|sure|ok)\b/i.test(s) && !/\b(I'll|I will)\b/.test(s) && s.split(/\s+/).length <= 8) continue;
      let owner: string | null = null;
      let evidence: string | null = null;
      if (someone || /\b(no one|nobody) took it\b/i.test(s)) owner = null;
      else if (speaker && /\b(I'll|I will)\b/.test(s)) owner = speaker;
      else {
        const asked = s.match(/\b([A-Z][a-z]+),\s+(?:can|could|would|will) you\b/);
        const shortOwner = s.match(/\b([A-Z][a-z]+) (?:owns|posting|is on it|to [a-z]+)\b/);
        const lead = s.match(OWNER)?.[1];
        // "Payroll will send the codes": no person, but the notes hand the job to a named team. The team owns it until a person is picked.
        const teamLead = teamOf(s.match(/^(?:[-*]\s*)?((?:the |our )?[A-Z][A-Za-z]+(?: team)?)\s+(?:will|to|owns|needs to|should|must|is going to)\b/)?.[1]) ?? undefined;
        const midName = s.match(MID_OWNER)?.[1];
        const mid = midName && !isLabel(midName) ? knownPerson(midName) : undefined;
        // "Kofi already drafted the deck and will finalize it": a known person opens the sentence and commits later in it.
        // Only when the next word says the name is a doer ("Kofi already drafted"), so "Mark the handbook ... and will" stays nobody's.
        const opener = s.match(/(?:^|[.;]\s+)(?:[-*]\s*)?(?:[A-Z][a-z]+(?: [a-z]+)?:\s+)?([A-Z][\p{L}'-]+(?: [A-Z][\p{L}'-]+)?) (?:already|also|just|still|then|has|have|had|[a-z]{2,}ed)\b[^.;]*?\b(?:will|'ll|is going to)\b/u)?.[1];
        // "Ricky prepares the Loom": a known person and a present-tense verb.
        const doer = s.match(/^(?:[-*]\s*)?([A-Z][\p{L}'-]+(?: [A-Z][\p{L}'-]+)?) (?!is\b|was\b|has\b|does\b)[a-z]{2,}[^s\W]s\b/u)?.[1];
        const exact = (n: string | undefined) => (n && !isLabel(n) ? resolveName(n, known, { shortForms: false }) ?? undefined : undefined);
        const opened = exact(opener) ?? exact(doer);
        // Each candidate on its own: a tool caught by one pattern ("Code to pull the repo") must not hide a person caught by another.
        owner = taggedOwner ?? inlineOwner ?? person(asked?.[1]) ?? mid ?? opened ?? person(shortOwner?.[1]) ?? person(lead) ?? teamLead ?? sectionOwner;
        if (owner && owner === sectionOwner && !taggedOwner && !inlineOwner) evidence = sectionLabel;
      }
      const extra = s.match(DUE_EXTRA);
      const vague = s.match(VAGUE_DUE);
      const due = deadline(s, DUE) ?? (extra ? [extra[1] ? `by ${extra[1]}` : extra[2]] : null) ?? deadline(s, BARE_DAY) ?? (vague ? [vague[0]] : null) ?? (sectionDue ? [sectionDue] : null);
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
          evidence: owner ? evidence ?? owner : null,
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
  // Read only above the envelope, so notes can never set their own roster.
  const head = user.split("<source")[0];
  const people = head.match(/^People on this desk \(match owners to these names\): (.+)$/m)?.[1].split(", ").filter(Boolean) ?? [];
  return { stop: "ok", output: localExtract(m ? m[1] : user, date, people) };
};
