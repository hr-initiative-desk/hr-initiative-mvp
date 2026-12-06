// The /features page and the welcome "More" section, checked against a running site (default: live, so pass a local
// URL to test a branch) at phone, laptop and 27 inch widths, and once more with reduced motion. Proves: no sideways
// scroll, every card opens a player that plays forward (and never by itself under reduced motion), steps and Next work,
// the try link opens the guest demo, Escape closes and clears the hash, #mcp opens a card directly, the MCP prompts can
// be copied, and the page is linked from /welcome, /map and /roadmap.
// Usage: node scripts/e2e-features.mjs [url] [shotDir]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.argv[2] ?? "https://hr-initiative-mvp.vercel.app";
const SHOTS = process.argv[3] ?? null;
const results = [];
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };
const fits = () => [...document.querySelectorAll("main *, header *")].filter((el) => el.getClientRects().length && el.getBoundingClientRect().right > window.innerWidth + 1).map((el) => el.className || el.tagName).slice(0, 3);
const IDS = ["dial", "mcp", "sources", "agent", "room", "brief", "roi", "followups", "documents", "desktop", "reminders"];

async function run(browser, width, height, still) {
  const tag = `${width} px${still ? " reduced motion" : ""}`;
  const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: still ? "reduce" : "no-preference" });
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(BASE).origin }).catch(() => {});
  const page = await ctx.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(`${BASE}/features`, { waitUntil: "networkidle" });
  check(`${tag}: the page has a title and all ${IDS.length} cards`, (await page.locator("h1").count()) === 1 && (await page.locator('[data-testid^="feature-card-"]').count()) === IDS.length);
  const wide = await page.evaluate(fits);
  check(`${tag}: nothing reaches past the right edge`, wide.length === 0, wide.join(", "));

  const player = page.getByTestId("feature-player");
  const body = page.getByTestId("feature-body");
  for (const id of IDS) {
    await page.getByTestId(`feature-card-${id}`).click();
    const open = await player.evaluate((d) => d.open);
    const n = await player.locator(".ft-step").count();
    const first = Number(await body.getAttribute("data-step"));
    if (still) {
      await page.waitForTimeout(3600);
      check(`${tag}: ${id} opens on step 1 and does not play by itself`, open && first === 0 && Number(await body.getAttribute("data-step")) === 0 && (await page.getByTestId("feature-play").count()) === 0);
    } else {
      await page.waitForFunction(() => document.querySelector('[data-testid="feature-body"]')?.getAttribute("data-step") !== "0", null, { timeout: 5000 }).catch(() => {});
      check(`${tag}: ${id} opens and plays forward`, open && first === 0 && Number(await body.getAttribute("data-step")) >= 1);
    }
    const dw = await page.evaluate(() => { const d = document.querySelector('[data-testid="feature-player"]'); return d ? d.scrollWidth - d.clientWidth : 0; });
    check(`${tag}: ${id} player has no sideways scroll`, dw <= 1, String(dw));
    await player.getByRole("button", { name: new RegExp(`^Step ${n}:`) }).click();
    check(`${tag}: ${id} a step button shows that step and pauses`, Number(await body.getAttribute("data-step")) === n - 1 && (await body.getAttribute("data-playing")) === null);
    await player.getByRole("button", { name: "Previous step" }).click();
    check(`${tag}: ${id} Previous goes back one`, Number(await body.getAttribute("data-step")) === n - 2);
    const href = await page.getByTestId("feature-try").getAttribute("href");
    check(`${tag}: ${id} try link opens the guest demo`, !!href && href.startsWith("/") && href.includes("demo=1"), href ?? "");
    check(`${tag}: ${id} the hash names the card`, (await page.evaluate(() => location.hash)) === `#${id}`);
    if (SHOTS && (id === "brief" || id === "mcp" || id === "dial")) { await player.getByRole("button", { name: new RegExp(`^Step ${n}:`) }).click(); await page.waitForTimeout(still ? 50 : 900); await page.screenshot({ path: `${SHOTS}/features-${id}-${width}${still ? "-still" : ""}.png` }); }
    await page.keyboard.press("Escape");
    await page.waitForTimeout(150);
    check(`${tag}: ${id} Escape closes and clears the hash`, !(await player.evaluate((d) => d.open)) && (await page.evaluate(() => location.hash)) === "");
  }

  // Pause and play again.
  if (!still) {
    await page.getByTestId("feature-card-reminders").click();
    await page.getByTestId("feature-play").click();
    const held = await body.getAttribute("data-step");
    await page.waitForTimeout(3600);
    check(`${tag}: Pause holds the step`, (await body.getAttribute("data-step")) === held && (await body.getAttribute("data-playing")) === null);
    await page.getByRole("button", { name: "Next step" }).click(); await page.getByRole("button", { name: "Next step" }).click();
    check(`${tag}: at the end the button says Play again`, (await page.getByTestId("feature-play").innerText()).includes("Play again"));
    await page.keyboard.press("Escape");
  }

  // The MCP showcase.
  const mcp = page.getByTestId("feature-mcp");
  await mcp.scrollIntoViewIfNeeded();
  check(`${tag}: the MCP section lists 6 tools and 5 slash commands`, (await mcp.locator(".ft-tool-row").count()) === 11);
  await mcp.getByRole("button", { name: /^Copy: What is waiting on me/ }).click();
  const copyBtn = mcp.getByRole("button", { name: /^Copy: What is waiting on me/ });
  await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="feature-mcp"] .ft-copy')].some((b) => b.hasAttribute("data-done")), null, { timeout: 2000 }).catch(() => {});
  check(`${tag}: a prompt can be copied`, (await copyBtn.getAttribute("data-done")) === "" && (await copyBtn.innerText()).includes("Copied"));
  if (SHOTS) await mcp.screenshot({ path: `${SHOTS}/features-mcp-section-${width}${still ? "-still" : ""}.png` });
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/features-top-${width}${still ? "-still" : ""}.png` });

  // A hash opens a card directly.
  await page.goto(`${BASE}/welcome`, { waitUntil: "networkidle" });
  await page.goto(`${BASE}/features#mcp`, { waitUntil: "networkidle" });
  check(`${tag}: a fresh load of /features#mcp opens the MCP card on step 1, with a Sample badge`, (await player.evaluate((d) => d.open)) && (await player.getAttribute("data-feature")) === "mcp" && (await body.getAttribute("data-step")) === "0" && (await player.locator(".ft-stage-sample").count()) === 1);
  await page.getByTestId("feature-try").click();
  await page.waitForURL(/\/settings\?demo=1#connections/, { timeout: 10000 }).catch(() => {});
  check(`${tag}: the MCP try link opens Settings, Connections, on the demo`, /\/settings\?demo=1#connections$/.test(page.url()), page.url());

  // Welcome: the More section and the link.
  await page.goto(`${BASE}/welcome`, { waitUntil: "networkidle" });
  const more = page.getByTestId("welcome-brief");
  await more.scrollIntoViewIfNeeded();
  await page.waitForTimeout(still ? 100 : 1400);
  check(`${tag}: welcome shows the Slack post with a Sample label`, (await more.locator(".wl-slack-post[data-on]").count()) === 1 && (await more.getByText("Sample post").count()) === 1);
  check(`${tag}: welcome links to Features from the header and the section`, (await page.locator('header a[href="/features"]').count()) === 1 && (await page.getByTestId("welcome-features").getAttribute("href")) === "/features");
  check(`${tag}: welcome lines for live room, cost and time saved, and meeting sources`, (await page.locator('a[href="/features#room"]').count()) === 1 && (await page.locator('a[href="/features#roi"]').count()) === 1 && (await page.locator('a[href="/features#sources"]').count()) === 1);
  const wwide = await page.evaluate(() => [...document.querySelectorAll("main *, header *")].filter((el) => !el.closest(".wl-stage") && el.getClientRects().length && el.getBoundingClientRect().right > window.innerWidth + 1).map((el) => el.className || el.tagName).slice(0, 3));
  check(`${tag}: welcome still fits the width`, wwide.length === 0, wwide.join(", "));
  if (SHOTS) await page.locator("#more-title").locator("..").screenshot({ path: `${SHOTS}/welcome-more-${width}${still ? "-still" : ""}.png` });

  check(`${tag}: no page errors`, errors.length === 0, errors.slice(0, 2).join(" | "));
  await ctx.close();
}

const browser = await chromium.launch();
for (const [w, h] of [[390, 844], [1280, 800], [2560, 1300]]) await run(browser, w, h, false);
await run(browser, 1280, 800, true);

// Linked from the sitemap and the roadmap, and the guest demo link opens a filled desk.
const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
await page.goto(`${BASE}/map`, { waitUntil: "networkidle" });
check("sitemap lists Features", (await page.locator('main a[href="/features"]').count()) >= 1);
await page.goto(`${BASE}/roadmap`, { waitUntil: "networkidle" });
check("roadmap links to Features", (await page.locator('main a[href="/features"]').count()) >= 1);
check("the app footer links to Features", (await page.locator('footer a[href="/features"]').count()) === 1);
await page.goto(`${BASE}/?demo=1`, { waitUntil: "networkidle" });
await page.waitForTimeout(4000);
check("the guest demo link opens the desk", (await page.locator("main").count()) >= 1 && !(await page.title()).includes("404"));
await browser.close();

const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
