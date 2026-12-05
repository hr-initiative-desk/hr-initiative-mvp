// Step 1: screenshot the guest demo desk for the intro video.
// Usage: node media/video/capture.mjs [base url]. Needs the app running (npm run dev) and Playwright with Chromium.
// Writes media/video/.work/shots/<id>.png. Every person on screen is fictional demo data.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.argv[2] ?? process.env.VIDEO_URL ?? "http://localhost:3000";
const OUT = new URL("./.work/shots/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

// Hide the Next.js dev badge so it never covers the app.
const hideBadge = () => {
  document.addEventListener("DOMContentLoaded", () => {
    const s = document.createElement("style");
    s.textContent = "nextjs-portal{display:none!important}";
    document.head.appendChild(s);
  });
};

async function freshDesk(page) {
  await page.addInitScript(hideBadge);
  await page.goto(`${BASE}/?demo=1`);
  await page.waitForTimeout(2500);
  await page.evaluate(() => {
    localStorage.setItem("hrid-mode", "light");
    localStorage.setItem("hrid-tour-seen", "1");
  });
}

const shot = (page, id) => page.screenshot({ path: `${OUT}${id}.png` });
const errors = [];
const browser = await chromium.launch();

try {
  // Desktop, 1280 x 720 at 1.5x, so frames are 1920 x 1080.
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5, colorScheme: "light" });
  p.on("pageerror", (e) => errors.push(e.message));
  await freshDesk(p);

  await p.goto(`${BASE}/`);
  await p.waitForTimeout(2000);
  await shot(p, "today");

  await p.goto(`${BASE}/intake`);
  await p.waitForTimeout(1500);
  await p.getByRole("button", { name: "Load sample notes" }).click();
  await p.getByRole("button", { name: "Read the notes" }).click();
  await p.waitForTimeout(3500);
  await p.locator("[data-testid=proposal]").first().scrollIntoViewIfNeeded();
  await p.waitForTimeout(600);
  await shot(p, "proposals");
  await p.locator("[data-testid=proposal]", { hasText: /[Ss]ealed/ }).first().scrollIntoViewIfNeeded();
  await p.evaluate(() => window.scrollBy(0, -120));
  await p.waitForTimeout(600);
  await shot(p, "sealed");

  await p.goto(`${BASE}/work`);
  await p.waitForTimeout(2000);
  await shot(p, "board");

  await p.goto(`${BASE}/people`);
  await p.waitForTimeout(2000);
  await p.getByRole("button", { name: "Prove it: view as a colleague" }).click();
  await p.waitForTimeout(800);
  await shot(p, "colleague");
  await p.getByRole("button", { name: "Back to my view" }).click();
  await p.waitForTimeout(500);

  await p.goto(`${BASE}/`);
  await p.waitForTimeout(1500);
  await p.locator('section[aria-labelledby="brief-title"]').scrollIntoViewIfNeeded();
  await p.evaluate(() => window.scrollBy(0, -80));
  await p.waitForTimeout(600);
  await shot(p, "brief");

  await p.goto(`${BASE}/room`);
  await p.waitForTimeout(2000);
  await p.getByRole("button", { name: /Start taking notes/ }).first().click().catch(() => {});
  await p.waitForTimeout(800);
  const box = p.getByRole("textbox").first();
  for (const line of ["Dana: I will finish the benefits FAQ by December 12.", "Priya: I can send the deduction table on Monday."]) {
    await box.fill(line);
    await box.press("Enter");
    await p.waitForTimeout(400);
  }
  await shot(p, "room");
  await p.close();

  // Phone, 390 x 844 at 2x.
  const m = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  m.on("pageerror", (e) => errors.push(e.message));
  await freshDesk(m);
  await m.goto(`${BASE}/`);
  await m.waitForTimeout(2000);
  await shot(m, "phone-today");
  await m.goto(`${BASE}/intake`);
  await m.waitForTimeout(1500);
  await m.getByRole("button", { name: "Load sample notes" }).click();
  await m.getByLabel("Simulate AI outage").check();
  await m.getByRole("button", { name: "Read the notes" }).click();
  await m.waitForTimeout(1500);
  await m.getByRole("status").first().scrollIntoViewIfNeeded();
  await m.evaluate(() => window.scrollBy(0, -200));
  await m.waitForTimeout(500);
  await shot(m, "phone-outage");
} finally {
  await browser.close();
}

if (errors.length) {
  console.error(`Page errors during capture:\n  ${errors.join("\n  ")}`);
  process.exit(1);
}
console.log(`capture: shots written to ${OUT}`);
