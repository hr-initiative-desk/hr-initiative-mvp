// Sprig as her own app (/sprig, the installable web app) and the desktop app's page (/sprig/desktop), checked against a
// running site (default: live). Proves: /sprig has its own install manifest and icons; it shows Sprig alone (no rail),
// counts only (no proposal title anywhere on the page); Float on top opens a compact always-on-top window that grows for
// the menu; the menu shows the AI help level; /sprig/desktop paints no background and has no toolbar; with a stand-in
// for the desktop app's window API, pressing Sprig grows the window with its bottom right corner pinned, Close closes it
// and links open in the person's own browser.
// Usage: node scripts/e2e-sprig-app.mjs [url] [shotDir]
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.argv[2] ?? "https://hr-initiative-mvp.vercel.app";
const SHOTS = process.argv[3] ?? null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };

// The desktop app's window API (Tauri 2, withGlobalTauri), recorded instead of moving a real window.
const FAKE_TAURI = () => {
  const log = (window.__tlog = []);
  let pos = { x: 1000, y: 700 }, size = { width: 600, height: 540 };
  class PhysicalSize { constructor(w, h) { this.width = w; this.height = h; } }
  class PhysicalPosition { constructor(x, y) { this.x = x; this.y = y; } }
  const win = {
    scaleFactor: async () => 2,
    outerPosition: async () => ({ ...pos }),
    outerSize: async () => ({ ...size }),
    setSize: async (s) => { size = { width: s.width, height: s.height }; log.push(["size", s.width, s.height]); },
    setPosition: async (p) => { pos = { x: p.x, y: p.y }; log.push(["pos", p.x, p.y]); },
    startDragging: async () => log.push(["drag"]),
    close: async () => log.push(["close"]),
  };
  window.__TAURI__ = { window: { getCurrentWindow: () => win, currentMonitor: async () => ({ position: { x: 0, y: 0 }, size: { width: 2560, height: 1600 } }) }, dpi: { PhysicalSize, PhysicalPosition }, opener: { openUrl: async (u) => log.push(["open", u]) } };
};

// Headless Chromium gives the pop-out window the page's own size and ignores resizeTo, so the checks read what Sprig asks
// for: the size passed to requestWindow and every resizeTo on the pop-out. The real window is checked by hand in Chrome.
const SPY_PIP = () => {
  const api = window.documentPictureInPicture; if (!api) return;
  window.__pip = { asked: null, resized: [] };
  const orig = api.requestWindow.bind(api);
  api.requestWindow = async (o) => { window.__pip.asked = o; const w = await orig(o); const r = w.resizeTo.bind(w); w.resizeTo = (x, y) => { window.__pip.resized.push([x, y]); try { r(x, y); } catch { /* headless */ } }; return w; };
};

const titles = (page) => page.evaluate(() => { try { const d = JSON.parse(localStorage.getItem("hrid-data-v1") || "{}"); const out = []; const walk = (o) => { if (!o || typeof o !== "object") return; if (typeof o.title === "string" && o.title.length > 12) out.push(o.title); for (const v of Object.values(o)) walk(v); }; walk(d); return [...new Set(out)]; } catch { return []; } });
const waitDemo = async (page) => { for (let i = 0; i < 60; i++) { if ((await titles(page)).length) break; await page.waitForTimeout(250); } await page.waitForTimeout(800); };

