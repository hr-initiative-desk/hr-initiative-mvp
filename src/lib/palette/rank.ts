// Command palette logic, kept pure so it is tested without a browser. Ranking idea from the Builder Journal's
// searchRank and solo-recruit-os's global search; key handling from their AppLayout shortcuts.

export type CommandGroup = "do" | "go" | "item" | "person";
export type Command = { id: string; label: string; group: CommandGroup; keywords?: string[]; hint?: string };

/** Actions first: the palette is for doing, then going, then finding. */
const GROUP_ORDER: CommandGroup[] = ["do", "go", "item", "person"];
const MAX = 30;

/** Letters of the query appear in order inside the text ("bfaq" in "benefits faq"). */
function fuzzy(q: string, text: string): boolean {
  let i = 0;
  for (const ch of text) if (ch === q[i] && ++i === q.length) return true;
  return false;
}

/** 4 label starts with the query, 3 a word in the label does, 2 the label contains it, 1 a keyword does, 0.5 fuzzy. */
function score(q: string, c: Command): number {
  const label = c.label.toLowerCase();
  if (label.startsWith(q)) return 4;
  if (label.split(/\s+/).some((w) => w.startsWith(q))) return 3;
  if (label.includes(q)) return 2;
  if ((c.keywords ?? []).some((k) => k.toLowerCase().includes(q))) return 1;
  if (fuzzy(q.replace(/\s+/g, ""), label.replace(/\s+/g, ""))) return 0.5;
  return 0;
}

export function rankCommands(query: string, commands: Command[]): Command[] {
  const q = query.trim().toLowerCase();
  const byGroup = (a: Command, b: Command) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group);
  if (!q) return [...commands].sort(byGroup).slice(0, MAX);
  return commands
    .map((c, i) => ({ c, i, s: score(q, c) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || byGroup(a.c, b.c) || a.i - b.i)
    .slice(0, MAX)
    .map((x) => x.c);
}

/** Cmd+K on a Mac, Ctrl+K elsewhere. Works inside text fields too, as in every app people already know. */
export function isPaletteKey(e: KeyboardEvent): boolean {
  return (e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "k";
}

/** Single-key shortcuts must never fire while someone is typing. */
export function isEditable(t: EventTarget | null): boolean {
  if (!t || typeof t !== "object") return false;
  const el = t as { tagName?: string; isContentEditable?: boolean };
  return el.isContentEditable === true || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName ?? "");
}

/** "g" then a letter jumps to a page, as in Gmail and GitHub. */
export const CHORDS: Record<string, string> = { t: "/", i: "/intake", w: "/work", p: "/people", r: "/room", s: "/settings" };
export const chordTarget = (key: string): string | null => CHORDS[key.toLowerCase()] ?? null;
