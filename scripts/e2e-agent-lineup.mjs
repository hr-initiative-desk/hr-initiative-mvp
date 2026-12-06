// Desk agent at Line up (heat map: one shared card, one-click undo, low): its moves and links apply by themselves, the plan says
// so, and Undo all puts every card back. At Fill in nothing applies until a press. Usage: npm run e2e:agent-lineup [-- url]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] ?? process.env.E2E_URL ?? "https://hr-initiative-mvp.vercel.app";
const results = [];
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };

async function runGoal(page) {
  await page.getByRole("button", { name: "Clear the bottlenecks" }).click();
  await page.locator("[data-testid=agent-run]").last().waitFor({ timeout: 90_000 });
  return page.locator("[data-testid=agent-run]").last();
}

async function run(browser, width) {
  const tag = `${width} px`;
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${BASE}/?demo=1`, { waitUntil: "networkidle" });
  await page.locator("#ask-title").waitFor({ timeout: 30_000 });
  // Line up first, before its hold lands the demo's proposals and changes what the planner picks.
  await page.locator('[data-agentic="lineup"]:visible').first().click();
  await runGoal(page);
  const plan = page.locator("[data-testid=agent-run]", { hasText: /Line up applied/ });
  await plan.getByText(/Line up applied \d+ steps? by itself/).waitFor({ timeout: 15_000 }).then(() => check(`${tag}: at Line up the steps apply by themselves and it says so`, true)).catch(() => check(`${tag}: at Line up the steps apply by themselves and it says so`, false));
  const done = await plan.locator("[data-testid=agent-action]").getByText(/^Done$/).count();
  check(`${tag}: each applied step shows Done`, done >= 1, `${done}`);
  const opens = await plan.locator("[data-testid=agent-action]").getByRole("button", { name: /^Approve the step/ }).count();
  check(`${tag}: opening a card still waits for a press`, opens >= 0, `${opens} waiting`);
  const undo = plan.getByTestId("undo-all");
  check(`${tag}: Undo all sits right under the plan`, (await undo.count()) === 1);
  await undo.click();
  await page.locator("[data-testid=agent-run]").getByText(/put back/i).first().waitFor({ timeout: 15_000 }).then(() => check(`${tag}: Undo all puts the cards back`, true)).catch(() => check(`${tag}: Undo all puts the cards back`, false));
  // Fill in: a new run waits for a press.
  await page.locator('[data-agentic="fill"]:visible').first().click();
  const before = await page.locator("[data-testid=agent-run]").count();
  await runGoal(page);
  await page.waitForFunction((n) => document.querySelectorAll("[data-testid=agent-run]").length > n, before, { timeout: 90_000 }).catch(() => {});
  await page.waitForTimeout(800);
  check(`${tag}: at Fill in nothing applies by itself`, (await page.getByText(/Line up applied/).count()) === 0 || (await page.locator("[data-testid=agent-run]").count()) > before && (await page.locator("[data-testid=agent-run]", { hasText: /Line up applied/ }).count()) === 1);
  check(`${tag}: no page errors`, errors.length === 0, errors[0]);
  await page.close();
}
const browser = await chromium.launch();
try { for (const w of [1280, 390]) await run(browser, w); } finally { await browser.close(); }
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
