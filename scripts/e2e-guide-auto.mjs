// The AI help dial at Auto (renamed from Line up): Sprig's walk knows it is at Auto. Mo, 2026-12-06: with Sprig daily
// on and AI help already at the top, the walk asked him to press a button and then said "at Line up I would do it for
// you". This checks a saved "auto" value reads as Auto, the walk never tells someone at Auto to switch to Auto, its
// words and voice never ask them to press a step Sprig presses, and Stop says the step is now theirs.
// Usage: node scripts/e2e-guide-auto.mjs [url]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.argv[2] ?? "http://localhost:3000";
const results = [];
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };
const FAKES = () => {
  window.__spoken = [];
  const synth = { speaking: false, getVoices: () => [], cancel() {}, speak(u) { window.__spoken.push(u.text); setTimeout(() => u.onend && u.onend(), Math.min(1200, u.text.length * 15)); } };
  Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
  // Which of the approve step's three states ever showed (the landed one moves on by itself after a few seconds).
  window.__seen = new Set();
  new MutationObserver(() => {
    for (const a of ["data-guide-auto", "data-guide-landed"]) if (document.querySelector(`[data-testid="guide-card"] [${a}]`)) window.__seen.add(a);
    const w = document.querySelector('[data-testid="guide-card"] [data-guide-why]');
    if (w) window.__seen.add(`why:${w.getAttribute("data-guide-why")}`);
    const c = document.querySelector('[data-testid="guide-card"]');
    if (c && (document.querySelector('[data-testid="guide-card"] [data-guide-auto], [data-testid="guide-card"] [data-guide-landed]')) && /Your turn|Press Approve to/.test(c.innerText)) window.__seen.add("asked");
  }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
};

async function run(browser, width) {
  const tag = `${width} px`;
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await ctx.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(FAKES);
  await page.route("**/api/speak", (r) => (r.request().method() === "GET" ? r.fulfill({ json: { voice: "browser" } }) : r.fulfill({ status: 503, body: "" })));
  await page.goto(`${BASE}/?demo=1`, { waitUntil: "networkidle" });

  // Pick Fill in once to learn this person's storage key, then write the new spelling "auto" by hand and reload.
  const dial = page.locator('[data-agentic="fill"]').locator("visible=true").first();
  await dial.waitFor({ timeout: 30_000 });
  await dial.click();
  const key = await page.evaluate(() => Object.keys(localStorage).find((k) => k.startsWith("hrid-agentic-v1:")));
  check(`${tag}: the dial saves per person`, !!key, key ?? "");
  await page.evaluate((k) => localStorage.setItem(k, "auto"), key);
  await page.reload({ waitUntil: "networkidle" });
  await page.locator('[data-agentic="lineup"][aria-checked="true"]').locator("visible=true").first().waitFor({ timeout: 15_000 }).catch(() => {});
  check(`${tag}: a saved "auto" reads as Auto, not the default`, (await page.locator('[data-agentic="lineup"][aria-checked="true"]').locator("visible=true").count()) === 1);
  const bodyText = await page.locator("body").innerText();
  check(`${tag}: the dial says Auto, never Line up`, /Auto/.test(await page.locator('[role="radiogroup"]:has([data-agentic])').locator("visible=true").first().innerText()) && !/Line up/.test(bodyText), bodyText.slice(Math.max(0, bodyText.indexOf("Line up") - 80), bodyText.indexOf("Line up") + 40));
  check(`${tag}: the saved value is written back as lineup`, (await page.evaluate((k) => localStorage.getItem(k), key)) === "lineup");

  // Another tab moves the dial: this one follows without a reload.
  const other = await ctx.newPage();
  await other.goto(`${BASE}/?demo=1`, { waitUntil: "networkidle" });
  await other.locator('[data-agentic="suggest"]').locator("visible=true").first().click();
  await page.locator('[data-agentic="suggest"][aria-checked="true"]').locator("visible=true").first().waitFor({ timeout: 5000 }).catch(() => {});
  check(`${tag}: a dial moved in another tab is followed here`, (await page.locator('[data-agentic="suggest"][aria-checked="true"]').locator("visible=true").count()) === 1);
  await other.locator('[data-agentic="lineup"]').locator("visible=true").first().click();
  await page.locator('[data-agentic="lineup"][aria-checked="true"]').locator("visible=true").first().waitFor({ timeout: 5000 }).catch(() => {});
  await other.close();

  // The approve walk at Auto.
  const sw = page.getByRole("switch", { name: /Sprig daily/ }).locator("visible=true");
  await sw.click();
  const picker = page.getByTestId("guide-picker");
  await picker.waitFor({ timeout: 15_000 });
  await picker.getByRole("button", { name: /^Say yes to a proposal/ }).click();
  await page.waitForURL("**/intake", { timeout: 15_000 });
  const card = page.getByTestId("guide-card");
  // The approve step shows one of three things at Auto; catch whichever appears (the landed one moves on by itself).
  const seen = card.locator("[data-guide-auto], [data-guide-why], [data-guide-landed]").first();
  await seen.waitFor({ timeout: 60_000 }).catch(() => {});
  await page.waitForTimeout(500);
  const seenNow = await page.evaluate(() => [...window.__seen]);
  const auto = await card.locator("[data-guide-auto]").count();
  const landed = seenNow.includes("data-guide-landed") ? 1 : 0;
  const text = await card.innerText();
  check(`${tag}: at Auto the approve step is Sprig's countdown, a card that always waits, or already landed by Auto`, seenNow.includes("data-guide-auto") || seenNow.includes("why:always") || landed === 1, seenNow.join(","));
  check(`${tag}: at Auto the card never says "Your turn" or "Press Approve" for a step Sprig or Auto does`, !seenNow.includes("asked"));
  check(`${tag}: a card Auto just landed is never called "always waits for you"`, !(landed && seenNow.includes("why:always")), seenNow.join(","));
  check(`${tag}: at Auto the walk never offers to switch to Auto`, (await card.locator("[data-guide-auto-switch]").count()) === 0 && !/At Auto I would/.test(text));
  if (landed) {
    await page.locator('[data-testid="guide-step"]', { hasText: /Step 5 of/ }).waitFor({ timeout: 30_000 }).catch(() => {});
    check(`${tag}: when Auto already landed them, the walk moves on by itself`, (await page.locator('[data-testid="guide-step"]', { hasText: /Step 5 of/ }).count()) === 1);
  }
  if (auto) {
    check(`${tag}: the words say Sprig presses it, not the person`, /You're at Auto, so I'll press Approve/.test(text) && !/Your turn/.test(text), text.slice(0, 120));
    await card.getByRole("button", { name: /Stop, I'll do it/ }).click();
    await card.locator('[data-guide-why="stopped"]').waitFor({ timeout: 5000 }).catch(() => {});
    check(`${tag}: after Stop the step is plainly the person's, with no "at Auto I would"`, (await card.locator('[data-guide-why="stopped"]').count()) === 1 && !/At Auto I would/.test(await card.innerText()));
  }
  await page.waitForTimeout(1500);
  const spoken = await page.evaluate(() => window.__spoken);
  check(`${tag}: nothing spoken at Auto says "at Line up" or tells you to switch to Auto`, !spoken.some((t) => /Line up|At Auto I would|set AI help to Auto/.test(t)), spoken.filter((t) => /Auto/.test(t)).join(" | ").slice(0, 200));
  check(`${tag}: no page errors`, errors.length === 0, errors.join("; "));
  await ctx.close();
}

const browser = await chromium.launch();
try { for (const w of [1280, 390]) await run(browser, w); } finally { await browser.close(); }
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
