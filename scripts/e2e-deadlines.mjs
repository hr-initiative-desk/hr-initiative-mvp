// End-to-end check of goal dates and suggested deadlines on the guest demo desk (Project page, card drawer, Intake).
// Usage: npm run e2e:deadlines [-- http://localhost:3000] [shots-dir]. Needs Playwright with Chromium.
// With a shots dir it saves screenshots at 390 px, 1280 px and a 27 inch screen (2560 px).
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.argv[2] ?? process.env.E2E_URL ?? "https://hr-initiative-mvp.vercel.app";
const SHOTS = process.argv[3] ?? null;
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: false }); };

async function fresh(browser, width, height = 900) {
  const page = await browser.newPage({ viewport: { width, height } });
  // Fixed clock (Dec 5, 2026, 9 AM): the demo's dates are in December 2026, so the suggestions read the same on any day.
  await page.clock.setFixedTime(new Date(2026, 11, 5, 9));
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${BASE}/?demo=1`, { waitUntil: "networkidle" });
  await page.waitForTimeout(2500);
  return { page, errors };
}

async function run(browser, width) {
  const tag = `${width} px`;
  const { page, errors } = await fresh(browser, width);

  // Project page: the goal and the suggestions worked back from it.
  await page.goto(`${BASE}/projects?p=${encodeURIComponent("Handbook refresh")}`, { waitUntil: "networkidle" });
  const panel = page.locator("section[aria-labelledby=project-goal-title]");
  await panel.waitFor({ timeout: 20_000 });
  check(`${tag}: goal date shows`, (await panel.getByTestId("goal-date").textContent())?.includes("Wed, Dec 16") === true);
  const row = panel.getByTestId("deadline-row").filter({ hasText: "travel and expense" });
  check(`${tag}: late card gets a suggestion`, (await row.count()) === 1);
  check(`${tag}: suggestion is labelled and dated`, (await row.textContent())?.includes("Suggested: Wed, Dec 16") === true);
  check(`${tag}: current date flagged`, (await row.textContent())?.includes("Now due Dec 18") === true);
  check(`${tag}: a date that fits gets no suggestion`, (await panel.getByTestId("deadline-row").filter({ hasText: "legal read" }).count()) === 0);
  await panel.scrollIntoViewIfNeeded();
  await shot(page, `project-${width}`);

  // Why: the trace.
  await row.getByRole("button", { name: "Why this date" }).click();
  const trace = row.getByTestId("deadline-trace");
  const text = (await trace.textContent()) ?? "";
  check(`${tag}: trace names the goal and the rule`, text.includes("Handbook refresh has to land by Wed, Dec 16") && text.includes("Rule of thumb"));
  await shot(page, `project-why-${width}`);

  // Nudge later: warned, then back.
  await row.getByRole("button", { name: "One day later" }).click();
  check(`${tag}: nudge moves the date`, (await row.getByTestId("deadline-set").textContent())?.includes("Thu, Dec 17") === true);
  check(`${tag}: later than safe is warned`, (await row.getByText(/Later than Wed, Dec 16/).count()) === 1);
  await shot(page, `project-nudge-${width}`);
  await row.getByRole("button", { name: "Back to suggested" }).click();

  // Set, then Undo from the toast.
  await row.getByTestId("deadline-set").click();
  await page.waitForTimeout(800);
  check(`${tag}: set removes the suggestion`, (await panel.getByTestId("deadline-row").filter({ hasText: "travel and expense" }).count()) === 0);
  const undo = page.getByRole("button", { name: /^Undo/ }).first();
  check(`${tag}: undo offered`, await undo.isVisible());
  await shot(page, `project-set-${width}`);
  await undo.click();
  await page.waitForTimeout(800);
  check(`${tag}: undo brings the suggestion back`, (await panel.getByTestId("deadline-row").filter({ hasText: "travel and expense" }).count()) === 1);

  // Owner moves the goal: suggestions follow.
  await panel.getByTestId("goal-edit").click();
  await panel.getByTestId("goal-input").fill("2026-12-14");
  await panel.getByTestId("goal-save").click();
  await page.waitForTimeout(800);
  check(`${tag}: goal moved`, (await panel.getByTestId("goal-date").textContent())?.includes("Mon, Dec 14") === true);
  check(`${tag}: suggestion follows the goal`, (await panel.getByTestId("deadline-row").filter({ hasText: "travel and expense" }).textContent())?.includes("Suggested: Mon, Dec 14") === true);

  // Drawer: the same suggestion on the card.
  await panel.getByRole("button", { name: /travel and expense/ }).click();
  const drawer = page.locator("dialog[open]");
  await drawer.waitFor();
  await page.waitForTimeout(700);
  check(`${tag}: drawer shows the suggestion`, (await drawer.getByTestId("deadline-row").count()) === 1);
  await shot(page, `drawer-${width}`);
  await page.keyboard.press("Escape");

  // A project with a chain: Year-end reviews.
  await page.goto(`${BASE}/projects?p=${encodeURIComponent("Year-end reviews")}`, { waitUntil: "networkidle" });
  const p2 = page.locator("section[aria-labelledby=project-goal-title]");
  await p2.waitFor();
  const r2 = p2.getByTestId("deadline-row").filter({ hasText: "review reminders" });
  check(`${tag}: chained card suggested`, (await r2.count()) === 1 && (await r2.textContent())?.includes("Sat, Dec 12") === true);

  // Intake: a proposal with no date gets the project goal, either as the AI fill (the dial's default, "fill") or as a quick pick.
  await page.goto(`${BASE}/intake`, { waitUntil: "networkidle" });
  await page.getByTestId("proposal").first().waitFor({ timeout: 10_000 }).catch(() => undefined);
  const card = page.getByTestId("proposal").filter({ hasText: "handbook FAQ for employees" });
  // On a phone proposals come one at a time: step to that one.
  const next = page.getByRole("button", { name: "Next proposal" });
  for (let k = 0; k < 8 && !(await card.isVisible()) && (await next.isVisible()) && (await next.isEnabled()); k++) { await next.click(); await page.waitForTimeout(300); }
  const filled = card.locator("[data-ai=due]");
  const byFill = (await filled.count()) === 1 && ((await filled.textContent()) ?? "").includes("Handbook refresh's goal date") && (await filled.locator("input[type=date]").inputValue()) === "2026-12-14";
  const byPick = (await card.getByTestId("due-pick-goal").count()) === 1;
  check(`${tag}: goal reaches the Intake card`, byFill || byPick, byFill ? "AI fill" : byPick ? "quick pick" : "none");
  await card.scrollIntoViewIfNeeded();
  await shot(page, `intake-${width}`);

  check(`${tag}: no page errors`, errors.length === 0, errors.join("; "));
  await page.close();
}

const browser = await chromium.launch();
try {
  for (const width of [1280, 390, 2560]) await run(browser, width);
} catch (e) {
  check("run finished", false, e instanceof Error ? e.message : String(e));
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed against ${BASE}`);
process.exit(failed ? 1 : 0);
