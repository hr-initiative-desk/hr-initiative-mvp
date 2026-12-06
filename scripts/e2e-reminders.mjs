// Reminders and calendar downloads on the demo desk (no account): /?demo=1 seeds three sample reminders that go off in
// the first two minutes; the bell counts them, the inbox lists them, a card's drawer sets one and downloads an .ics,
// the project page downloads the project's dates, and no .ics names a sealed card.
// Usage: node scripts/e2e-reminders.mjs [url] [shotsDir]
import { createRequire } from "node:module";
import { readFileSync, mkdirSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] ?? "https://hr-initiative-mvp.vercel.app";
const SHOTS = process.argv[3] ?? null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };

const browser = await chromium.launch();
for (const width of [1280, 390, 2560]) {
  const ctx = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : width === 2560 ? 1440 : 900 }, acceptDownloads: true });
  await ctx.grantPermissions(["notifications"], { origin: BASE });
  const page = await ctx.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${BASE}/?demo=1`, { waitUntil: "networkidle" });
  await page.getByText(/Demo desk ready/).first().waitFor({ timeout: 60_000 });
  const bell = page.locator("[data-testid=reminder-bell]:visible").first();
  await bell.waitFor({ timeout: 10_000 });
  // The first sample goes off 20 s after loading; the engine checks every 5 s.
  await page.waitForFunction(() => [...document.querySelectorAll("[data-testid=reminder-bell]")].some((b) => /new/.test(b.getAttribute("aria-label") ?? "")), null, { timeout: 40_000 }).catch(() => {});
  const label = await bell.getAttribute("aria-label");
  check(`${width}: bell shows a new sample reminder`, /Reminders, \d+ new/.test(label ?? ""), label ?? "");
  await shot(page, `bell-${width}`);
  await bell.click();
  const inbox = page.locator("[data-testid=reminder-inbox]");
  await inbox.waitFor();
  const text = await inbox.innerText();
  check(`${width}: inbox lists due and coming up samples`, /Due now/.test(text) && /Coming up/.test(text) && /Sample/.test(text));
  const box = await inbox.boundingBox();
  check(`${width}: inbox fits the screen`, !!box && box.x >= 0 && box.x + box.width <= width + 1, box ? `${Math.round(box.x)}..${Math.round(box.x + box.width)}` : "");
  await shot(page, `inbox-${width}`);

  if (width === 1280) {
    const [dl] = await Promise.all([page.waitForEvent("download"), inbox.getByRole("button", { name: "All due dates (.ics)" }).click()]);
    const ics = readFileSync(await dl.path(), "utf8");
    check("all due dates .ics is a calendar with events", ics.startsWith("BEGIN:VCALENDAR") && (ics.match(/BEGIN:VEVENT/g) ?? []).length >= 5, `${(ics.match(/BEGIN:VEVENT/g) ?? []).length} events`);
    const sealedTitles = await page.evaluate(() => Object.keys(localStorage).length);
    check("sealed cards go in without a title", /Private HR card due/.test(ics) && !/investigation/i.test(ics), String(sealedTitles));
    await page.keyboard.press("Escape");

    // A card: open its drawer from the inbox, set a reminder, download its .ics.
    await bell.click();
    await inbox.locator("li button").first().click();
    const picker = page.locator("dialog[open] [data-testid=remind-picker]");
    await picker.waitFor({ timeout: 10_000 }).catch(() => {});
    if (await picker.count()) {
      const t = new Date(Date.now() + 3 * 86_400_000); const v = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}T10:00`;
      await picker.locator("input[type=datetime-local]").fill(v);
      await picker.getByRole("button", { name: "Set" }).click();
      check("card: a custom reminder is listed under the card", await picker.getByRole("list").count() > 0);
      await shot(page, "drawer-1280");
      const btn = picker.getByRole("button", { name: "Download .ics" });
      if (await btn.isEnabled()) {
        const [d2] = await Promise.all([page.waitForEvent("download"), btn.click()]);
        check("card: .ics has one event", (readFileSync(await d2.path(), "utf8").match(/BEGIN:VEVENT/g) ?? []).length === 1);
      }
    } else check("card: drawer shows the reminder picker", false);

    await page.goto(`${BASE}/projects?p=${encodeURIComponent("Open enrollment 2027")}`, { waitUntil: "networkidle" });
    const proj = page.locator("#project-remind-title").locator("..");
    check("project page has Remind me", await page.locator("#project-remind-title").isVisible().catch(() => false));
    const pb = page.getByRole("button", { name: "Project dates (.ics)" });
    if (await pb.isEnabled().catch(() => false)) {
      const [d3] = await Promise.all([page.waitForEvent("download"), pb.click()]);
      check("project: .ics downloads", readFileSync(await d3.path(), "utf8").includes("BEGIN:VEVENT"));
    }
    await proj.scrollIntoViewIfNeeded().catch(() => {});
    await shot(page, "project-1280");
  }
  check(`${width}: no page errors`, errors.length === 0, errors.join(" | ").slice(0, 200));
  await ctx.close();
}
await browser.close();
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
