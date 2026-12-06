// End-to-end check of the undo paths on the guest desk (Dec 5 audit): a skipped source meeting comes back (toast Undo and
// Skipped > Put back), a rejected proposal comes back, and a reset demo comes back. Takes screenshots for the PR.
// Usage: npm run e2e:undo [-- http://localhost:3000] [shots-folder]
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
  const shot = async (name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${width}.png` }); };
  const toast = page.locator("div.fixed", { has: page.getByRole("button", { name: /^Undo/ }) });
  await page.goto(`${BASE}/intake`, { waitUntil: "networkidle" });

  // 1. Meeting sources: sample meetings, pick one, Not now, Undo.
  const pick = page.getByTestId("source-pick");
  await page.locator('[data-source="granola"]').getByRole("button", { name: "Try with sample meetings" }).click();
  await pick.locator("li label").first().waitFor({ timeout: 15_000 });
  const before = await pick.locator("ul li label").count();
  const first = (await pick.locator("ul li label").first().innerText()).split("\n")[0];
  await pick.locator("ul li label").first().click();
  const skipBtn = pick.getByRole("button", { name: /^Not now/ });
  check(`${width}: skip button says Not now and explains itself`, (await skipBtn.count()) === 1 && (await pick.getByText(/Nothing is deleted/).count()) === 1);
  await skipBtn.click();
  await toast.waitFor({ timeout: 5000 });
  check(`${width}: Not now hides the meeting`, (await pick.locator("ul li label").count()) === before - 1);
  check(`${width}: an Undo toast follows`, await toast.isVisible());
  await shot("skip-toast");
  await toast.getByRole("button", { name: /^Undo/ }).click();
  await page.waitForTimeout(300);
  check(`${width}: Undo puts the meeting back`, (await pick.locator("ul li label").count()) === before && (await pick.getByText(first).count()) >= 1);

  // Skipped list: Not now again, then Put back from the list.
  await pick.locator("ul li label").first().click();
  await skipBtn.click();
  await page.getByRole("button", { name: "Dismiss" }).click();
  const skipped = page.getByTestId("source-skipped");
  check(`${width}: Skipped (1) is listed`, (await skipped.locator("summary").innerText()).includes("Skipped (1)"));
  await skipped.locator("summary").click();
  await shot("skipped-list");
  await skipped.getByRole("button", { name: /^Put back/ }).click();
  await page.waitForTimeout(300);
  check(`${width}: Put back returns it to the pick list`, (await pick.locator("ul li label").count()) === before && (await page.getByTestId("source-skipped").count()) === 0);

  // 2. Reject, then Undo.
  await page.getByRole("button", { name: "Load sample notes" }).click();
  await page.getByRole("button", { name: "Read the notes" }).click();
  await page.waitForSelector("[data-testid=proposal]", { timeout: 60_000 });
  const n = await page.locator("[data-testid=proposal]").count();
  await page.locator("[data-testid=proposal]").first().getByRole("button", { name: "Reject" }).click();
  await toast.waitFor({ timeout: 5000 });
  check(`${width}: reject removes one proposal`, (await page.locator("[data-testid=proposal]").count()) === n - 1);
  await shot("reject-toast");
  await toast.getByRole("button", { name: /^Undo/ }).click();
  await page.waitForTimeout(1200);
  check(`${width}: Undo brings the proposal back`, (await page.locator("[data-testid=proposal]").count()) === n);

  // 3. Reset demo, then Undo.
  await page.getByRole("button", { name: "Reset demo" }).first().click();
  await toast.waitFor({ timeout: 5000 });
  // Since PR 195, Reset demo clears the desk and loads the light demo again, so its proposals come back fresh, not zero.
  check(`${width}: reset loads a fresh demo desk`, (await page.locator("[data-testid=proposal]").count()) > 0);
  await shot("reset-toast");
  await toast.getByRole("button", { name: /^Undo/ }).click();
  await page.waitForTimeout(1500);
  check(`${width}: Undo brings the desk back`, (await page.locator("[data-testid=proposal]").count()) === n);

  check(`${width}: no page errors`, errors.length === 0, errors.join(" | "));
  await page.close();
}

const browser = await chromium.launch();
try {
  for (const w of [1280, 390]) await run(browser, w);
} finally { await browser.close(); }
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
