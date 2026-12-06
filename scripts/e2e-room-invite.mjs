// Live room walkthrough and demo invites, end to end against a running site (default: the live Vercel link).
// Usage: node scripts/e2e-room-invite.mjs [url] [shotsDir]. Runs as a guest at 390, 1280 and 2560 px, on /room and /room?demo=1.
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.argv[2] ?? process.env.E2E_URL ?? "https://hr-initiative-mvp.vercel.app";
const SHOTS = process.argv[3] ?? null;
const results = [];
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };

async function run(browser, width, query) {
  const page = await browser.newPage({ viewport: { width, height: width < 600 ? 860 : 1000 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${BASE}/room${query}`, { waitUntil: "networkidle" });
  const tag = `${width} px${query ? ` ${query}` : ""}`;
  // Close the first-visit landing or tour if one is up, so it does not cover the room.
  await page.keyboard.press("Escape").catch(() => {});

  const walk = page.getByTestId("room-walkthrough");
  check(`${tag}: walkthrough card with a play button`, (await walk.count()) === 1 && (await page.getByTestId("walk-play").count()) === 1);
  await page.getByTestId("walk-play").click();
  check(`${tag}: playing shows two screens`, (await walk.locator("[data-pane]").count()) === 2);
  const cap0 = await page.getByTestId("walk-caption").innerText();
  check(`${tag}: step 1 caption`, /Step 1 of 9/.test(cap0), cap0.slice(0, 40));
  await page.getByTestId("walk-toggle").click(); // pause
  for (let i = 0; i < 2; i++) await page.getByTestId("walk-next").click();
  const invite = await walk.locator('[data-pane="b"]').innerText();
  check(`${tag}: step 3 shows the invite on the second screen`, /invited you to the live room/.test(invite));
  await page.waitForTimeout(500);
  if (SHOTS) await walk.screenshot({ path: `${SHOTS}/walk-invite-${width}${query ? "-demo" : ""}.png` });
  for (let i = 0; i < 6; i++) await page.getByTestId("walk-next").click();
  const end = await walk.innerText();
  check(`${tag}: last step shows the cards on the board`, /New from the room/.test(end) && /Step 9 of 9/.test(end));
  await page.waitForTimeout(500);
  if (SHOTS) await walk.screenshot({ path: `${SHOTS}/walk-end-${width}${query ? "-demo" : ""}.png` });
  check(`${tag}: no sideways scroll`, await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));

  // Demo invite: pick a teammate, the notes room opens, the sample person joins and says one line.
  await page.getByTestId("room-invite").click();
  await page.locator("#room-invite-pick label").filter({ hasText: "Jordan Kim" }).click();
  await page.getByTestId("room-invite-send").click();
  check(`${tag}: sample invite confirmation, waits for consent`, (await page.getByText(/Sample invite sent to Jordan Kim.*once you are in the room/).count()) === 1);
  await page.waitForTimeout(2600);
  check(`${tag}: nobody joins before the person is in`, (await page.getByTestId("room-sample-people").count()) === 0);
  await page.getByRole("button", { name: "Start taking notes" }).click();
  await page.waitForSelector('[data-testid="room-sample-people"] [data-person="Jordan Kim"]', { timeout: 6000 }).catch(() => {});
  check(`${tag}: sample teammate joins`, (await page.locator('[data-testid="room-sample-people"] [data-person="Jordan Kim"]').count()) === 1);
  await page.waitForSelector('ol[aria-live] > li[data-who="Jordan Kim"]', { timeout: 6000 }).catch(() => {});
  check(`${tag}: sample teammate's line lands, marked sample`, /Sample/.test(await page.locator('ol[aria-live] > li[data-who="Jordan Kim"]').innerText().catch(() => "")));
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/room-sample-${width}${query ? "-demo" : ""}.png`, fullPage: false });

  // An invite arriving: shows as a toast, marked sample, and Later clears it.
  await page.getByTestId("room-preview-call").click();
  await page.waitForSelector('[data-testid="room-call"]', { timeout: 5000 }).catch(() => {});
  const call = page.getByTestId("room-call");
  check(`${tag}: incoming invite toast`, (await call.count()) === 1 && /Elena Park invited you/.test(await call.innerText()) && (await call.getAttribute("data-sample")) === "1");
  await page.waitForTimeout(500);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/room-call-${width}${query ? "-demo" : ""}.png` });
  await call.getByRole("button", { name: "Later" }).click();
  check(`${tag}: Later clears it`, (await page.getByTestId("room-call").count()) === 0);

  // Leave cancels a sample join that has not happened yet.
  await page.getByTestId("room-invite").click();
  await page.locator("#room-invite-pick label").filter({ hasText: "Dana Reyes" }).click();
  await page.getByTestId("room-invite-send").click();
  await page.getByRole("button", { name: /^(Stop|Leave)/ }).first().click();
  await page.waitForTimeout(3000);
  check(`${tag}: Leave cancels a pending sample join`, (await page.getByTestId("room-sample-people").count()) === 0);

  // Schedule ahead: the calendar file downloads with one event that opens the room; sample invites say they are samples.
  await page.getByTestId("room-schedule").click();
  const box = await page.locator("#room-schedule").boundingBox();
  check(`${tag}: schedule popover fits the screen`, Boolean(box) && box.x >= 0 && box.x + box.width <= width + 1, box ? `${Math.round(box.x)}..${Math.round(box.x + box.width)}` : "");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByTestId("room-schedule-ics").click()]);
  const ics = await (await dl.createReadStream()).toArray().then((b) => Buffer.concat(b).toString("utf8"));
  check(`${tag}: schedule downloads a calendar file for the room`, dl.suggestedFilename().endsWith(".ics") && ics.includes("BEGIN:VEVENT") && ics.replace(/\r\n /g, "").includes("/room"));
  await page.locator("#room-schedule label").filter({ hasText: "Priya Shah" }).click();
  await page.getByTestId("room-schedule-invite").click();
  check(`${tag}: scheduled sample invite says sample`, /Sample: Priya Shah would get a join invite/.test(await page.getByTestId("room-schedule-said").innerText()));
  check(`${tag}: no Google button on the demo`, (await page.getByTestId("room-schedule-google").count()) === 0);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/room-schedule-${width}${query ? "-demo" : ""}.png` });
  await page.keyboard.press("Escape");

  // Keyboard: opening the walkthrough moves focus to its controls, closing returns it to Play.
  await page.getByRole("button", { name: "Close the walkthrough" }).click();
  check(`${tag}: focus returns to Play`, await page.evaluate(() => document.activeElement?.getAttribute("data-testid") === "walk-play"));

  check(`${tag}: no page errors`, errors.length === 0, errors.join(" | ").slice(0, 200));
  await page.close();
}

const browser = await chromium.launch();
try {
  for (const w of [390, 1280, 2560]) for (const q of ["", "?demo=1"]) await run(browser, w, q);
} finally { await browser.close(); }
const failed = results.filter((x) => !x).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
