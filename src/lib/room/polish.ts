// Polish on send. The model may fix punctuation, capitals and obvious speech-to-text slips, nothing else. Its output is only a
// proposal: it is checked line by line here, and a person chooses whether to use it. Pure, so it is tested without a network.
import { z } from "zod";
import { wrapSource } from "@/lib/envelope";
import { MAX_LINE, clean } from "@/lib/room/transcript";

export const Polished = z.object({ lines: z.array(z.string().max(MAX_LINE * 2)).max(200) });
export type PolishRow = { original: string; polished: string; changed: boolean };

/** User message for the model: the lines, numbered, inside the source envelope so words in them stay data. */
export function buildPolishMessage(lines: string[]): string {
  return wrapSource(lines.map((l, i) => `${i + 1}. ${clean(l)}`).join("\n"), { label: "dictated lines" });
}

const words = (s: string) => s.toLowerCase().match(/[a-z']+/g) ?? [];
const digits = (s: string) => s.match(/\d+/g) ?? [];

/** Accept a tidied line only if it still says the same thing. Anything else keeps the original words. */
function sameThing(original: string, polished: string): boolean {
  const o = words(original), p = words(polished);
  if (!p.length || !o.length) return false;
  if (p.length > o.length * 1.5 + 2 || p.length < o.length * 0.6) return false;
  const known = new Set(digits(original));
  if (digits(polished).some((d) => !known.has(d))) return false;
  const seen = new Set(o);
  return p.filter((w) => seen.has(w)).length / p.length >= 0.7;
}

/** One row per original line. A wrong number of lines from the model means no line is changed. */
export function checkPolished(original: string[], polished: string[]): PolishRow[] {
  const aligned = polished.length === original.length;
  return original.map((orig, i) => {
    const same: PolishRow = { original: orig, polished: orig, changed: false };
    if (!aligned) return same;
    const p = clean(polished[i] ?? "");
    if (!p || p === orig || !sameThing(orig, p)) return same;
    return { original: orig, polished: p, changed: true };
  });
}
