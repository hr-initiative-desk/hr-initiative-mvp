// The demo desk judges use, against a running site (default: live): "Load the demo desk" at Suggest, Fill in and Line up
// keeps the board and leaves six proposals in "Needs your yes" (Line up must not land them after its hold), /?demo=1 does
// the same, and Reset demo empties the desk so a fresh load shows the six again.
// Usage: node scripts/e2e-demo.mjs [url]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] ?? "https://hr-initiative-mvp.vercel.app";
const results = [];
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };
const HOLD_PLUS = 11_000; // Line up's hold is 8 s: wait past it.

const waiting = async (page) => {
  const t = await page.locator("#needs-yes").innerText().catch(() => "");
  const m = t.match(/(\d+) waiting/);
  return m ? Number(m[1]) : /Nothing here yet/.test(t) ? 0 : -1;
};

async function fresh(browser, level) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await ctx.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${BASE}/intake`, { waitUntil: "networkidle" });
  if (level) { await page.evaluate((l) => localStorage.setItem("hrid-agentic-v1:demo-you", l), level); await page.reload({ waitUntil: "networkidle" }); }
  await page.getByRole("button", { name: "Load the demo desk" }).first().waitFor({ timeout: 60_000 });
  return { ctx, page, errors };
}

const browser = await chromium.launch();
for (const level of ["suggest", "fill", "lineup"]) {
  const { ctx, page, errors } = await fresh(browser, level);
  await page.getByRole("button", { name: "Load the demo desk" }).first().click();
  await page.getByText(/Demo desk ready/).waitFor({ timeout: 30_000 });
  const banner = await page.getByText(/Demo desk ready/).first().innerText();
  check(`${level}: banner says 16 cards and 6 waiting`, /16 cards/.test(banner) && /6 proposals waiting/.test(banner), banner.slice(0, 90));
  check(`${level}: Needs your yes shows 6 right after loading`, (await waiting(page)) === 6);
  await page.waitForTimeout(HOLD_PLUS);
  check(`${level}: still 6 after Line up's hold would have ended`, (await waiting(page)) === 6, String(await waiting(page)));
  if (level === "lineup") check("lineup: says why demo proposals wait", await page.locator("[data-testid=demo-held]").isVisible());
  await page.goto(`${BASE}/work`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1500);
  const board = await page.locator("body").innerText();
  check(`${level}: the board still has the demo cards`, /Open enrollment 2027|Year-end reviews|Handbook refresh/.test(board), board.length + " chars");
  check(`${level}: no page errors`, errors.length === 0, errors.join(" | "));
  await ctx.close();
}

// /?demo=1 lands on a filled desk too.
{
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/?demo=1`, { waitUntil: "networkidle" });
  await page.getByText(/Demo desk ready/).first().waitFor({ timeout: 30_000 });
  await page.goto(`${BASE}/intake`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1500);
  check("?demo=1: Intake shows 6 waiting", (await waiting(page)) === 6);

  // Loading again keeps the six (nothing was decided).
  await page.getByRole("button", { name: "Load the demo desk" }).first().click();
  await page.getByText(/6 proposals waiting/).first().waitFor({ timeout: 30_000 }).then(() => check("second load: still 6 waiting", true)).catch(() => check("second load: still 6 waiting", false));

  // Reset demo empties the desk; a fresh load brings the six back.
  await page.getByRole("button", { name: "Reset demo" }).first().click();
  await page.waitForTimeout(1500);
  check("reset: Needs your yes is empty", (await waiting(page)) === 0);
  await page.getByRole("button", { name: "Load the demo desk" }).first().click();
  await page.getByText(/6 proposals waiting/).first().waitFor({ timeout: 30_000 }).catch(() => {});
  await page.waitForTimeout(1000);
  check("reset then load: 6 waiting again", (await waiting(page)) === 6);
  await ctx.close();
}
await browser.close();
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
