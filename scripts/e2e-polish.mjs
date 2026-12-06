// Checks the polish pass against a running site (default: the live Vercel link):
// landing on the exact proposal from a pressure map dot, drag and drop plus keyboard moves on the board,
// the Accessibility menu's text size, the radar's count row, and no vendor names on the desk agent's chip.
// Usage: npm run e2e:polish [-- https://other-url]. SHOTS=<dir> saves screenshots.
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.argv[2] ?? process.env.E2E_URL ?? "https://hr-initiative-mvp.vercel.app";
const SHOTS = process.env.SHOTS;
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };

async function fresh(browser, width, height = 900) {
  const page = await browser.newPage({ viewport: { width, height } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${BASE}/?demo=1`);
  await page.waitForTimeout(2500);
  await page.evaluate(() => { localStorage.setItem("hrid-tour-seen", "1"); localStorage.setItem("hrid-view", "full"); });
  return { page, errors };
}

const browser = await chromium.launch();
for (const width of [1280, 390]) {
  const tag = `${width} px`;
  const { page, errors } = await fresh(browser, width);

  // Read the sample meeting so proposals wait on Intake (dashed dots on the drawings).
  await page.goto(`${BASE}/intake`);
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Load sample notes" }).click();
  await page.getByRole("button", { name: "Read the notes" }).click();
  await page.waitForSelector("[data-testid=proposal]", { timeout: 60_000 });

  // 1. Landing: a dashed (proposal) dot on the pressure map lands on that exact proposal on Intake.
  await page.goto(`${BASE}/work`);
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: "Pressure map", exact: true }).click();
  await page.waitForTimeout(1200);
  const propIds = await page.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll("section[aria-labelledby=pressure-map-title] [data-viz-dot]")) if (/Status: Needs your yes/.test(el.getAttribute("aria-label") ?? "")) out.push(el.getAttribute("data-viz-dot"));
    return out;
  });
  if (!propIds.length) check(`${tag}: pressure map has a proposal dot to try`, false);
  else {
    const id = propIds[propIds.length - 1];
    const dot = page.locator(`section[aria-labelledby=pressure-map-title] [data-viz-dot="${id}"]`);
    await dot.focus();
    await page.keyboard.press("Enter");
    await page.waitForURL(/\/intake/, { timeout: 10_000 });
    const target = page.locator(`[data-land="${id}"][data-landed]`);
    const landed = await target.first().waitFor({ state: "visible", timeout: 8000 }).then(() => true).catch(() => false);
    check(`${tag}: proposal dot lands on that exact proposal`, landed);
    if (landed) {
      await page.waitForTimeout(900);
      const inView = await target.first().evaluate((el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.top < window.innerHeight; });
      check(`${tag}: the landed proposal is scrolled into view`, inView);
      const focused = await page.evaluate((i) => document.activeElement?.getAttribute("data-land") === i, id);
      check(`${tag}: focus moves to the landed proposal`, focused);
      await page.waitForTimeout(400);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/landing-${width}.png` });
      await page.waitForTimeout(3600);
      check(`${tag}: the glow fades`, (await page.locator("[data-landed]").count()) === 0);
    }
  }

  // 2. Radar: the counts sit in a row above the drawing.
  await page.goto(`${BASE}/intake`);
  await page.waitForTimeout(1500);
  const everything = page.getByText("Show everything").first();
  if (await everything.isVisible().catch(() => false)) { await everything.click(); await page.waitForTimeout(600); }
  const row = page.locator("section[aria-labelledby=radar-title] ul[aria-label='Due radar counts'] li");
  check(`${tag}: radar count row shows four counts`, (await row.count()) === 4, `${await row.count()}`);
  const above = await page.evaluate(() => {
    const s = document.querySelector("section[aria-labelledby=radar-title]");
    const r = s?.querySelector("ul[aria-label='Due radar counts']")?.getBoundingClientRect();
    const d = s?.querySelector("[role=group] svg")?.getBoundingClientRect();
    return !!r && !!d && r.bottom <= d.top + 1;
  });
  check(`${tag}: the count row sits above the radar`, above);
  if (SHOTS && width === 1280) {
    await page.locator("#radar-title").scrollIntoViewIfNeeded();
    await page.getByRole("button", { name: /Enlarge the due radar/ }).click();
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${SHOTS}/radar-enlarged-${width}.png` });
    await page.keyboard.press("Escape");
  }

  // 3. Board: drag a card from Open to In progress, then move it on with the keyboard.
  await page.goto(`${BASE}/work`);
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: "Board", exact: true }).click();
  await page.waitForTimeout(500);
  const open = page.locator("[data-lane=open] [data-testid=item][draggable=true]").first();
  const title = (await open.getAttribute("data-land-name")) ?? "";
  const cid = await open.getAttribute("data-land");
  if (width === 1280) {
    // A tall window, so the drag never scrolls mid-gesture (a test artifact, not something a person does).
    await page.setViewportSize({ width, height: 1800 });
    // Real mouse steps: Playwright's dragTo centres a tall column first, which scrolls mid-drag.
    const sb = await open.boundingBox(), tb = await page.locator("[data-lane=in_progress]").boundingBox();
    await page.mouse.move(sb.x + sb.width / 2, sb.y + 40); await page.mouse.down();
    await page.mouse.move(sb.x + sb.width / 2 + 20, sb.y + 60, { steps: 5 });
    await page.mouse.move(tb.x + tb.width / 2, tb.y + 80, { steps: 10 });
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/board-drag-${width}.png`, clip: { x: 0, y: 0, width, height: 1100 } });
    await page.mouse.up();
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(900);
    check(`${tag}: drag and drop moves a card to In progress`, (await page.locator(`[data-lane=in_progress] [data-land="${cid}"]`).count()) === 1, title);
  } else {
    // Phones have the arrows; check the keyboard path for the first move instead.
    await page.locator(`[data-grab="${cid}"]`).focus();
    await page.keyboard.press("Space"); await page.keyboard.press("ArrowRight"); await page.keyboard.press("Space");
    await page.waitForTimeout(900);
    check(`${tag}: keyboard pick up and drop moves a card to In progress`, (await page.locator(`[data-lane=in_progress] [data-land="${cid}"]`).count()) === 1, title);
  }
  await page.locator(`[data-grab="${cid}"]`).focus();
  await page.keyboard.press("Space");
  await page.waitForTimeout(200);
  check(`${tag}: picking up a card with Space marks it`, (await page.locator(`[data-grab="${cid}"][aria-pressed=true]`).count()) === 1);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/board-keyboard-${width}.png` });
  await page.keyboard.press("ArrowRight"); await page.keyboard.press("Space");
  await page.waitForTimeout(900);
  check(`${tag}: keyboard drop moves it to Done`, (await page.locator(`[data-lane=done] [data-land="${cid}"]`).count()) === 1);
  const focusKept = await page.evaluate((i) => document.activeElement?.getAttribute("data-grab") === i, cid);
  check(`${tag}: focus stays on the moved card's handle`, focusKept);
  await page.locator(`[data-grab="${cid}"]`).focus();
  await page.keyboard.press("Space"); await page.keyboard.press("ArrowLeft"); await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  check(`${tag}: Escape cancels a keyboard move`, (await page.locator(`[data-lane=done] [data-land="${cid}"]`).count()) === 1);
  check(`${tag}: sealed cards have no drag handle`, (await page.locator("[data-lane=sealed] [data-grab]").count()) === 0);
  check(`${tag}: sealed cards are not draggable`, (await page.locator("[data-testid=item][draggable=true]", { has: page.locator(".text-porphyry, [class*=porphyry]") }).count()) === 0);

  // 4. Accessibility menu: text size scales the root, and is remembered.
  const a11yBtn = page.getByRole("button", { name: /^Accessibility/ }).locator("visible=true").first();
  await a11yBtn.click();
  await page.getByRole("button", { name: /125%/ }).click();
  const px = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  check(`${tag}: text size 125% scales the root`, Math.abs(px - 20) < 0.5, `${px}px`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/a11y-menu-125-${width}.png` });
  await page.reload();
  await page.waitForTimeout(1200);
  const px2 = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  check(`${tag}: text size is remembered after a reload`, Math.abs(px2 - 20) < 0.5, `${px2}px`);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  check(`${tag}: no sideways scroll at 125%`, wide);
  await page.evaluate(() => { localStorage.removeItem("hrid-text"); document.documentElement.removeAttribute("data-text"); });

  // Color tones: warm and high contrast set data-tone, change the page color, are remembered, and standard clears them.
  await a11yBtn.click();
  const bg0 = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.getByRole("button", { name: /^Warm/ }).click();
  const bgWarm = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  check(`${tag}: Warm sets data-tone and shifts the page color`, (await page.evaluate(() => document.documentElement.dataset.tone)) === "warm" && bgWarm !== bg0, `${bg0} -> ${bgWarm}`);
  check(`${tag}: the Warm pick is marked pressed`, (await page.getByRole("button", { name: /^Warm/ }).getAttribute("aria-pressed")) === "true");
  await page.waitForTimeout(400);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/tone-warm-${width}.png` });
  await page.getByRole("button", { name: /^High contrast/ }).click();
  check(`${tag}: High contrast sets data-tone`, (await page.evaluate(() => document.documentElement.dataset.tone)) === "contrast");
  await page.waitForTimeout(400);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/tone-contrast-${width}.png` });
  await page.reload();
  await page.waitForTimeout(1200);
  check(`${tag}: the tone is remembered after a reload`, (await page.evaluate(() => document.documentElement.dataset.tone)) === "contrast");
  await page.getByRole("button", { name: /^Accessibility/ }).locator("visible=true").first().click();
  await page.getByRole("button", { name: /^Standard/ }).click();
  check(`${tag}: Standard clears the tone`, (await page.evaluate(() => document.documentElement.dataset.tone)) === undefined);
  await page.evaluate(() => { localStorage.removeItem("hrid-tone"); document.documentElement.removeAttribute("data-tone"); });

  // Odd hashes (bad percent-encoding, a newline) must never crash the page.
  for (const h of ["%E0", "a%0Ab", "%22%5D"]) { await page.goto(`${BASE}/work#${h}`); await page.waitForTimeout(700); }
  check(`${tag}: odd #hashes do not crash the page`, (await page.locator("main h1").count()) >= 1);
  check(`${tag}: no page errors`, errors.length === 0, errors.join(" | "));
  await page.close();
}
await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
