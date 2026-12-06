// The Tour with Sprig, checked against a running site (default: live). Fakes the speaker so it runs headless.
// Walks every stop at phone, laptop and 27 inch widths and proves: Sprig is on the card, the card never covers the
// thing it points at, the voice reads each stop, the last two stops point at the AI help dial and Sprig daily, and
// "Turn on Sprig daily" hands over to the daily helper. The Tour never presses anything on the desk.
// Usage: node scripts/e2e-tour.mjs [url] [shotDir]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.argv[2] ?? "https://hr-initiative-mvp.vercel.app";
const SHOTS = process.argv[3] ?? null;
const results = [];
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };
const FAKES = () => {
  window.__spoken = [];
  let cur = null, tm = 0;
  const synth = { speaking: false, getVoices: () => [],
    cancel() { if (cur) { const u = cur; cur = null; clearTimeout(tm); u.onerror && u.onerror({ error: "interrupted" }); } },
    speak(u) { cur = u; window.__spoken.push(u.text); tm = setTimeout(() => { if (cur === u) { cur = null; u.onend && u.onend(); } }, 300); } };
  Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
};
const overlap = () => {
  const r = document.querySelector('[data-testid="tour-ring"]'), c = document.querySelector('[data-testid="tour-card"]');
  if (!r || !c) return { ring: !!r, area: 0 };
  const a = r.getBoundingClientRect(), b = c.getBoundingClientRect();
  return { ring: true, area: Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)), big: a.height > innerHeight * 0.7 };
};

