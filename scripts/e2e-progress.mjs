// Reading picked meetings shows a progress bar with a Cancel, and the pick list can be hidden (Dec 5, Mo: "it just kept
// saying Reading, 1 left"). The reader is slowed with a route so the bar can be watched. Usage: npm run e2e:progress [-- url] [shots]
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] ?? process.env.E2E_URL ?? "https://hr-initiative-mvp.vercel.app";
const SHOTS = process.argv[3] ?? null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };

async function run(browser, width) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/api/extract", async (route) => { await new Promise((r) => setTimeout(r, 4000)); await route.continue(); });
  const shot = async (n) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${n}-${width}.png` }); };
  await page.goto(`${BASE}/intake`, { waitUntil: "networkidle" });
  const pick = page.getByTestId("source-pick");
  await page.locator('[data-source="granola"]').getByRole("button", { name: "Try with sample meetings" }).click();
  await pick.locator("ul li label").first().waitFor({ timeout: 15_000 });
  const before = await pick.locator("ul li label").count();
  await pick.locator("ul li label").first().click();
  await pick.getByRole("button", { name: /^Read 1 selected/ }).click();
  const bar = page.getByRole("progressbar");
  await bar.waitFor({ timeout: 5000 });
  const v1 = Number(await bar.getAttribute("aria-valuenow"));
  check(`${width}: a progress bar appears while reading`, v1 >= 3 && v1 < 100, `${v1}%`);
  check(`${width}: it says which meeting, which step and the seconds`, (await page.getByTestId("read-progress").innerText()).match(/Meeting 1 of 1[\s\S]*Step \d of 2[\s\S]*\d+ s/) !== null);
  await shot("progress");
  await page.waitForTimeout(2500);
  const v2 = Number(await bar.getAttribute("aria-valuenow"));
  check(`${width}: the bar keeps moving`, v2 > v1, `${v1}% to ${v2}%`);
  // Hide and show the list while it reads.
  await pick.getByRole("button", { name: "Hide list" }).click();
  check(`${width}: Hide list folds the list but keeps the bar`, !(await pick.locator("ul li label").first().isVisible()) && (await bar.isVisible()));
  await pick.getByRole("button", { name: /^Show list/ }).click();
  check(`${width}: Show list brings it back`, await pick.locator("ul li label").first().isVisible());
  // Cancel.
  await pick.getByRole("button", { name: "Cancel" }).click();
  await bar.waitFor({ state: "hidden", timeout: 10_000 });
  await page.waitForTimeout(500);
  check(`${width}: Cancel stops the read and the meeting stays on the list`, (await pick.locator("ul li label").count()) === before);
  check(`${width}: the page says it stopped`, (await page.getByText(/Stopped\./).count()) >= 1);
  await shot("cancelled");
  // A full read finishes and the bar goes away.
  await pick.locator("ul li label").first().click();
  await pick.getByRole("button", { name: /^Read 1 selected/ }).click();
  await bar.waitFor({ timeout: 5000 });
  await bar.waitFor({ state: "hidden", timeout: 40_000 });
  check(`${width}: a finished read removes the bar and the meeting`, (await pick.locator("ul li label").count()) === before - 1);
  check(`${width}: no page errors`, errors.length === 0, errors.join(" | "));
  await page.close();
}
const browser = await chromium.launch();
try { for (const w of [1280, 390]) await run(browser, w); } finally { await browser.close(); }
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
