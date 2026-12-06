// End-to-end check of the guest demo path against a running site (default: the live Vercel link).
// Usage: npm run e2e:live [-- https://other-url]. Runs the whole must-have flow twice in a row (PLAN.md G6).
// Needs Playwright with Chromium available (`npm i -D playwright && npx playwright install chromium` on a laptop).
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.argv[2] ?? process.env.E2E_URL ?? "https://hr-initiative-mvp.vercel.app";
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };

async function run(browser, round, width) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const tag = `round ${round}, ${width} px`;
  await page.goto(`${BASE}/intake`, { waitUntil: "networkidle" });
  const reset = page.getByRole("button", { name: "Reset demo" }).first();
  if (await reset.isVisible()) { await reset.click(); await page.waitForTimeout(500); }

  // Intake: read the sample meeting.
  await page.getByRole("button", { name: "Load sample notes" }).click();
  await page.getByRole("button", { name: "Read the notes" }).click();
  await page.waitForSelector("[data-testid=proposal]", { timeout: 60_000 });
  const proposals = await page.locator("[data-testid=proposal]").count();
  check(`${tag}: proposals appear`, proposals >= 3, `${proposals}`);
  const sealedCount = await page.locator("[data-testid=proposal]", { hasText: "Sealed" }).count();
  check(`${tag}: sensitive item is sealed`, sealedCount >= 1, `${sealedCount}`);
  const blank = await page.getByText("Needs an owner").count();
  check(`${tag}: blank owner is flagged, not filled`, blank >= 1);

  // Approve all standard, then the sealed one.
  await page.getByRole("button", { name: /Approve \d+ standard/ }).click();
  await page.waitForTimeout(800);
  const left = page.locator("[data-testid=proposal]");
  // Sealed work and anything about one person are approved one at a time.
  for (let i = 0; i < 10 && (await left.count()); i++) { await left.first().getByRole("button", { name: "Approve" }).click(); await page.waitForTimeout(800); }
  check(`${tag}: nothing left to review`, (await left.count()) === 0);

  // Work: move, then undo from history.
  await page.getByRole("link", { name: "Work" }).first().click();
  await page.waitForSelector("[data-testid=item]");
  const items = await page.locator("[data-testid=item]").count();
  check(`${tag}: items on the board`, items === proposals, `${items}`);
  await page.locator("[data-testid=item]").first().getByRole("button", { name: /Move to/ }).click();
  await page.waitForTimeout(700);
  const inProgress = await page.locator("section[aria-label=Board] h2", { hasText: "In progress" }).locator("xpath=..").locator("[data-testid=item]").count();
  check(`${tag}: move lands in progress`, inProgress === 1);
  await page.getByRole("button", { name: "Undo" }).first().click();
  await page.waitForTimeout(700);
  const afterUndo = await page.locator("section[aria-label=Board] h2", { hasText: "In progress" }).locator("xpath=..").locator("[data-testid=item]").count();
  check(`${tag}: undo puts it back`, afterUndo === 0);

  // People: the colleague proof.
  await page.getByRole("link", { name: "People" }).first().click();
  await page.waitForSelector('section[aria-labelledby="sealed-title"]');
  await page.waitForTimeout(500);
  const sealedMine = await page.locator('section[aria-labelledby="sealed-title"] ul > li').count();
  check(`${tag}: creator sees sealed work`, sealedMine >= 1, `${sealedMine}`);
  await page.getByRole("button", { name: "Prove it: view as a colleague" }).click();
  await page.waitForTimeout(700);
  const sealedThem = await page.locator('section[aria-labelledby="sealed-title"] ul > li').count();
  check(`${tag}: colleague sees zero sealed rows`, sealedThem === 0, `${sealedThem}`);
  await page.getByRole("button", { name: "Back to my view" }).click();
  await page.waitForTimeout(500);
  // The same accountability data as a RACI table: one row per open card.
  await page.getByRole("tab", { name: "RACI table" }).click();
  await page.waitForTimeout(400);
  const raciRows = await page.locator("[data-testid=raci-table] tbody tr").count();
  check(`${tag}: RACI table lists the open named cards`, raciRows >= 1, `${raciRows}`);
  await page.getByRole("tab", { name: "Web" }).click();

  // Today: the brief never names a sealed item.
  await page.getByRole("link", { name: "Today" }).first().click();
  await page.waitForTimeout(700);
  const brief = await page.locator('section[aria-labelledby="brief-title"]').innerText();
  check(`${tag}: brief shows and leaves out sealed work`, brief.includes("Monday brief") && !/Jordan will pick one by Friday/.test(brief));
  await page.getByRole("button", { name: "Open the full brief" }).click();
  await page.waitForTimeout(900);
  const paper = await page.locator("dialog.broadsheet").innerText();
  check(`${tag}: full brief opens and leaves out sealed work`, /the monday brief/i.test(paper) && /by the numbers/i.test(paper) && !/Jordan will pick one by Friday/.test(paper));
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  check(`${tag}: Escape closes the full brief`, !(await page.locator("dialog.broadsheet").evaluate((d) => d.open)));

  // A number on the paper is a button: it opens Work showing exactly the cards it counted, and nothing sealed.
  await page.getByRole("button", { name: "Open the full brief" }).click();
  await page.waitForTimeout(700);
  const stat = page.locator("dialog.broadsheet button[data-stat]:not([disabled])").first();
  const label = (await stat.innerText()).trim();
  const want = Number((label.match(/\d+/) ?? ["0"])[0]);
  const key = await stat.getAttribute("data-stat");
  await stat.click();
  await page.waitForURL(/\/work$/);
  await page.waitForTimeout(900);
  const shown = await page.locator("[data-testid=item]").count();
  check(`${tag}: tapping the ${key} number opens Work with that many cards`, want > 0 && shown === want, `${shown} of ${want}`);
  check(`${tag}: the filter shows no sealed cards`, (await page.locator("main").innerText()).includes("Sealed work is not part of this filter") && !/Jordan will pick one by Friday/.test(await page.locator("main").innerText()));
  await page.getByRole("button", { name: "Show all cards", exact: true }).first().click();
  await page.waitForTimeout(500);
  check(`${tag}: clearing the filter brings every card back`, (await page.locator("[data-testid=item]").count()) >= shown);
  await page.getByRole("link", { name: "Today" }).first().click();
  await page.waitForTimeout(700);

  // Simulated outage: calm message, notes kept, hand entry works.
  await page.getByRole("link", { name: "Intake" }).first().click();
  await page.getByRole("button", { name: "Load sample notes" }).click();
  await page.getByLabel("Simulate AI outage").check();
  await page.getByRole("button", { name: "Read the notes" }).click();
  await page.waitForTimeout(1200);
  const status = await page.getByRole("status").first().innerText();
  check(`${tag}: outage message is calm`, /simulated/.test(status));
  check(`${tag}: notes are kept`, (await page.getByLabel("Meeting notes").inputValue()).length > 50);
  await page.locator("details").getByLabel("Title").fill("Book the benefits fair room");
  await page.getByRole("button", { name: "Add to review" }).click();
  await page.waitForTimeout(800);
  check(`${tag}: hand item goes to review`, (await page.locator("[data-testid=proposal]").count()) === 1);

  const width0 = await page.evaluate(() => document.documentElement.scrollWidth);
  // Settings: Connect Claude or ChatGPT. A guest sees a read-only preview with sample rows; every control is disabled, so no key can be made.
  await page.goto(`${BASE}/settings#connections`, { waitUntil: "networkidle" });
  const connect = page.locator("section[aria-labelledby=connect-title]");
  check(`${tag}: connect panel shows`, await connect.getByRole("heading", { name: "Connect Claude or ChatGPT" }).isVisible());
  check(`${tag}: guest sees the read-only preview`, await page.getByTestId("settings-preview").getByText("Preview of the signed-in controls").isVisible());
  check(`${tag}: guest cannot make a key`, await connect.getByRole("button", { name: "Create connection" }).isDisabled());
  const mcp = await page.request.post(`${BASE}/api/mcp`, { data: { jsonrpc: "2.0", id: 1, method: "tools/list" }, headers: { accept: "application/json, text/event-stream" } });
  check(`${tag}: MCP endpoint refuses a call with no key`, mcp.status() === 401, `${mcp.status()}`);
  check(`${tag}: MCP 401 points at sign-in metadata`, (mcp.headers()["www-authenticate"] ?? "").includes("/.well-known/oauth-protected-resource/api/mcp"));
  const asMeta = await (await page.request.get(`${BASE}/.well-known/oauth-authorization-server`)).json().catch(() => ({}));
  check(`${tag}: sign-in metadata requires PKCE S256`, JSON.stringify(asMeta.code_challenge_methods_supported) === '["S256"]' && String(asMeta.registration_endpoint).endsWith("/api/oauth/register"));
  const reg = await page.request.post(`${BASE}/api/oauth/register`, { data: { client_name: "Bad", redirect_uris: ["javascript:alert(1)"] } });
  const consentHead = await page.request.get(`${BASE}/oauth/authorize`);
  check(`${tag}: consent page cannot be framed`, (consentHead.headers()["content-security-policy"] ?? "").includes("frame-ancestors 'none'") && consentHead.headers()["x-frame-options"] === "DENY");
  check(`${tag}: sign-in registration refuses a script redirect`, reg.status() === 400, `${reg.status()}`);

  check(`${tag}: no sideways scroll`, width0 <= width, `${width0}`);
  check(`${tag}: no page errors`, errors.length === 0, errors.join("; "));
  await page.close();
}

const browser = await chromium.launch();
try {
  for (const round of [1, 2]) for (const width of [1280, 390]) await run(browser, round, width);
} catch (e) {
  check("run finished", false, e instanceof Error ? e.message : String(e));
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed against ${BASE}`);
process.exit(failed ? 1 : 0);
