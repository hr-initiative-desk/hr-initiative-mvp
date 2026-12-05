// Polish on send. The model may fix punctuation and capitals, nothing else. Its output is only a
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

// A tidy may change only punctuation, capitals and apostrophes. Comparing the words one by one, in order, means a dropped "not",
// swapped names, or a changed number or day cannot get through, whatever the model does.
const tokens = (s: string) => s.toLowerCase().replace(/'/g, "").match(/[a-z0-9]+/g) ?? [];
/** Models sometimes echo the "1. " the prompt numbered the lines with. */
const unnumber = (s: string) => s.replace(/^\s*\d+[.)]\s+/, "");

function sameThing(original: string, polished: string): boolean {
  const o = tokens(original), p = tokens(polished);
  return o.length > 0 && o.length === p.length && o.every((w, i) => w === p[i]);
}

/** One row per original line. A wrong number of lines from the model means no line is changed. */
export function checkPolished(original: string[], polished: string[]): PolishRow[] {
  const aligned = polished.length === original.length;
  return original.map((orig, i) => {
    const same: PolishRow = { original: orig, polished: orig, changed: false };
    if (!aligned) return same;
    const p = clean(unnumber(polished[i] ?? ""));
    if (!p || p === orig || !sameThing(orig, p)) return same;
    return { original: orig, polished: p, changed: true };
  });
}