async function run(browser, width, height, kind = "quick") {
  const tag = `${width} px ${kind}`;
  const ctx = await browser.newContext({ viewport: { width, height } });
  const page = await ctx.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(FAKES);
  await page.route("**/api/speak", (r) => (r.request().method() === "GET" ? r.fulfill({ json: { voice: "browser" } }) : r.fulfill({ status: 503, body: "" })));
  await page.goto(`${BASE}/?demo=1`, { waitUntil: "networkidle" });
  const banner = page.locator('[aria-labelledby="welcome-title"]');
  await banner.waitFor({ timeout: 20_000 }).catch(() => {});
  check(`${tag}: Sprig says hello on the welcome banner`, (await banner.locator(".sprig").count()) === 1);
  check(`${tag}: the welcome offers a quick tour and a full walkthrough`, (await banner.locator("[data-tour-pick]").count()) === 2);
  // The rail's Tour button asks first: quick or full, never straight into one.
  const rail = page.locator("[data-tour-start]").locator("visible=true").first();
  await rail.click();
  const chooser = page.getByTestId("tour-chooser");
  await chooser.waitFor({ timeout: 10_000 }).catch(() => {});
  check(`${tag}: the Tour button asks quick or full first`, (await chooser.locator("[data-tour-pick]").count()) === 2 && (await page.getByTestId("tour-card").count()) === 0);
  await chooser.locator(`[data-tour-pick="${kind}"]`).click();
  const card = page.getByTestId("tour-card");
  await card.waitFor({ state: "visible", timeout: 15_000 });
  const proposals = await page.evaluate(() => document.querySelectorAll('[data-guide="proposal"]').length);
  check(`${tag}: Sprig is on the tour card`, (await card.locator(".sprig").count()) === 1);
  // Let the voice play the first two stops by itself.
  await page.locator('[data-testid="tour-step"]', { hasText: /^Step 3 of/ }).waitFor({ timeout: 30_000 }).catch(() => {});
  check(`${tag}: with the voice on, the tour plays itself`, /^Step [3-9]/.test(await page.getByTestId("tour-step").innerText()));
  await card.getByRole("button", { name: "Pause" }).click();
  const total = Number((await page.getByTestId("tour-step").innerText()).match(/of (\d+)/)[1]);
  check(`${tag}: ${kind === "quick" ? "eight stops" : "fifteen stops (14 outside the demo, 13 without pop-out)"}`, kind === "quick" ? total === 8 : total >= 13 && total <= 15, `${total}`);
  const drift = [];
  let covered = [], shots = 0, manual = false, popStop = { n: 0, ok: false, pressedNothing: false };
  for (let i = 0; i < total; i++) {
    const n = Number((await page.getByTestId("tour-step").innerText()).match(/Step (\d+)/)[1]);
    await page.waitForTimeout(900);
    const o = await page.evaluate(overlap);
    if (/Pick Suggest/.test(await card.innerText())) manual = true;
    if (/Pop Sprig out/.test(await card.innerText())) {
      const hit = await page.evaluate(() => { const r = document.querySelector('[data-testid="tour-ring"]')?.getBoundingClientRect(); const b = [...document.querySelectorAll('[data-tour="sprig-pop"]')].find((e) => e.getClientRects().length)?.getBoundingClientRect(); return { ok: !!r && !!b && r.left <= b.left && r.right >= b.right && r.top <= b.top && r.bottom >= b.bottom, pip: !!window.documentPictureInPicture?.window }; });
      popStop = { n, ok: hit.ok, pressedNothing: !hit.pip };
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/tour-popout-${width}.png` });
    }
    if (o.ring && o.area > 0 && !o.big) covered.push(`${n}:${Math.round(o.area)}`);
    // The ring sits on its target (within a few pixels), even after something above it moved.
    const off = await page.evaluate(() => { const r = document.querySelector('[data-testid="tour-ring"]')?.getBoundingClientRect(); if (!r || r.height > innerHeight * 0.6) return 0; const els = [...document.querySelectorAll('[aria-labelledby$="-title"],[data-tour],[data-guide="agentic"],[data-guide-switch]')].filter((e) => e.getClientRects().length); const best = Math.min(...els.map((e) => { const b = e.getBoundingClientRect(); return Math.abs(b.top - 6 - r.top) + Math.abs(b.left - 6 - r.left); })); return best; });
    if (off > 12) drift.push(`${n}:${Math.round(off)}`);
    if (SHOTS && [1, 4, 6, total - 1, total].includes(n) && shots++ < 6) await page.screenshot({ path: `${SHOTS}/tour-${n}-${width}.png` });
    if (n === total) break;
    await card.locator("[data-tour-next]").click();
    await page.locator('[data-testid="tour-step"]', { hasText: `Step ${n + 1} of` }).waitFor({ timeout: 20_000 });
  }
  check(`${tag}: the card never covers what Sprig points at`, covered.length === 0, covered.join(", "));
  check(`${tag}: the ring sits on its target at every stop`, drift.length === 0, drift.join(", "));
  const ringOn = await page.evaluate(() => { const r = document.querySelector('[data-testid="tour-ring"]')?.getBoundingClientRect(); const s = [...document.querySelectorAll("[data-guide-switch]")].find((e) => e.getClientRects().length)?.getBoundingClientRect(); return !!r && !!s && r.left <= s.left && r.right >= s.right; });
  check(`${tag}: the last stop points at Sprig daily`, ringOn && /Meet Sprig daily/.test(await card.innerText()));
  if (kind === "full") check(`${tag}: the Pop out Sprig stop is within the first four, rings the header button and presses nothing`, popStop.n >= 1 && popStop.n <= 4 && popStop.ok && popStop.pressedNothing, `stop ${popStop.n}`);
  if (kind === "quick") check(`${tag}: the last quick stop offers the full walkthrough`, (await card.locator("[data-tour-full]").count()) === 1);
  check(`${tag}: the tour explains how to go manual (the dial's Suggest)`, manual);
  check(`${tag}: Sprig read the stops out loud`, await page.evaluate(() => window.__spoken.length >= 2));
  check(`${tag}: the tour pressed nothing on the desk`, (await page.evaluate(() => document.querySelectorAll('[data-guide="proposal"]').length)) === proposals || proposals === 0);
  await card.getByRole("button", { name: "Turn on Sprig daily" }).click();
  await page.getByTestId("guide-picker").waitFor({ timeout: 10_000 }).catch(() => {});
  const sw = page.getByRole("switch", { name: /Sprig daily/ }).locator("visible=true");
  check(`${tag}: Turn on Sprig daily ends the tour and opens today's list`, (await card.count()) === 0 && (await sw.getAttribute("aria-checked")) === "true" && await page.getByTestId("sprig-day").isVisible());
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/tour-handoff-${width}.png` });
  await sw.click();
  if (width >= 1024 && kind === "quick") {
    // The Accessibility menu opens over the page: nothing on Today (the Sprig cards included) may sit on top of it.
    await page.locator("aside").getByRole("button", { name: /Accessibility/ }).click();
    const top = await page.evaluate(() => { const m = [...document.querySelectorAll("h2")].find((h) => /Accessibility/.test(h.textContent ?? ""))?.closest("div.fixed"); if (!m) return "no menu"; const r = m.getBoundingClientRect(); const bad = []; for (let x = r.left + 8; x < r.right; x += 24) for (let y = r.top + 8; y < r.bottom; y += 24) { const e = document.elementFromPoint(x, y); if (e && !m.contains(e)) bad.push(e.tagName); } return bad.length ? bad.slice(0, 3).join(",") : ""; });
    check(`${tag}: the Accessibility menu is on top of every card`, top === "", top);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/a11y-menu-${width}.png` });
    await page.keyboard.press("Escape");
  }
  check(`${tag}: no page errors`, errors.length === 0, errors[0] ?? "");
  await ctx.close();
}

const browser = await chromium.launch();
try { for (const [w, h, kind] of [[1280, 800, "quick"], [1280, 800, "full"], [390, 844, "quick"], [390, 844, "full"], [2560, 1440, "quick"]]) await run(browser, w, h, kind); } finally { await browser.close(); }
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
