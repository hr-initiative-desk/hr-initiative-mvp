// Meetings that do not look like HR never read on their own (Mo, Dec 6: an old auto-pull added about 80 webinar items).
// Sample Tactiq lists a webinar next to HR meetings: it is marked Probably not HR and sorts last, HR ones are marked and
// can be picked with one button. Usage: npm run e2e:hrgate [-- url]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] ?? process.env.E2E_URL ?? "https://hr-initiative-mvp.vercel.app";
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };

async function run(browser, width) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${BASE}/intake`, { waitUntil: "networkidle" });
  const pick = page.getByTestId("source-pick");
  await page.locator('[data-source="tactiq"]').getByRole("button", { name: "Try with sample meetings" }).click();
  await pick.locator("ul li label").first().waitFor({ timeout: 15_000 });
  const labels = await pick.locator("ul li label").allInnerTexts();
  const last = labels[labels.length - 1] ?? "";
  check(`${width}: the webinar is listed last and marked Probably not HR`, last.includes("Benefits trends webinar") && last.includes("Probably not HR"), last.replace(/\n/g, " / "));
  check(`${width}: HR meetings are marked Looks like HR`, labels.filter((t) => t.includes("Looks like HR")).length === 2);
  await pick.getByRole("button", { name: "Select the 2 HR ones" }).click();
  check(`${width}: one press selects only the HR ones`, (await pick.getByRole("button", { name: /^Read 2 selected/ }).count()) === 1 && !(await pick.locator("ul li label").last().locator("input").isChecked()));
  check(`${width}: no page errors`, errors.length === 0, errors.join(" | "));
  await page.close();
}
const browser = await chromium.launch();
try { for (const w of [1280, 390]) await run(browser, w); } finally { await browser.close(); }
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
