// The Guides page (/guides) and the in-app helper tips, against a running site (default: a local `next start`).
// Checks at 390, 1280 and 2560 px, on a fresh desk and on ?demo=1: the rail link, search, shelves, a deep link opening
// its answer, the click-through demo, the screenshot dialog, helper tips (hover, tap, Escape, Tab into the guide link,
// one open at a time, inside the window), and the Auto warning linking to the Auto guide. No page errors anywhere.
// Usage: node scripts/e2e-guides.mjs [url]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] ?? "http://localhost:3100";
const results = [];
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };
const vis = (sel) => `${sel} >> visible=true`;

const browser = await chromium.launch();
for (const [w, h] of [[390, 844], [1280, 800], [2560, 1300]]) {
  for (const demo of [false, true]) {
    const tag = `${w}${demo ? " demo" : ""}`;
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    const page = await ctx.newPage();
    const errors = []; page.on("pageerror", (e) => errors.push(e.message));
    if (demo) { await page.goto(`${BASE}/?demo=1`, { waitUntil: "networkidle" }); await page.getByText(/Demo desk ready/).first().waitFor({ timeout: 60_000 }); }
    else await page.goto(`${BASE}/`, { waitUntil: "networkidle" });

    // Rail link to the Guides.
    await page.locator(vis('a[href="/guides"]')).first().click();
    await page.waitForURL(/\/guides/);
    await page.getByRole("heading", { level: 1, name: /Guides/ }).waitFor();
    check(`${tag}: rail link opens /guides`, true);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(`${tag}: no sideways scroll`, overflow <= 1, String(overflow));

    // Search narrows and finds answers on other shelves.
    await page.getByTestId("guides-search").fill("sealed");
    await page.waitForTimeout(200);
    const titles = await page.locator("[data-testid=guides-list] [data-article]").count();
    check(`${tag}: search finds the sealed guides`, titles >= 1 && (await page.locator("#sealed-lane").count()) === 1, String(titles));
    await page.getByTestId("guides-search").fill("zzqx");
    check(`${tag}: no match says so`, await page.getByText(/Nothing matches/).isVisible());
    await page.getByRole("button", { name: "Clear the search" }).click();

    // Shelves.
    await page.locator("[data-shelf=faq]").click();
    check(`${tag}: Questions shelf shows answers`, (await page.locator("#risk-heat-map").count()) === 1);
    await page.locator("[data-shelf=guides]").click();

    // Deep link opens the Auto guide with its heat map.
    await page.goto(`${BASE}/guides#auto`, { waitUntil: "networkidle" });
    await page.waitForTimeout(800);
    check(`${tag}: #auto opens the Auto guide`, (await page.locator("#auto [aria-expanded=true]").count()) === 1);
    await page.goto(`${BASE}/guides#risk-heat-map`, { waitUntil: "networkidle" });
    await page.waitForTimeout(800);
    const rows = await page.locator("#risk-heat-map table tbody tr").count();
    check(`${tag}: heat map lists 5 bands`, rows === 5, String(rows));
    const crit = await page.locator("#risk-heat-map table tbody tr").last().innerText();
    check(`${tag}: critical waits for a person at every level`, (crit.match(/A person/g) ?? []).length === 3, crit.replace(/\s+/g, " "));

    // Click-through demo: Next moves, the text follows.
    await page.goto(`${BASE}/guides#intake`, { waitUntil: "networkidle" });
    await page.waitForTimeout(800);
    const demoBox = page.locator("#intake .guide-demo").first();
    const before = await demoBox.locator(".guide-spot-text").innerText();
    await demoBox.getByRole("button", { name: "Next" }).click();
    const after = await demoBox.locator(".guide-spot-text").innerText();
    check(`${tag}: demo Next shows the next spot`, before !== after && /2 of 3/.test(await demoBox.innerText()));

    // Screenshot dialog opens and Escape closes it.
    await page.goto(`${BASE}/guides#sealed-lane`, { waitUntil: "networkidle" });
    await page.waitForTimeout(800);
    await page.locator("#sealed-lane .guide-shot-frame").first().click();
    const dlg = page.locator("#sealed-lane dialog[open]");
    check(`${tag}: screenshot opens full size`, await dlg.isVisible());
    await page.keyboard.press("Escape");
    check(`${tag}: Escape closes it`, (await page.locator("#sealed-lane dialog[open]").count()) === 0);

    // Helper tips on the top bar: open by tap or hover, stay inside the window, Escape closes, one at a time.
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    const ai = page.locator(vis("[data-help-tip=aiHelp] button")).first();
    await ai.click();
    const note = page.locator(".help-tip-note");
    await note.first().waitFor({ timeout: 3000 }).catch(() => {});
    check(`${tag}: AI help tip opens on a press`, (await note.count()) === 1);
    const r = await note.first().boundingBox();
    check(`${tag}: tip stays inside the window`, !!r && r.x >= 15 && r.x + r.width <= w - 15 && r.y >= 0 && r.y + r.height <= h + 1, r ? `${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}` : "none");
    check(`${tag}: tip shows steps and the guide link`, (await note.locator("li").count()) >= 3 && (await note.locator('a[href="/guides#ai-help-levels"]').count()) === 1);
    await page.keyboard.press("Escape");
    check(`${tag}: Escape closes the tip`, (await note.count()) === 0);
    const sd = page.locator(vis("[data-help-tip=sprigDaily] button")).first();
    await ai.click(); await sd.click();
    check(`${tag}: one tip open at a time`, (await note.count()) === 1 && (await page.locator("[data-help-tip=sprigDaily] .help-tip-note").count()) === 1);
    await page.keyboard.press("Escape");

    if (w >= 1280) {
      // Hover opens it, and the pointer can move onto the note without it closing (WCAG 1.4.13).
      await ai.hover(); await page.waitForTimeout(150);
      const nb = await note.first().boundingBox();
      if (nb) await page.mouse.move(nb.x + nb.width / 2, nb.y + nb.height / 2, { steps: 4 });
      await page.waitForTimeout(400);
      check(`${tag}: hover opens and the note can be hovered`, (await note.count()) === 1);
      await page.mouse.move(5, h - 5); await page.waitForTimeout(400);
      check(`${tag}: moving away closes it`, (await note.count()) === 0);
      // Keyboard: focus opens it, Tab goes into its link.
      await ai.focus(); await page.waitForTimeout(100);
      await page.keyboard.press("Tab");
      const focused = await page.evaluate(() => document.activeElement?.getAttribute("href"));
      check(`${tag}: Tab moves into the tip's guide link`, focused === "/guides#ai-help-levels", String(focused));
      await page.keyboard.press("Escape");
    }

    // Auto turns the warning on, and it links to the Auto guide.
    await page.locator(vis('[data-agentic="lineup"]')).first().click();
    const warn = page.locator(vis("[data-testid=lineup-risk]")).first();
    check(`${tag}: Auto warning links to the Auto guide`, (await warn.getAttribute("href")) === "/guides#auto");
    await warn.click();
    await page.waitForURL(/\/guides#auto/);
    await page.waitForTimeout(900);
    check(`${tag}: the warning lands on the open Auto guide`, (await page.locator("#auto [aria-expanded=true]").count()) === 1);
    await page.locator(vis('[data-agentic="fill"]')).first().click();

    // On /guides itself, a tip's guide link still opens its answer (pushState fires no hashchange).
    await page.goto(`${BASE}/guides`, { waitUntil: "networkidle" });
    await page.locator(vis("[data-help-tip=aiHelp] button")).first().click();
    await page.locator('.help-tip-note a[href="/guides#ai-help-levels"]').click();
    await page.waitForTimeout(900);
    check(`${tag}: a tip link on /guides opens its answer`, (await page.locator("#ai-help-levels [aria-expanded=true]").count()) === 1);

    // A broken hash does not throw.
    await page.goto(`${BASE}/guides#%E0`, { waitUntil: "networkidle" });
    await page.getByRole("heading", { level: 1, name: /Guides/ }).waitFor();

    // Escape from inside the note closes it in one press and returns focus to the "?".
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    const ai2 = page.locator(vis("[data-help-tip=aiHelp] button")).first();
    await ai2.click();
    await page.locator(".help-tip-note a").focus();
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    check(`${tag}: one Escape from the link closes the tip`, (await page.locator(".help-tip-note").count()) === 0 && (await page.evaluate(() => document.activeElement?.closest("[data-help-tip]")?.getAttribute("data-help-tip"))) === "aiHelp");

    // The Sprig as an app tip sits inside an animated card: its note must still land inside the window.
    if (demo) {
      const sa = page.locator(vis("[data-help-tip=sprigApp] button")).first();
      if (await sa.count()) {
        await sa.scrollIntoViewIfNeeded(); await sa.click(); await page.waitForTimeout(300);
        const nb2 = await page.locator(".help-tip-note").first().boundingBox();
        const bb = await sa.boundingBox();
        check(`${tag}: Sprig as an app tip opens beside its "?"`, !!nb2 && !!bb && nb2.x >= 15 && nb2.x + nb2.width <= w - 15 && nb2.y >= 0 && nb2.y + nb2.height <= h + 1 && Math.abs((nb2.y > bb.y ? nb2.y - (bb.y + bb.height) : bb.y - (nb2.y + nb2.height))) < 20, nb2 && bb ? `note ${Math.round(nb2.x)},${Math.round(nb2.y)} btn ${Math.round(bb.x)},${Math.round(bb.y)}` : "none");
        await page.keyboard.press("Escape");
      }
    }

    // Tips beside the panels they explain.
    await page.goto(`${BASE}/intake`, { waitUntil: "networkidle" });
    check(`${tag}: Needs your yes has a tip`, (await page.locator("[data-help-tip=needsYes]").count()) === 1);
    await page.goto(`${BASE}/people`, { waitUntil: "networkidle" });
    check(`${tag}: sealed work has a tip`, (await page.locator("[data-help-tip=sealed]").count()) === 1);
    await page.goto(`${BASE}/settings#ai`, { waitUntil: "networkidle" });
    check(`${tag}: AI models has a tip`, (await page.locator("[data-help-tip=models]").count()) === 1);

    check(`${tag}: no page errors`, errors.length === 0, errors.join(" | "));
    await ctx.close();
  }
}
await browser.close();
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed} of ${results.length} passed`);
process.exit(failed ? 1 : 0);
