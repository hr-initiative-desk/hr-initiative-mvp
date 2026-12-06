// Settings, sectioned: nav, overview, Usage and cost charts, the guest read-only preview, and hash deep links.
// Usage: node scripts/e2e-settings.mjs http://localhost:3100   (screenshots go to /tmp/e2e-settings)
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.argv[2] ?? "http://localhost:3100";
const out = "/tmp/e2e-settings";
mkdirSync(out, { recursive: true });
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail && !ok ? ` (${detail})` : ""}`); };

async function run(browser, width) {
  const tag = `${width}`;
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${BASE}/settings`, { waitUntil: "networkidle" });
  await page.waitForTimeout(800);
  const nav = page.getByTestId("settings-nav");
  check(`${tag}: seven sections in the nav`, (await nav.getByRole("link").count()) === 7);
  check(`${tag}: overview is the first section shown`, await page.getByTestId("settings-overview").isVisible());
  check(`${tag}: only one section shown`, (await page.locator("[data-section]:visible").count()) === 1);
  await page.screenshot({ path: `${out}/overview-${tag}.png`, fullPage: true });

  await nav.getByRole("link", { name: "Usage and cost" }).click();
  await page.waitForTimeout(400);
  check(`${tag}: nav marks the open section`, (await nav.getByRole("link", { name: "Usage and cost" }).getAttribute("aria-current")) === "location");
  check(`${tag}: hash names the section`, page.url().endsWith("#usage"));
  check(`${tag}: guest sees labelled sample usage`, await page.getByTestId("usage-sample").isVisible());
  check(`${tag}: four KPI tiles`, (await page.getByTestId("usage-kpis").locator("li").count()) === 4);
  const readout = page.getByTestId("usage-readout");
  const before = await readout.innerText();
  const bar = page.getByTestId("usage-chart").locator("button[data-day]").nth(10);
  if (width >= 768) await bar.hover(); else await bar.focus();
  await page.waitForTimeout(150);
  check(`${tag}: hovering a day changes the readout`, (await readout.innerText()) !== before);
  await bar.focus();
  await page.keyboard.press("ArrowRight");
  check(`${tag}: arrow keys move between days`, (await page.evaluate(() => document.activeElement?.getAttribute("data-day"))) !== null);
  await page.screenshot({ path: `${out}/usage-${tag}.png`, fullPage: true });
  const where = page.getByTestId("usage-where").getByRole("button").first();
  await where.click();
  check(`${tag}: picking a feature filters the chart`, (await where.getAttribute("aria-pressed")) === "true" && (await page.getByText(/^Showing .+ only$/).count()) >= 1);
  await page.getByRole("button", { name: "Show all" }).click();
  await page.getByRole("button", { name: "Table" }).click();
  check(`${tag}: table view`, await page.getByTestId("usage-table").isVisible());
  await page.getByRole("button", { name: "Cost" }).click();
  check(`${tag}: models listed with names`, (await page.getByTestId("usage-models").getByText("Claude Sonnet 5.5").count()) === 1);

  await nav.getByRole("link", { name: "Connections" }).click();
  await page.waitForTimeout(400);
  const preview = page.getByTestId("settings-preview");
  check(`${tag}: guest sees the read-only preview`, await preview.isVisible());
  check(`${tag}: preview shows sample keys`, await preview.getByText("Claude Desktop").first().isVisible());
  check(`${tag}: preview controls are disabled`, await preview.getByRole("button", { name: "Create connection" }).isDisabled());
  await page.screenshot({ path: `${out}/connections-${tag}.png`, fullPage: true });

  await nav.getByRole("link", { name: "AI and rules" }).click();
  await page.waitForTimeout(300);
  check(`${tag}: AI help levels listed`, (await page.getByTestId("settings-levels").locator("li").count()) >= 3);
  await page.screenshot({ path: `${out}/ai-${tag}.png`, fullPage: true });

  await page.goto(`${BASE}/settings#ai-activity-title`, { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  check(`${tag}: a deep link opens the section holding it`, await page.locator("#ai-activity-title").isVisible());

  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  check(`${tag}: no sideways scroll`, sw <= width, `${sw}`);
  check(`${tag}: no page errors`, errors.length === 0, errors.join("; "));
  await page.close();
}

const browser = await chromium.launch();
try {
  for (const w of [1280, 390, 2560]) await run(browser, w);
} catch (e) {
  check("run finished", false, e instanceof Error ? e.message : String(e));
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed against ${BASE}`);
process.exit(failed ? 1 : 0);
