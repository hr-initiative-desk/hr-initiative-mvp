// Room dictation states, end to end in a real browser, against a running site (default: the live Vercel link).
// Usage: node scripts/e2e-room.mjs [url]. The browser's speech service is replaced by a scripted fake, because headless Chromium
// has no Google speech backend: this checks our buttons, states, restarts and error messages, not Google's transcription.
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.argv[2] ?? process.env.E2E_URL ?? "https://hr-initiative-mvp.vercel.app";
const results = [];
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };

const FAKE = () => {
  const recs = [];
  class FakeRec {
    constructor() { this.active = false; this.onresult = null; this.onend = null; this.onerror = null; recs.push(this); }
    start() { if (this.active) throw new Error("already started"); this.active = true; }
    stop() { if (!this.active) return; this.active = false; setTimeout(() => this.onend && this.onend(), 20); }
    abort() { this.aborted = (this.aborted || 0) + 1; this.active = false; setTimeout(() => this.onend && this.onend(), 5); }
  }
  window.SpeechRecognition = FakeRec;
  const last = () => recs[recs.length - 1];
  window.__say = (t, i) => { const r = i == null ? last() : recs[i]; if (r.onresult) r.onresult({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: t } }] }); };
  window.__silence = () => recs.forEach((r) => { if (r.active) { r.active = false; r.onend && r.onend(); } });
  window.__err = (e) => { if (last().onerror) last().onerror({ error: e }); };
  window.__active = () => recs.filter((r) => r.active).length;
  window.__count = () => recs.length;
};

async function run(browser, width) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(FAKE);
  await page.goto(`${BASE}/room`, { waitUntil: "networkidle" });
  const tag = `${width} px`;
  const lines = page.locator("ol[aria-live] > li");
  const dict = page.locator("button[data-state]").filter({ hasText: /Dictat/ });

  check(`${tag}: guest sees notes-only start, no live join`, (await page.getByRole("button", { name: "Join and agree" }).count()) === 0 && (await page.getByRole("button", { name: "Start taking notes" }).count()) === 1);
  check(`${tag}: room copy no longer claims nothing leaves the browser`, (await page.getByText("Nothing leaves your browser").count()) === 0);
  await page.getByRole("button", { name: "Start taking notes" }).click();

  check(`${tag}: dictation starts off`, (await dict.getAttribute("data-state")) === "off");
  await dict.click();
  check(`${tag}: pressing Dictate turns it on, with a Listening status`, (await dict.getAttribute("data-state")) === "on" && (await page.getByRole("status").filter({ hasText: "Listening" }).count()) === 1);
  check(`${tag}: one recognizer running`, (await page.evaluate(() => window.__active())) === 1);

  await page.evaluate(() => window.__say("check check doing a test"));
  await page.waitForTimeout(150);
  check(`${tag}: a spoken line appears`, (await lines.count()) === 1 && (await lines.first().innerText()).includes("check check doing a test"));

  await page.evaluate(() => window.__silence());
  await page.waitForTimeout(100);
  check(`${tag}: after a pause it keeps listening (restart)`, (await page.evaluate(() => window.__active())) === 1);
  await page.evaluate(() => window.__say("second sentence after a pause"));
  await page.waitForTimeout(150);
  check(`${tag}: lines keep coming after the restart`, (await lines.count()) === 2);

  // Fast off and on must never leave two recognizers, and a late result from the old one must be dropped.
  await dict.click(); await dict.click();
  await page.waitForTimeout(150);
  check(`${tag}: fast off and on leaves exactly one recognizer`, (await page.evaluate(() => window.__active())) === 1, `${await page.evaluate(() => window.__active())} active`);
  await page.evaluate(() => window.__say("late words from the old recognizer", 0));
  await page.waitForTimeout(150);
  check(`${tag}: a late result from a stopped recognizer is dropped`, (await lines.count()) === 2);

  await dict.click();
  await page.waitForTimeout(100);
  check(`${tag}: Stop turns dictation off and stops listening`, (await dict.getAttribute("data-state")) === "off" && (await page.evaluate(() => window.__active())) === 0);
  await page.evaluate(() => window.__say("words after stop"));
  await page.waitForTimeout(100);
  check(`${tag}: nothing is captured after Stop`, (await lines.count()) === 2);

  // A blocked microphone explains itself.
  await dict.click();
  await page.evaluate(() => window.__err("not-allowed"));
  await page.waitForTimeout(150);
  check(`${tag}: blocked mic shows a plain message and turns dictation off`, (await page.getByRole("alert").filter({ hasText: "microphone is blocked" }).count()) === 1 && (await dict.getAttribute("data-state")) === "off");
  check(`${tag}: no restart loop after a fatal error`, (await page.evaluate(() => window.__active())) === 0);

  // Typing still works, and there is no small cap on lines.
  const box = page.getByLabel("Type a note");
  for (let i = 0; i < 30; i++) { await box.fill(`typed line ${i}`); await box.press("Enter"); }
  check(`${tag}: typed lines keep adding past 30`, (await lines.count()) === 32, `${await lines.count()} lines`);
  check(`${tag}: Tidy and Send buttons are there`, (await page.getByRole("button", { name: "Tidy with AI" }).count()) === 1 && (await page.getByRole("button", { name: /^Send \d+ lines to the desk$/ }).count()) === 1);
  check(`${tag}: no page errors`, errors.length === 0, errors.join(" | "));
  await page.screenshot({ path: `/tmp/room-${width}.png`, fullPage: true });
  await page.close();
}

const browser = await chromium.launch();
try { for (const w of [1280, 390]) await run(browser, w); } finally { await browser.close(); }
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed} of ${results.length} passed`);
process.exit(failed ? 1 : 0);
