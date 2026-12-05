// Built-in reader for demos with no model key. Sentence heuristics only; output still passes the same schema and post-pass.
import type { Provider } from "./extract";
import type { ExtractionT, ItemT } from "@/lib/extraction/schema";

const COMMIT =
  /\b(will|I'll|we'll|can you|could you|needs? to|has to|have to|by (monday|tuesday|wednesday|thursday|friday|[A-Z][a-z]{2,8} \d{1,2}|the \d{1,2}(st|nd|rd|th)?))\b/i;
const DUE =
  /\b(by|on|before)\s+((monday|tuesday|wednesday|thursday|friday|saturday|sunday)|(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}|the\s+\d{1,2}(st|nd|rd|th)?)\b/i;
const OWNER =
  /^(?:[-*]\s*)?([A-Z][a-z]+)(?:\s+[A-Z][a-z]+)?\s*(?::|will|to|can|'ll)\b/;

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
// Capitalized words that are never a person: pronouns, verbs, labels, days and months. An owner is only ever a name from the notes.
const NOT_NAMES = new Set([
  "I", "We", "They", "You", "He", "She", "It", "This", "That", "There", "Someone", "Somebody", "Everyone", "Everybody", "Nobody", "Team", "Please",
  "So", "Ok", "Okay", "Yeah", "Yes", "Yep", "No", "Great", "Cool", "Thanks", "Then", "And", "But", "Also", "Next", "First", "Finally",
  "Need", "Needs", "Has", "Have", "Going", "Ready", "Want", "Plan", "Make", "Get", "Send", "Remember", "Note", "Action", "Decision", "Update",
  "Agenda", "Summary", "Owner", "Todo", "Follow", "Q1", "Q2", "Q3", "Q4", "AOB", "HR", "IT", "Payroll", "Legal", "Finance",
  "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday",
  "Jan", "January", "Feb", "February", "Mar", "March", "Apr", "April", "May", "Jun", "June", "Jul", "July", "Aug", "August", "Sep", "Sept", "September", "Oct", "October", "Nov", "November", "Dec", "December",
]);
const isLabel = (w: string) => w.split(" ").some((x) => NOT_NAMES.has(x));

/** The clause that holds the commitment, with "I'll" or "I will" turned into a plain task title ("I'll finish the FAQ" -> "Finish the FAQ"). */
function taskTitle(s: string): string {
  const clauses = s.split(/,\s+/);
  const own = clauses.find((c) => /\b(I'll|I will)\b/.test(c));
  if (own) {
    const t = own.replace(/^.*?\b(?:I'll|I will)\s+/, "").replace(/[.!?]+$/, "");
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  return s.replace(/^[-*]\s*/, "").replace(/[.!?]+$/, "");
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
        const pick = asked?.[1] ?? shortOwner?.[1] ?? lead ?? null;
        owner = pick && !isLabel(pick) ? fullName(pick) : null;
      }
      const extra = s.match(DUE_EXTRA);
      const due = s.match(DUE) ?? (extra ? [extra[1] ? `by ${extra[1]}` : extra[2]] : null) ?? s.match(BARE_DAY);
      const title0 = taskTitle(s.replace(/^[-*]\s*/, "").replace(/^[A-Za-z0-9 ]{2,20}:\s+/, "")).slice(0, 90);
      const title = title0.trim();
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
