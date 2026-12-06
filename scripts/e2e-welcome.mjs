// The /welcome landing page, checked against a running site (default: live, so pass a local URL to test a branch) at small phone, phone, laptop and 27 inch widths,
// and once more with reduced motion. Proves: no sideways scroll, the line loops and can be paused and stepped,
// the playable desk keeps its promise (only the routine card lands by itself, only at Auto, and Stop stops it),
// the colleague view counts zero sealed rows, and the hero card can be approved and undone.
// Usage: node scripts/e2e-welcome.mjs [url] [shotDir]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.argv[2] ?? "https://hr-initiative-mvp.vercel.app";
const SHOTS = process.argv[3] ?? null;
const results = [];
// The page clips sideways overflow, so scrollWidth cannot show it. Measure instead: nothing outside the line's stage
// (which clips its own track on purpose) may reach past the right edge of the window.
const fits = () => [...document.querySelectorAll("main *, header *")].filter((el) => !el.closest(".wl-stage") && el.getClientRects().length && el.getBoundingClientRect().right > window.innerWidth + 1).map((el) => el.className || el.tagName).slice(0, 3);
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };

async function run(browser, width, height, still) {
  const tag = `${width} px${still ? " reduced motion" : ""}`;
  const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: still ? "reduce" : "no-preference" });
  const page = await ctx.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(`${BASE}/welcome`, { waitUntil: "networkidle" });
  check(`${tag}: the title reads as one sentence`, (await page.locator("h1").getAttribute("aria-label")) === "Meeting notes in. Approved action items out.");
  let wide = await page.evaluate(fits);
  check(`${tag}: nothing reaches past the right edge`, wide.length === 0, wide.join(", "));

  // Hero card: approve, then undo.
  const hero = page.getByTestId("welcome-hero-card");
  await hero.getByRole("button", { name: "Approve" }).click();
  check(`${tag}: the hero card lands on the board`, (await hero.getByRole("button", { name: "On the board" }).count()) === 1 && (await hero.getByText("Approved and on the board").count()) === 1);
  await hero.getByRole("button", { name: "Show it again" }).click();
  check(`${tag}: the hero card can be shown again`, (await hero.getByRole("button", { name: "Approve" }).count()) === 1);

  // The line.
  const line = page.getByTestId("welcome-line");
  await line.scrollIntoViewIfNeeded();
  const step = async () => Number(await line.getAttribute("data-step"));
  if (still) {
    check(`${tag}: the line shows the finished board and offers no loop`, (await step()) === 6 && (await line.getByRole("button", { name: /the loop/ }).count()) === 0);
  } else {
    const first = await step();
    await page.waitForFunction((s) => document.querySelector('[data-testid="welcome-line"]')?.getAttribute("data-step") !== String(s), first, { timeout: 8000 }).catch(() => {});
    check(`${tag}: the line moves by itself`, (await step()) !== first);
    await line.getByRole("button", { name: "Pause the loop" }).click();
    const held = await step();
    await page.waitForTimeout(5200);
    check(`${tag}: Pause holds the line still`, (await step()) === held && (await line.getByRole("button", { name: "Play the loop" }).count()) === 1);
  }
  await line.getByRole("button", { name: "Show the step: Seal" }).click();
  check(`${tag}: a step button shows that step`, (await step()) === 3 && (await line.locator('[aria-current="step"]').innerText()) === "Seal");
  await page.waitForTimeout(still ? 100 : 1400);
  const sealedBox = await line.locator(".wl-cc").boundingBox(), laneBox = await line.locator(".wl-lane").boundingBox(), stageBox = await line.locator(".wl-stage").boundingBox();
  check(`${tag}: the sealed card sits inside the sealed lane, on screen`, !!sealedBox && !!laneBox && !!stageBox && sealedBox.y >= laneBox.y && sealedBox.x >= stageBox.x && sealedBox.x + sealedBox.width <= stageBox.x + stageBox.width + 1);
  await line.getByRole("button", { name: "Show the step: Board" }).click();
  await page.waitForTimeout(still ? 100 : 1400);
  const after = await line.locator(".wl-cc").boundingBox();
  check(`${tag}: the sealed card has not moved while the camera did`, !!after && !!sealedBox && Math.abs(after.x - sealedBox.x) < 2 && Math.abs(after.y - sealedBox.y) < 2);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/welcome-line-${width}${still ? "-still" : ""}.png` });

  // The playable desk.
  const play = page.getByTestId("welcome-play");
  await play.scrollIntoViewIfNeeded();
  const state = (which) => play.locator(`[data-card="${which}"]`).getAttribute("data-state");
  const count = async (k) => Number(await play.locator(`[data-count="${k}"]`).innerText());
  check(`${tag}: the desk opens at Auto`, (await play.getByRole("button", { name: "Auto", exact: true }).getAttribute("aria-pressed")) === "true");
  await play.getByRole("button", { name: /^Sentence 3/ }).click();
  await play.getByRole("button", { name: /^Sentence 2/ }).click();
  check(`${tag}: at Auto, sealed and blank work wait for a person`, (await state("sealed")) === "proposed" && (await state("blank")) === "proposed");
  await play.getByRole("button", { name: /^Sentence 1/ }).click();
  check(`${tag}: at Auto, the routine card holds first`, (await state("routine")) === "holding" && (await play.getByRole("button", { name: "Stop" }).count()) === 1);
  await play.getByRole("button", { name: "Stop" }).click();
  check(`${tag}: Stop puts it back to waiting`, (await state("routine")) === "proposed" && (await count("waiting")) === 3 && (await count("board")) === 0);
  // Focus moves on the next animation frame, so give it one before reading it.
  await page.waitForFunction(() => document.activeElement?.getAttribute("data-card") === "routine", null, { timeout: 1000 }).catch(() => {});
  check(`${tag}: after Stop, focus is on the card`, await page.evaluate(() => document.activeElement?.getAttribute("data-card") === "routine"));
  await play.getByRole("button", { name: "Start over" }).click();
  // Leaving Auto during the hold cancels it, and waiting past the hold proves nothing lands later.
  await play.getByRole("button", { name: /^Sentence 1/ }).click();
  await page.waitForTimeout(1200);
  await play.getByRole("button", { name: /^Sentence 2/ }).click();
  check(`${tag}: pressing another sentence does not restart the countdown`, /Lands in [1-7]\b/.test(await play.locator('[data-card="routine"]').innerText()));
  await play.getByRole("button", { name: "Suggest", exact: true }).click();
  check(`${tag}: moving the dial off Auto cancels the hold`, (await state("routine")) === "proposed");
  await page.waitForTimeout(9000);
  check(`${tag}: a cancelled card does not land later`, (await state("routine")) === "proposed" && (await count("board")) === 0);
  await play.getByRole("button", { name: "Start over" }).click();
  await play.getByRole("button", { name: "Fill in", exact: true }).click();
  await play.getByRole("button", { name: /^Sentence 1/ }).click();
  check(`${tag}: at Fill in nothing lands by itself`, (await state("routine")) === "proposed" && (await page.getByTestId("welcome-filled-at").innerText()) === "Filled, waits for your yes");
  await play.getByRole("button", { name: "Start over" }).click();
  await play.getByRole("button", { name: "Auto", exact: true }).click();
  await play.getByRole("button", { name: /^Sentence 3/ }).click();
  await play.getByRole("button", { name: /^Sentence 2/ }).click();
  await play.getByRole("button", { name: /^Sentence 1/ }).click();
  await page.waitForFunction(() => document.querySelector('[data-card="routine"]')?.getAttribute("data-state") === "approved", null, { timeout: 12000 }).catch(() => {});
  check(`${tag}: left alone, the routine card lands after the hold and the sealed and blank ones still wait`, (await state("routine")) === "approved" && (await state("sealed")) === "proposed" && (await state("blank")) === "proposed" && (await count("board")) === 1 && (await count("sealed")) === 1);
  await play.getByRole("button", { name: "Approve, keep sealed" }).click();
  check(`${tag}: an approved sealed card stays off the shared board`, (await count("board")) === 1 && (await count("sealed")) === 1);
  await play.getByRole("button", { name: "Start over" }).click();
  await play.getByRole("button", { name: "Suggest", exact: true }).click();
  await play.getByRole("button", { name: /^Sentence 1/ }).click();
  check(`${tag}: at Suggest nothing lands by itself`, (await state("routine")) === "proposed" && (await page.getByTestId("welcome-stated-at").innerText()) === "Waits for your yes");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/welcome-play-${width}${still ? "-still" : ""}.png` });

  // The colleague view.
  const col = page.getByTestId("welcome-colleague");
  await col.scrollIntoViewIfNeeded();
  check(`${tag}: your own view counts one sealed row`, (await page.getByTestId("welcome-sealed-count").innerText()) === "1 sealed row in this view");
  await col.getByRole("switch", { name: "View as a colleague" }).click();
  await page.waitForTimeout(still ? 100 : 1300);
  check(`${tag}: a colleague's view counts zero sealed rows`, (await page.getByTestId("welcome-sealed-count").innerText()) === "0 sealed rows in this view" && !(await col.locator("[data-sealed]").isVisible()));

  wide = await page.evaluate(fits);
  check(`${tag}: still nothing past the right edge after everything`, wide.length === 0, wide.join(", "));
  check(`${tag}: no page errors`, errors.length === 0, errors.join(" | "));
  if (SHOTS) { await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({ path: `${SHOTS}/welcome-full-${width}${still ? "-still" : ""}.png`, fullPage: true }); }
  await ctx.close();
}

const browser = await chromium.launch();
for (const [w, h] of [[320, 640], [390, 844], [1280, 800], [2560, 1440]]) await run(browser, w, h, false);
await run(browser, 1280, 800, true);
await run(browser, 390, 844, true);
await browser.close();
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed} of ${results.length} checks passed`);
process.exit(failed ? 1 : 0);
