// Desk agent check against a running site (default: live): runs a goal, checks the plan, approves one step, and proves the request
// carried no sealed card and the result names no sealed category. Usage: node scripts/e2e-agent.mjs [url] [shotDir]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] ?? "https://hr-initiative-mvp.vercel.app";
const SHOTS = process.argv[3] ?? null;
const SEALED = /salary|salaries|compensation|severance|fmla|leave of absence|medical|diagnosis|disability|accommodation|investigation|harassment|complaint|\bpip\b|performance improvement|termination|write-up/i;
const results = [];
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };

async function run(browser, width) {
  const tag = `${width} px`;
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  let sent = ""; let got = "";
  page.on("request", (r) => { if (r.url().endsWith("/api/agent")) sent = r.postData() ?? ""; });
  page.on("response", async (r) => { if (r.url().endsWith("/api/agent")) got = await r.text().catch(() => ""); });
  await page.goto(`${BASE}/?demo=1`, { waitUntil: "networkidle" });
  await page.locator("#ask-title").waitFor({ timeout: 30_000 });
  const t0 = Date.now();
  await page.getByRole("button", { name: "Clear the bottlenecks" }).click();
  await page.locator("[data-testid=agent-run]").waitFor({ timeout: 90_000 });
  const ms = Date.now() - t0;
  const by = await page.locator("[data-testid=desk-turn]").getByText(/AI-drafted plan|Built-in planner/).innerText();
  check(`${tag}: the agent plans`, true, `${by}, ${ms} ms`);
  const steps = await page.locator("[data-testid=agent-run] ol li").count();
  check(`${tag}: it shows the tool steps it took`, steps >= 1, `${steps}`);
  const actions = await page.locator("[data-testid=agent-action]").count();
  const drafts = await page.locator("[data-testid=agent-draft]").count();
  check(`${tag}: it proposes steps or drafts`, actions + drafts >= 1, `${actions} steps, ${drafts} drafts`);
  check(`${tag}: the request carried no sealed card`, sent.length > 0 && !SEALED.test(sent));
  check(`${tag}: the answer names no sealed category`, !SEALED.test(got));
  if (SHOTS) await page.locator("#ask-title").scrollIntoViewIfNeeded().then(() => page.screenshot({ path: `${SHOTS}/agent-${width}.png`, fullPage: false }));
  if (actions) {
    await page.locator("[data-testid=agent-action]").first().getByRole("button", { name: /^Approve the step/ }).click();
    await page.locator("[data-testid=agent-action]").first().getByText("Done").waitFor({ timeout: 10_000 }).then(() => check(`${tag}: approving a step applies it`, true)).catch(() => check(`${tag}: approving a step applies it`, false));
  }
  check(`${tag}: no page errors`, errors.length === 0, errors[0]);
  await page.close();
}
const browser = await chromium.launch();
for (const w of [1280, 390]) await run(browser, w);
await browser.close();
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
