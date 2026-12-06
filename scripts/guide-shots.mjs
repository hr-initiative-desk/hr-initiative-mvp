// Retakes the screenshots the Guides page shows (/guides), on the fictional demo desk at 1280 px, and measures the
// hotspot boxes for the click-through demos into src/lib/guides/shots.json. Everyone in the demo is fictional.
// Usage: node scripts/guide-shots.mjs [url]   (default http://localhost:3100, a local `next start`)
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] ?? "http://localhost:3100";
const OUT = "public/guides";
mkdirSync(OUT, { recursive: true });
const shots = {};
const W = 1280, H = 800;

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, colorScheme: "light", reducedMotion: "reduce" });
const page = await ctx.newPage();
await page.goto(`${BASE}/?demo=1`, { waitUntil: "networkidle" });
await page.getByText(/Demo desk ready/).first().waitFor({ timeout: 60_000 });
const settle = () => page.waitForTimeout(900);
const go = async (path) => { await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" }); await settle(); };
const level = async (l) => { await page.evaluate((l) => localStorage.setItem("hrid-agentic-v1:demo-you", l), l); };

/** A full-window shot, with hotspot boxes (in shot pixels at 1x) for the given selectors. */
async function full(name, targets = {}) {
  const file = `${name}.jpg`;
  await page.screenshot({ path: `${OUT}/${file}`, type: "jpeg", quality: 82 });
  const boxes = {};
  for (const [k, sel] of Object.entries(targets)) {
    const b = await page.locator(`${sel} >> visible=true`).first().boundingBox().catch(() => null);
    if (b) boxes[k] = { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
    else console.log(`  missing target ${name}.${k} (${sel})`);
  }
  shots[name] = { file, width: W, height: H, targets: boxes };
  console.log("shot", name, Object.keys(boxes).join(","));
}
/** One panel or region, whole even when taller than the window (the sticky top bar is hidden for these). */
async function part(name, sel, pad = 12) {
  const el = page.locator(`${sel} >> visible=true`).first();
  await el.scrollIntoViewIfNeeded().catch(() => {});
  await settle();
  const b = await el.boundingBox();
  if (!b) { console.log("  missing", name, sel); return; }
  const file = `${name}.jpg`;
  const inBar = await el.evaluate((e) => !!e.closest("section.sticky"));
  if (!inBar) await page.addStyleTag({ content: "section.sticky.top-0 { visibility: hidden !important; }" });
  await el.screenshot({ path: `${OUT}/${file}`, type: "jpeg", quality: 82 });
  if (!inBar) await page.addStyleTag({ content: "section.sticky.top-0 { visibility: visible !important; }" });
  shots[name] = { file, width: Math.round(b.width), height: Math.round(b.height), targets: {} };
  console.log("part", name, Math.round(b.width), "x", Math.round(b.height));
}
// The local server's address shows in the MCP panel: show the live one instead.
const liveAddress = () => page.evaluate(() => {
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) if (n.nodeValue?.includes("localhost:3100")) n.nodeValue = n.nodeValue.replace(/http:\/\/localhost:3100/g, "https://hr-initiative-mvp.vercel.app");
  for (const i of document.querySelectorAll("input")) if (i.value.includes("localhost:3100")) i.value = i.value.replace(/http:\/\/localhost:3100/g, "https://hr-initiative-mvp.vercel.app");
});
const panel = (titleId) => `section:has(> h2#${titleId}), section:has(#${titleId})`;

// Today at Fill in, the default.
await level("fill"); await go("/");
await full("today", { dial: "[data-guide=agentic]", sprig: "[data-guide-switch]", pop: "[data-testid=sprig-pop-button]", stops: "[data-testid=sprig-stops]", nav: "aside [data-tour=nav]" });
await part("dial-fill", "[data-guide=agentic]", 16);
await part("stops", "[data-testid=sprig-stops]");
await part("promo", "[data-testid=sprig-promo]");
await part("followups", panel("followups-title"));
await part("documents", "#documents");
await part("brief", panel("brief-title"));

// Intake.
await go("/intake");
await page.locator("#needs-yes").scrollIntoViewIfNeeded(); await settle();
await full("intake", { list: "[data-testid=needs-yes-list]", proposal: "[data-testid=proposal]", filled: "[data-testid=ai-filled]", approve: "[data-guide=approve]", sort: "[data-testid=needs-yes-sort]" });
await page.evaluate(() => window.scrollTo(0, 0)); await settle();
await full("intake-top", { notes: "[data-guide=notes]", read: "[data-guide=read]", sample: "[data-guide=sample]", sources: "[data-guide=sources]" });

// The dial at Auto.
await level("lineup"); await go("/work");
await part("dial-auto", "[data-guide=agentic]", 16);
await level("fill");
await go("/work");
await full("work", { views: "[data-tour=views]", filters: "[data-tour=filters]", card: "[data-testid=item]", top: "#top-three-title" });
await go("/projects");
await full("projects");
await go("/people");
// Sealed titles are never shown in a guide, not even fictional ones: the sealed list is blurred before capture.
await page.addStyleTag({ content: "section:has(#sealed-title) li button { filter: blur(6px); }" });
await part("sealed", panel("sealed-title"));
await full("people", { team: "[data-testid=team]", web: "#web-title", load: "#load-title" });

// Settings.
await go("/settings#ai");
await part("levels", panel("ai-levels-title"));
await part("models", panel("ai-models-title"));
await go("/settings#connections");
await part("brief-email", panel("brief-email-title"));
await part("brief-slack", panel("brief-slack-title"));
await liveAddress();
await part("connect", panel("connect-title"));
await go("/settings#team");
await part("invite", panel("invite-title"));
await go("/settings#demo");
await part("demo", panel("demo-title"));
await go("/settings#usage");
await part("usage", panel("usage-title"));

// The reminders bell, open (the demo's sample reminders fire in the first two minutes).
await page.setViewportSize({ width: W, height: 1400 });
await go("/work");
await page.locator('[data-testid=reminder-bell][aria-label*="new"] >> visible=true').first().waitFor({ timeout: 120_000 });
await page.locator("[data-testid=reminder-bell] >> visible=true").first().click();
await page.addStyleTag({ content: "[data-testid=reminder-inbox]{max-height:none!important;overflow:visible!important}" });
await page.waitForTimeout(600);
await part("reminders", "[data-testid=reminder-inbox]", 10);
await page.setViewportSize({ width: W, height: H });

// Sprig as her own app.
await page.setViewportSize({ width: 440, height: 560 });
await go("/sprig?demo=1");
await page.waitForTimeout(1200);
await page.screenshot({ path: `${OUT}/sprig-app.jpg`, type: "jpeg", quality: 82 });
shots["sprig-app"] = { file: "sprig-app.jpg", width: 440, height: 560, targets: {} };
await page.setViewportSize({ width: W, height: H });

// Sprig daily: the switch on, today's list open.
await go("/");
await page.locator("[data-guide-switch] [role=switch] >> visible=true").first().click().catch((e) => console.log("  switch", e.message));
await page.waitForTimeout(1500);
await full("sprig-daily", { switch: "[data-guide-switch]" });

writeFileSync("src/lib/guides/shots.json", JSON.stringify(shots, null, 2) + "\n");
await browser.close();
console.log("done", Object.keys(shots).length);
