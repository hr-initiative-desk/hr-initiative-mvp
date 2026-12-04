// An item a person types by hand (the AI is down, or they just want to). It goes through the same path as an AI proposal:
// saved as a proposal, checked by the sensitivity net, and approved by a person before it reaches the board.
import type { Proposal } from "./postpass";
import type { ItemT } from "./schema";
import { scanSensitivity } from "@/lib/sensitivity";

export type HandInput = { title: string; ownerName?: string | null; dueDate?: string | null; hrFunction?: ItemT["hr_function"] };

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const clean = (s: string | null | undefined, max: number) => (s ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** The notes saved with a hand item, so its owner and date are grounded in text the person wrote. */
export function handNotes(input: HandInput): string {
  const lines = [clean(input.title, 90)];
  const owner = clean(input.ownerName, 80);
  if (owner) lines.push(`Owner: ${owner}`);
  if (input.dueDate && ISO.test(input.dueDate)) lines.push(`Due: ${input.dueDate}`);
  return lines.join("\n");
}

export function handProposal(input: HandInput): Proposal {
  const title = clean(input.title, 90);
  if (!title) throw new Error("A title is needed");
  const owner = clean(input.ownerName, 80) || null;
  const due = input.dueDate && ISO.test(input.dueDate) ? input.dueDate : null;
  const scan = scanSensitivity([title, owner ?? ""].join("\n"));
  const sealed = scan.categories.length > 0;
  return {
    temp_id: "hand-1",
    title,
    detail: null,
    source_quote: title,
    hr_function: input.hrFunction ?? "OPS",
    owner: { name: owner, status: owner ? "stated" : "missing", evidence: owner ? `Owner: ${owner}` : null },
    due: { date: due, raw: due, status: due ? "stated" : "missing" },
    sensitivity: {
      level: sealed ? "sealed" : "standard",
      categories: [...new Set(scan.categories)],
      reason: sealed ? "Typed by hand; the safety net found sensitive words." : "Typed by hand.",
    },
    rasci: { responsible: owner, approve: null, consult: [], support: [], inform: [], basis: "stated" },
    flags: sealed ? ["sealed_by_net"] : [],
  };
}
