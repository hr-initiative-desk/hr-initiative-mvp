// Hover seams: no two rows can be lit at once and nothing moves under a resting cursor. For every list of hoverable rows
// ([data-row-list]) on the due radar, the pressure map and the sitemap, at 390, 1280 and 2560 px on the guest demo, it checks
// that neighbouring rows' hit boxes keep a gap of at least 2 px, then sweeps the cursor 1 px at a time across each seam and
// asserts at every point: at most one row lit, the lit row is stable over 100 ms (no flicker), and no row moved.
// Usage: node scripts/e2e-hover-seams.mjs [url]   (default: live; run against a local `next start` from the cloud)
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] ?? "https://hr-initiative-mvp.vercel.app";
const MIN_GAP = 2; // px; the kit uses 4
const results = [];
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };

// Rows that can show a hover: the row's own anchor or button inside a [data-row-list].
// LISTS can point the check at another build's markup (used to watch it fail on main before the fix).
const LISTS = process.env.LISTS ?? "[data-row-list]";
const ROWS = LISTS.split(",").map((l) => `${l.trim()} > li > :is(a, button)`).join(", ");

async function lit(page) {
  return page.evaluate((sel) => [...document.querySelectorAll(sel)]
    .filter((r) => r.hasAttribute("data-hot") || (r.matches(":hover") && /(^|\s)hover:/.test(String(r.className))))
    .map((r) => (r.textContent ?? "").trim().slice(0, 24)), ROWS);
}
async function tops(page) {
  return page.evaluate((sel) => [...document.querySelectorAll(sel)].map((r) => Math.round(r.getBoundingClientRect().top * 10) / 10), ROWS);
}

async function sweep(page, tag, where) {
  const lists = page.locator(LISTS);
  const n = await lists.count();
  let swept = 0;
  for (let i = 0; i < n; i++) {
    const list = lists.nth(i);
    if (!(await list.isVisible())) continue;
    await list.scrollIntoViewIfNeeded();
    await page.mouse.move(1, 1);
    await page.waitForTimeout(120);
    const boxes = await list.evaluate((el) => [...el.querySelectorAll(":scope > li > :is(a, button)")]
      .map((r) => r.getBoundingClientRect()).filter((b) => b.width > 0 && b.height > 0)
      .map((b) => ({ top: b.top, bottom: b.bottom, left: b.left, right: b.right })));
    if (boxes.length < 2) continue;
    swept++;
    // 1. Hit boxes never touch or overlap.
    const gaps = boxes.slice(1).map((b, k) => b.top - boxes[k].bottom);
    const minGap = Math.min(...gaps);
    check(`${tag} ${where} list ${i + 1}: rows keep a gap of at least ${MIN_GAP} px`, minGap >= MIN_GAP, `smallest gap ${Math.round(minGap * 10) / 10} px over ${boxes.length} rows`);
    // 2. Sweep each seam (up to 4) one pixel at a time.
    const x = Math.round((boxes[0].left + boxes[0].right) / 2);
    let worst = 0, flicker = 0, moved = 0, points = 0;
    for (let k = 0; k < Math.min(gaps.length, 4); k++) {
      const seam = (boxes[k].bottom + boxes[k + 1].top) / 2;
      const before = await tops(page);
      for (let y = Math.round(seam) - 5; y <= Math.round(seam) + 5; y++) {
        await page.mouse.move(x, y);
        const a = await lit(page);
        await page.waitForTimeout(40);
        const b = await lit(page);
        await page.waitForTimeout(40);
        const c = await lit(page);
        points++;
        worst = Math.max(worst, a.length, b.length, c.length);
        if (a.join("|") !== b.join("|") || b.join("|") !== c.join("|")) flicker++;
      }
      const after = await tops(page);
      if (before.join() !== after.join()) moved++;
    }
    check(`${tag} ${where} list ${i + 1}: at most one row lit at every seam point`, worst <= 1, `${points} points, most lit at once ${worst}`);
    check(`${tag} ${where} list ${i + 1}: the lit row is steady while the cursor rests (no flicker)`, flicker === 0, `${flicker} unsteady points`);
    check(`${tag} ${where} list ${i + 1}: hovering moves no row`, moved === 0, `${moved} seams shifted the layout`);
  }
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
  // The radar's blast radius panel fills from a focused dot; its "held up" rows are a row list too.
  await page.goto(`${BASE}/intake?demo=1`, { waitUntil: "networkidle" });
  await page.waitForTimeout(2500);
  const radar = page.locator("section[aria-labelledby=radar-title]");
  const dot = radar.locator("[data-viz-dot]");
  for (let k = 0; k < Math.min(await dot.count(), 16); k++) {
    await dot.nth(k).focus();
    if (await radar.locator("[data-row-list]").first().evaluate((el) => el.closest(".rounded-xl") !== null).catch(() => false)) {
      if ((await radar.locator(".rounded-xl [data-row-list] > li").count()) >= 2) break;
    }
  }
  await page.keyboard.press("Escape");
  total += await sweep(page, tag, "radar after a dot");
  check(`${tag}: found row lists to sweep`, total >= 2, `${total} lists`);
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
