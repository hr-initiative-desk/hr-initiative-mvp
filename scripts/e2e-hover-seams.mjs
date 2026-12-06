// Hover seams: no two rows can be lit at once and nothing moves under a resting cursor. For every list of hoverable rows
// ([data-row-list]) on the due radar, the pressure map and the sitemap, at 390, 1280 and 2560 px on the guest demo, it checks
// that neighbouring rows' hit boxes keep a gap of at least 2 px, then sweeps the cursor 1 px at a time across each seam and
// asserts at every point: at most one row lit, the lit row is stable over 100 ms (no flicker), and no row moved.
// Usage: node scripts/e2e-hover-seams.mjs [url]   (default: a local `next start` on port 3000)
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] ?? "http://localhost:3000"; // the branch under test, not production
const MIN_GAP = 2; // px; the kit uses 4
const results = [];
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };

// Rows that can show a hover: the row's own anchor or button inside a [data-row-list].
// LISTS can point the check at another build's markup (used to watch it fail on main before the fix).
const LISTS = process.env.LISTS ?? "[data-row-list]";
const ROWS = LISTS.split(",").map((l) => `${l.trim()} > li > :is(a, button)`).join(", ");

// Rows lit in one list: data-hot (state) or a CSS :hover on a row styled for hover. Counted per list, because the dot and the
// blast radius panel deliberately echo the same item in the other list; the seam fight is between neighbours.
async function lit(list) {
  return list.evaluate((el) => [...el.querySelectorAll(":scope > li > :is(a, button)")]
    .filter((r) => r.hasAttribute("data-hot") || (r.matches(":hover") && /(^|\s)hover:/.test(String(r.className))))
    .map((r) => (r.textContent ?? "").trim().slice(0, 24)));
}
async function tops(page) {
  return page.evaluate((sel) => [...document.querySelectorAll(sel)].map((r) => Math.round(r.getBoundingClientRect().top * 10) / 10).join(), ROWS);
}
const boxesOf = (list) => list.evaluate((el) => [...el.querySelectorAll(":scope > li > :is(a, button)")]
  .map((r) => r.getBoundingClientRect()).filter((b) => b.width > 0 && b.height > 0)
  .map((b) => ({ top: b.top, bottom: b.bottom, left: b.left, right: b.right })));

async function sweep(page, tag, where) {
  const lists = page.locator(LISTS);
  const n = await lists.count();
  let swept = 0;
  for (let i = 0; i < n; i++) {
    const list = lists.nth(i);
    if (!(await list.isVisible())) continue;
    await page.mouse.move(1, 1);
    let boxes = await boxesOf(list);
    if (boxes.length < 2) continue;
    swept++;
    // 1. Hit boxes never touch or overlap.
    const gaps = boxes.slice(1).map((b, k) => b.top - boxes[k].bottom);
    const minGap = Math.min(...gaps);
    check(`${tag} ${where} list ${i + 1}: rows keep a gap of at least ${MIN_GAP} px`, minGap >= MIN_GAP, `smallest gap ${Math.round(minGap * 10) / 10} px over ${boxes.length} rows`);
    // 2. Sweep each seam (up to 4) one pixel at a time, with the seam scrolled to the middle of the screen.
    let worst = 0, flicker = 0, moved = 0, points = 0, lighted = 0;
    for (let k = 0; k < Math.min(gaps.length, 4); k++) {
      await page.mouse.move(1, 1);
      await list.evaluate((el, k) => el.querySelectorAll(":scope > li")[k + 1]?.scrollIntoView({ block: "center" }), k);
      await page.waitForTimeout(80);
      boxes = await boxesOf(list);
      const x = Math.round((boxes[k].left + boxes[k].right) / 2);
      const seam = (boxes[k].bottom + boxes[k + 1].top) / 2;
      const before = await tops(page);
      for (let y = Math.round(seam) - 5; y <= Math.round(seam) + 5; y++) {
        await page.mouse.move(x, y);
        const a = await lit(list);
        await page.waitForTimeout(40);
        const b = await lit(list);
        await page.waitForTimeout(40);
        const c = await lit(list);
        points++;
        if (a.length) lighted++;
        worst = Math.max(worst, a.length, b.length, c.length);
        if (a.join("|") !== b.join("|") || b.join("|") !== c.join("|")) flicker++;
        if ((await tops(page)) !== before) moved++;
      }
    }
    check(`${tag} ${where} list ${i + 1}: hover lights a row near the seams`, lighted > 0, `${lighted} of ${points} points lit a row`);
    check(`${tag} ${where} list ${i + 1}: at most one row lit at every seam point`, worst <= 1, `${points} points, most lit at once ${worst}`);
    check(`${tag} ${where} list ${i + 1}: the lit row is steady while the cursor rests (no flicker)`, flicker === 0, `${flicker} unsteady points`);
    check(`${tag} ${where} list ${i + 1}: hovering moves no row`, moved === 0, `${moved} points where a row moved`);
  }
  check(`${tag} ${where}: found a row list to sweep`, swept > 0, `${swept} lists`);
  return swept;
}

async function run(browser, width) {
  const tag = `${width} px`;
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  await ctx.addInitScript(() => { try { localStorage.setItem("hrid-view", "full"); } catch { /* storage blocked */ } });
  const page = await ctx.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  let total = 0;
  for (const [path, where] of [["/intake", "due radar"], ["/work", "pressure map"], ["/map", "sitemap"]]) {
    await page.goto(`${BASE}${path}?demo=1`, { waitUntil: "networkidle" });
    await page.waitForTimeout(2500);
    if (path === "/work") { await page.locator("[data-guide=view-map]").click(); await page.waitForTimeout(800); }
    total += await sweep(page, tag, where);
  }
  // The radar's blast radius panel fills from a focused dot; its "held up" and "waits on" rows are row lists too.
  await page.goto(`${BASE}/intake?demo=1`, { waitUntil: "networkidle" });
  await page.waitForTimeout(2500);
  const radar = page.locator("section[aria-labelledby=radar-title]");
  const dot = radar.locator("[data-viz-dot]");
  const most = () => radar.locator("[data-blast-panel] [data-row-list]").evaluateAll((ls) => Math.max(0, ...ls.map((l) => l.children.length)));
  let filled = false;
  for (let k = 0; k < Math.min(await dot.count(), 20) && !filled; k++) { await dot.nth(k).focus(); filled = (await most()) >= 2; }
  // The light demo links at most one card each way, so the panel rarely has a seam to sweep; say so instead of passing.
  if (!filled) console.log(`SKIP  ${tag}: no dot gives the blast radius panel two rows in one list (same [data-row-list] kit as the lists above)`);
  await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : null));
  if (filled) total += await sweep(page, tag, "radar with the panel filled");
  check(`${tag}: found row lists to sweep`, total >= 5, `${total} lists`);
  check(`${tag}: no page errors`, errors.length === 0, errors.slice(0, 2).join(" | "));
  await ctx.close();
}

const browser = await chromium.launch();
try {
  for (const w of (process.env.WIDTHS ?? "390,1280,2560").split(",").map(Number)) await run(browser, w);
} finally { await browser.close(); }
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
