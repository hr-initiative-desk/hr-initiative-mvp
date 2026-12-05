// Extraction eval runner. `npm run eval` scores the built-in reader at zero cost.
// `EVAL_READER=claude npm run eval` (or openai) runs a paid model with the server key from your environment: manual only.
// Each run writes evals/results/<date>_<reader>_<prompt version>.md and .json (append only, never overwritten).
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";
import { runExtraction, type Provider } from "@/lib/ai/extract";
import { localProvider } from "@/lib/ai/local";
import { SEED_MEETING } from "@/lib/data/seed";
import { parseFixtures } from "@/lib/evals/fixtures";
import { newSafetyFailures, renderReport, safetyFailureIds, scoreFixture, summarize } from "@/lib/evals/score";

const root = path.resolve(__dirname, "..");
const reader = process.env.EVAL_READER ?? "local";

async function provider(): Promise<Provider> {
  if (reader === "claude") return (await import("@/lib/ai/claude")).claudeProvider();
  if (reader === "openai") return (await import("@/lib/ai/openai")).openaiProvider();
  return localProvider;
}

test(`extraction eval (${reader})`, async () => {
  const system = readFileSync(path.join(root, "prompts/extract.md"), "utf8");
  const prompt = system.match(/^version:\s*(\S+)/m)?.[1] ?? "unversioned";
  const fixtures = parseFixtures(readFileSync(path.join(root, "evals/fixtures/all-fixtures.md"), "utf8"), SEED_MEETING.notes);
  const p = await provider();
  const scores = [];
  for (const f of fixtures) scores.push(scoreFixture(f, await runExtraction({ notes: f.notes, meetingDate: f.meetingDate, knownPeople: f.roster }, p, system)));

  const when = new Date().toISOString().slice(0, 19).replace(/:/g, "");
  const base = path.join(root, "evals/results", `${when}_${reader}_${prompt}`);
  const report = renderReport({ reader, prompt, when, scores });
  if (!existsSync(`${base}.md`)) {
    writeFileSync(`${base}.md`, report);
    writeFileSync(`${base}.json`, JSON.stringify({ reader, prompt, when, summary: summarize(scores), safetyFailures: safetyFailureIds(scores), scores }, null, 2));
  }
  console.log(report);
  // A paid reader must clear the full safety bar. The built-in reader may fail only its known list (evals/baseline.json).
  const known: string[] = reader === "local" ? (JSON.parse(readFileSync(path.join(root, "evals/baseline.json"), "utf8")).local?.knownSafetyFailures ?? []) : [];
  expect(newSafetyFailures(scores, known), `safety failures: ${safetyFailureIds(scores).join(" | ")}`).toEqual([]);
});
