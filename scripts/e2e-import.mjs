// Intake file import, end to end in a real browser: VTT, Tactiq TXT, a Granola style CSV with two meetings, a refused PDF, and Put back.
// Usage: node scripts/e2e-import.mjs [url] [shotDir]. Reads files in the browser only; never presses Read the notes.
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.argv[2] ?? process.env.E2E_URL ?? "https://hr-initiative-mvp.vercel.app";
const SHOTS = process.argv[3] ?? null;
const results = [];
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };
const file = (name, text, mimeType = "text/plain") => ({ name, mimeType, buffer: Buffer.from(text) });

const VTT = "WEBVTT\n\n1\n00:00:01.000 --> 00:00:04.000\n<v Dana Reyes>Priya will send the deduction table on Monday.</v>\n\n2\n00:00:04.500 --> 00:00:07.000\n<v Dana Reyes>I will finish the benefits FAQ by Dec 12.</v>\n";
const TXT = "00:00:05.120 Sam Okafor: Morning everyone.\n00:00:09.000 Jordan Kim: I will set up the review reminders by Dec 14.\n00:00:15.000 Sam Okafor: Thanks Jordan.\n";
const CSV = 'Title,Created At,Summary,Transcript\n"Q1 hiring sync",2026-12-02T15:00:00Z,"Short","Elena: I will post the three support roles by Dec 9."\n"Handbook refresh",2026-11-30,"Maya will finish the legal read by Dec 2.",""\n';

async function run(browser, width) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${BASE}/intake`, { waitUntil: "networkidle" });
  const tag = `${width} px`;
  const notes = page.getByLabel(/notes/i).and(page.locator("textarea"));
  const title = page.locator('input:not([type=date]):not([type=file])').first();
  const input = page.locator('input[type=file]');
  const status = page.locator('[role=status]', { hasText: /Imported|meetings|cannot|over 2 MB/ });

  await notes.fill("My own typed notes.");
  await input.setInputFiles(file("Benefits sync 2026-12-03.vtt", VTT, "text/vtt"));
  await page.waitForTimeout(200);
  const v = await notes.inputValue();
  check(`${tag}: VTT import cleans timings and keeps the speaker`, v === "Dana Reyes: Priya will send the deduction table on Monday. I will finish the benefits FAQ by Dec 12.", v.slice(0, 80));
  check(`${tag}: empty title filled from the file name`, (await title.inputValue()) === "Benefits sync");
  check(`${tag}: status says what was imported`, /Imported "Benefits sync/.test(await status.textContent()));
  await page.getByRole("button", { name: "Put back my notes" }).click();
  check(`${tag}: Put back restores the typed notes`, (await notes.inputValue()) === "My own typed notes.");

  await input.setInputFiles(file("Tactiq transcript.txt", TXT));
  await page.waitForTimeout(200);
  check(`${tag}: Tactiq TXT drops time stamps`, (await notes.inputValue()).startsWith("Sam Okafor: Morning everyone.\nJordan Kim: I will set up"));

  await input.setInputFiles(file("granola-export.csv", CSV, "text/csv"));
  await page.waitForTimeout(200);
  const pick = page.getByLabel("Pick a meeting to import");
  check(`${tag}: CSV with two meetings offers a picker`, (await pick.locator("option").count()) === 3);
  if (SHOTS && width === 1280) await page.locator("section", { has: page.locator("input[type=file]") }).last().screenshot({ path: `${SHOTS}/import-picker-1280.png` });
  await pick.selectOption({ label: "Handbook refresh, 2026-11-30" });
  await page.waitForTimeout(200);
  check(`${tag}: picked meeting falls back to its summary`, (await notes.inputValue()) === "Maya will finish the legal read by Dec 2.");

  await input.setInputFiles({ name: "deck.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") });
  await page.waitForTimeout(200);
  check(`${tag}: a PDF is refused with a plain message`, /cannot be read here/.test(await page.locator('[role=status]').filter({ hasText: "cannot" }).textContent()));
  check(`${tag}: the refused file left the notes alone`, (await notes.inputValue()) === "Maya will finish the legal read by Dec 2.");
  if (SHOTS) await page.locator("section", { has: page.locator("input[type=file]") }).last().screenshot({ path: `${SHOTS}/import-${width}.png` });
  check(`${tag}: no page errors`, errors.length === 0, errors.join(" | "));
  await page.close();
}

const browser = await chromium.launch();
try { for (const w of [1280, 390]) await run(browser, w); } finally { await browser.close(); }
const passed = results.filter(Boolean).length;
console.log(`\n${passed} of ${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