const browser = await chromium.launch();
try {
  // 1. The installable web app.
  {
    const ctx = await browser.newContext({ viewport: { width: 380, height: 440 } });
    const page = await ctx.newPage();
    const errors = []; page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(SPY_PIP);
    await page.goto(`${BASE}/sprig?demo=1`, { waitUntil: "networkidle" });
    await waitDemo(page);
    const manifest = await page.evaluate(() => document.querySelector('link[rel="manifest"]')?.getAttribute("href"));
    check("/sprig links its own manifest", manifest === "/sprig.webmanifest", String(manifest));
    const m = await (await page.request.get(`${BASE}/sprig.webmanifest`)).json();
    check("the manifest names Sprig, scope /sprig, standalone", m.short_name === "Sprig" && m.scope === "/sprig" && m.display === "standalone" && m.start_url.startsWith("/sprig"));
    let icons = true; for (const i of m.icons) icons = icons && (await page.request.get(`${BASE}${i.src}`)).ok();
    check("its 192, 512 and maskable icons load", icons && m.icons.some((i) => i.purpose === "maskable"));
    check("Sprig stands alone: no rail or page nav", (await page.locator("aside, nav[aria-label]").filter({ hasNot: page.locator('[data-testid="sprig-app-toolbar"]') }).count()) === 0 || (await page.locator('[data-testid="sprig-app-toolbar"]').count()) === 1 && (await page.locator("aside").count()) === 0);
    const say = await page.locator('[data-testid="sprig-pop-say"]').textContent().catch(() => null);
    check("her speech line is a count", /^\d+ things need your yes\.$|^Something needs your yes\.$/.test(say ?? ""), String(say));
    const ts = await titles(page);
    const text = await page.evaluate(() => document.body.innerText);
    check("no card or proposal title anywhere on the page", ts.length > 0 && ts.every((x) => !text.includes(x)), `${ts.length} titles checked`);
    check("the toolbar offers Float on top, the desktop app and the desk", (await page.locator('[data-testid="sprig-app-float"]').count()) === 1 && (await page.locator('[data-testid="sprig-app-desktop"]').getAttribute("href")).includes("/releases/") && (await page.locator('[data-testid="sprig-app-desk"]').getAttribute("href")) === "/?demo=1");
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/sprig-app-380.png` });

    // Float on top: a compact window that grows for the menu.
    await page.click('[data-testid="sprig-app-float"]');
    await page.waitForFunction(() => !!window.documentPictureInPicture?.window, null, { timeout: 5000 });
    const small = await page.evaluate(() => window.__pip.asked);
    check("Float on top asks for a compact window", small && small.height <= 300 && small.width <= 320, JSON.stringify(small));
    check("this page says she is floating", await page.locator('[data-testid="sprig-app-floating"]').isVisible());
    await page.evaluate(() => window.documentPictureInPicture.window.document.querySelector('[data-testid="sprig-pop-sprig"]').click());
    await page.waitForTimeout(500);
    const big = await page.evaluate(() => { const w = window.documentPictureInPicture.window; return { r: window.__pip.resized.at(-1), level: w.document.querySelector('[data-testid="sprig-pop-level-name"]')?.textContent }; });
    check("the window asks to grow for the menu", big.r && big.r[1] >= 500, JSON.stringify(big.r));
    check("the menu shows the AI help level", big.level === "Fill in", String(big.level));
    const pipText = await page.evaluate(() => window.documentPictureInPicture.window.document.body.innerText);
    check("the floating window shows no title either", ts.every((x) => !pipText.includes(x)));
    await page.evaluate(() => window.documentPictureInPicture.window.close());
    await page.waitForTimeout(300);
    check("closing it brings Sprig back to the page", await page.locator('[data-testid="sprig-pop-sprig"]').isVisible());

    // The level follows the desk's dial.
    await page.evaluate(() => localStorage.setItem("hrid-agentic-v1:demo-you", "lineup"));
    await page.reload({ waitUntil: "networkidle" }); await waitDemo(page);
    await page.click('[data-testid="sprig-pop-sprig"]');
    const lvl = await page.locator('[data-testid="sprig-pop-level-name"]').getAttribute("data-level");
    check("at Line up the menu says Line up", lvl === "lineup", String(lvl));
    check("no page errors on /sprig", errors.length === 0, errors.slice(0, 2).join(" | "));
    await ctx.close();
  }

  // 2. Phone width: the page still fits.
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 760 } });
    const page = await ctx.newPage();
    await page.goto(`${BASE}/sprig?demo=1`, { waitUntil: "networkidle" }); await waitDemo(page);
    const fits = await page.evaluate(() => document.documentElement.scrollWidth <= 390);
    check("390 px: nothing runs off the screen", fits);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/sprig-app-390.png` });
    await ctx.close();
  }

  // 3. The desktop app's page, with a stand-in window API.
  {
    const ctx = await browser.newContext({ viewport: { width: 300, height: 270 } });
    const page = await ctx.newPage();
    const errors = []; page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(FAKE_TAURI);
    await page.goto(`${BASE}/sprig/desktop?demo=1`, { waitUntil: "networkidle" }); await waitDemo(page);
    const bg = await page.evaluate(() => [document.documentElement, document.body, document.querySelector('[data-testid="sprig-pop"]')].map((e) => getComputedStyle(e).backgroundColor));
    check("/sprig/desktop paints no background", bg.every((c) => c === "rgba(0, 0, 0, 0)" || c === "transparent"), bg.join(", "));
    check("no toolbar in the desktop app", (await page.locator('[data-testid="sprig-app-toolbar"]').count()) === 0);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/sprig-desktop.png`, omitBackground: true });
    await page.click('[data-testid="sprig-pop-sprig"]');
    await page.waitForTimeout(300);
    const log = await page.evaluate(() => window.__tlog);
    const size = log.find((l) => l[0] === "size"), pos = log.find((l) => l[0] === "pos");
    check("pressing Sprig grows the window to the menu size", size && size[1] === 680 && size[2] === 1200, JSON.stringify(size));
    check("its bottom right corner stays where Sprig stands", pos && pos[1] + 680 === 1000 + 600 && pos[2] + 1200 === 700 + 540, JSON.stringify(pos));
    await page.click('[data-testid="sprig-pop-room"]');
    const opened = await page.evaluate(() => window.__tlog.filter((l) => l[0] === "open").map((l) => l[1]));
    check("Join the Live Room opens the same demo desk in the person's browser", opened.length === 1 && opened[0].endsWith("/room?demo=1"), opened.join(","));
    check("the desktop window did not navigate away", page.url().includes("/sprig/desktop"));
    await page.click('[data-testid="sprig-pop-close"]');
    check("Close Sprig closes the desktop window", await page.evaluate(() => window.__tlog.some((l) => l[0] === "close")));
    // A press and a drag hands the move to the system.
    await page.keyboard.press("Escape");
    const box = await page.locator('[data-testid="sprig-pop-sprig"]').boundingBox();
    await page.mouse.move(box.x + 40, box.y + 40); await page.mouse.down(); await page.mouse.move(box.x + 60, box.y + 50); await page.mouse.up();
    check("press and drag on Sprig moves the window", await page.evaluate(() => window.__tlog.some((l) => l[0] === "drag")));
    check("no page errors on /sprig/desktop", errors.length === 0, errors.slice(0, 2).join(" | "));
    await ctx.close();
  }
} finally {
  await browser.close();
}
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
