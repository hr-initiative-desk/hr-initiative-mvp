// Accessibility sweep with axe-core (TONE=warm or TONE=contrast scans that color tone too): every page, light and dark, at 1280 and 390 px, on the guest demo desk.
// Usage: npm run a11y:live [-- https://other-url]. Needs Playwright with Chromium, like e2e:live.
// Defaults to the live app. Also scans the quick yes offer and list, the pressure map and due radar (tooltip and enlarged view), an open card drawer and a tour stop. Exits 1 on any violation.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const axe = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const BASE = process.argv[2] ?? process.env.E2E_URL ?? "https://hr-initiative-mvp.vercel.app";
const PAGES = ["/", "/projects?p=Open%20enrollment%202027", "/intake", "/work", "/people", "/room", "/settings", "/welcome", "/oauth/authorize"];

async function scan(page, label) {
  await page.addScriptTag({ content: axe });
  const found = await page.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map((v) => `${v.id} (${v.impact}) x${v.nodes.length}: ${v.nodes[0]?.target.join(" ")}`));
  total += found.length;
  console.log(`${found.length ? "FAIL" : "PASS"}  ${label}${found.length ? `\n      ${found.join("\n      ")}` : ""}`);
}

let total = 0;
const browser = await chromium.launch();
for (const mode of ["light", "dark"]) {
  for (const width of [1280, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.goto(`${BASE}/?demo=1`);
    await page.waitForTimeout(2500);
    await page.evaluate(([m, t]) => { localStorage.setItem("hrid-mode", m); localStorage.setItem("hrid-tour-seen", "1"); if (t) localStorage.setItem("hrid-tone", t); }, [mode, process.env.TONE || ""]);
    for (const path of PAGES) {
      await page.goto(BASE + path);
      await page.waitForTimeout(1800);
      await scan(page, `${mode} ${width} ${path}`);
    }
    // States a page load does not show.
    // AI activity: read the sample meeting so the log has a row, then scan Settings.
    await page.goto(`${BASE}/intake`);
    await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Load sample notes" }).click();
    await page.getByRole("button", { name: "Read the notes" }).click();
    await page.waitForTimeout(3000);
    // Settings shows one section at a time: scan each one (AI activity sits in "AI and rules").
    for (const sec of ["ai", "usage", "insights", "connections", "team", "demo"]) {
      await page.goto(`${BASE}/settings#${sec}`);
      await page.waitForTimeout(sec === "ai" ? 1500 : 600);
      await scan(page, `${mode} ${width} settings ${sec}`);
    }
    // Earned autonomy: a full clean streak in Total rewards shows the offer, then the quick yes list.
    await page.evaluate(() => { const m = JSON.parse(localStorage.getItem("hrid-desk-v1")); localStorage.setItem(`hrid-trust-v1:${m.workspaceId}:demo-you`, JSON.stringify({ TR: { outcomes: Array(5).fill("clean"), on: false, strikes: 0 } })); });
    await page.goto(`${BASE}/intake`);
    await page.waitForTimeout(1500);
    await scan(page, `${mode} ${width} quick yes offer`);
    await page.getByRole("button", { name: "Turn on quick yes" }).click();
    await page.waitForTimeout(800);
    await scan(page, `${mode} ${width} quick yes list`);
    await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("hrid-trust-v1:")) localStorage.removeItem(k); });
    // People: the RACI table view and the profile editor (the demo desk loads profiles for the guest owner).
    await page.goto(`${BASE}/people`);
    await page.waitForTimeout(1500);
    await page.getByRole("tab", { name: "RACI table" }).click();
    await page.waitForTimeout(500);
    await scan(page, `${mode} ${width} /people RACI table`);
    await page.getByRole("tab", { name: "Web" }).click();
    const editBtn = page.getByRole("button", { name: /^Edit .+'s profile$/ }).first();
    if (await editBtn.isVisible().catch(() => false)) {
      await editBtn.click();
      await page.waitForTimeout(500);
      await scan(page, `${mode} ${width} /people profile editor`);
      await page.keyboard.press("Escape");
    }
    await page.goto(`${BASE}/work`);
    await page.waitForTimeout(1500);
    await page.getByRole("button", { name: "Pressure map", exact: true }).click();
    await page.waitForTimeout(1500);
    await scan(page, `${mode} ${width} /work pressure map`);
    // Radar and pressure map: a dot's tooltip and blast radius, then the enlarged view with its filters.
    await page.locator("section[aria-labelledby=pressure-map-title] [data-viz-dot]").first().focus();
    await page.waitForTimeout(400);
    await scan(page, `${mode} ${width} pressure map tooltip`);
    await page.getByRole("button", { name: /Enlarge the pressure map/ }).click();
    await page.waitForTimeout(800);
    await scan(page, `${mode} ${width} pressure map enlarged`);
    await page.keyboard.press("Escape");
    await page.goto(`${BASE}/intake`);
    await page.waitForTimeout(1200);
    const everything = page.getByText("Show everything").first();
    if (await everything.isVisible().catch(() => false)) { await everything.click(); await page.waitForTimeout(600); }
    await page.locator("section[aria-labelledby=radar-title] [data-viz-dot]").first().focus();
    await page.waitForTimeout(400);
    await scan(page, `${mode} ${width} due radar tooltip`);
    await page.getByRole("button", { name: /Enlarge the due radar/ }).click();
    await page.waitForTimeout(800);
    await scan(page, `${mode} ${width} due radar enlarged`);
    await page.keyboard.press("Escape");
    await page.goto(`${BASE}/work`);
    await page.waitForTimeout(1500);
    await page.getByRole("button", { name: "Board", exact: true }).click();
    await page.locator("[data-testid=item] button:not([data-grab])").first().click();
    await page.waitForTimeout(600);
    await scan(page, `${mode} ${width} card drawer`);
    await page.keyboard.press("Escape");
    // The Monday brief, unfolded into the broadsheet.
    await page.goto(`${BASE}/`);
    await page.waitForTimeout(1500);
    await page.getByRole("button", { name: "Open the full brief" }).click();
    await page.waitForTimeout(1200);
    await scan(page, `${mode} ${width} Monday brief broadsheet`);
    // A tapped number lands on Work with its filter.
    await page.locator("dialog.broadsheet button[data-stat]:not([disabled])").first().click();
    await page.waitForURL(/\/work$/);
    await page.waitForTimeout(1200);
    await scan(page, `${mode} ${width} Work filtered by a brief number`);
    await page.getByRole("button", { name: "Show all cards", exact: true }).first().click();
    await page.goto(`${BASE}/`);
    await page.waitForTimeout(1500);
    // Follow-ups: an approved draft (copy, open in mail, mark as sent) and a card drawer with its nudge.
    // The lighter demo has one follow-up, and an approved one has no card button: open the card first, then approve.
    await page.locator("[data-testid=followup][data-state=waiting]").first().getByRole("button", { name: /^Open the card/ }).click();
    await page.waitForTimeout(600);
    await scan(page, `${mode} ${width} card drawer follow up`);
    await page.keyboard.press("Escape");
    await page.locator("[data-testid=followup][data-state=waiting]").first().getByRole("button", { name: /^Approve the follow-up/ }).click();
    await page.waitForTimeout(500);
    await scan(page, `${mode} ${width} follow-up approved`);
    await page.locator("[data-testid=followup]").getByRole("button", { name: "Bring back" }).first().click();
    await page.locator("[data-tour-start]:visible").first().click();
    await page.waitForTimeout(2000);
    await scan(page, `${mode} ${width} tour stop`);
    await page.keyboard.press("Escape");
    // Sprig daily: the picker, then a guided step with the hand and caption.
    await page.getByRole("switch", { name: /Sprig daily/ }).locator("visible=true").click();
    await page.waitForTimeout(600);
    await scan(page, `${mode} ${width} guide picker`);
    await page.getByTestId("guide-picker").getByRole("button", { name: /^Ask the desk a question/ }).click();
    await page.waitForTimeout(2500);
    await scan(page, `${mode} ${width} guide step`);
    await page.getByRole("switch", { name: /Sprig daily/ }).locator("visible=true").click();
    await page.close();
  }
}
await browser.close();
console.log(`\n${total} violations against ${BASE}`);
process.exit(total ? 1 : 0);
