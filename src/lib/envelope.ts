// R-Tier 1. Untrusted text (pasted notes, transcripts) reaches the model only inside <source>.
// Any text that could open or close the envelope is neutralized so instructions inside notes stay data.

/** Largest notes payload we send to the model. Larger input is refused before any call. */
export const MAX_NOTES_CHARS = 30000;

export class NotesTooLongError extends Error {
  constructor(public readonly length: number) {
    super(`Notes are ${length} characters; the limit is ${MAX_NOTES_CHARS}.`);
    this.name = "NotesTooLongError";
  }
}

/**
 * Wrap untrusted text in the source envelope.
 * Contract:
 * - Output starts with `<source` and ends with `</source>`; exactly one opening and one closing tag appear.
 * - Any `<source`, `</source` (any case, with optional whitespace or attributes) in `text` is escaped so it cannot close or reopen the envelope.
 * - `label`, when given, appears as an attribute value with quotes and angle brackets escaped.
 * - Throws NotesTooLongError when text.length > MAX_NOTES_CHARS.
 * - Text is NFKC-normalized and zero-width characters are removed, so look-alike tags are escaped too.
 * - The rest of the text is otherwise unchanged (a reader can recover the words).
 */
export function wrapSource(text: string, opts: { label?: string } = {}): string {
  if (text.length > MAX_NOTES_CHARS) throw new NotesTooLongError(text.length);
  // Zero-width characters and fullwidth look-alikes could read as a tag to a model, so normalize first.
  const flat = text.normalize("NFKC").replace(/[\u200B-\u200D\u2060\uFEFF\u00AD]/g, "");
  const body = flat.replace(/<(\s*\/?\s*source\b)/gi, "&lt;$1");
  const attr = opts.label === undefined ? "" : ` label="${escapeAttr(opts.label)}"`;
  return `<source${attr}>\n${body}\n</source>`;
}

function escapeAttr(v: string): string {
  return v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
