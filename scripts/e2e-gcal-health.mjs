// Settings > Connections > Google Calendar health card on the demo desk, with Google's answers stubbed (no live Google call):
// signals show, Sync now sends the reminder option, Google's reason shows as the last error, changing the reminder
// forces a resync, no sideways overflow at 390, 1280 and 2560 px. Usage: node scripts/e2e-gcal-health.mjs [url]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const base = process.argv[2] ?? "http://localhost:3311";
const b = await chromium.launch();
let fails = 0; const ok = (c, m) => { console.log(c ? "PASS" : "FAIL", m); if (!c) fails++; };
for (const w of [390, 1280, 2560]) {
  const p = await b.newPage({ viewport: { width: w, height: 900 } });
  let syncBody = null;
  await p.route("**/api/calendar/google?health=1", (r) => r.fulfill({ json: { enabled: true, connected: true, connectedAt: new Date().toISOString(), access: "ok", refreshable: true, calendar: true, events: 8 } }));
  await p.route("**/api/calendar/google", (r) => r.fulfill({ json: { enabled: true, connected: true, connectedAt: new Date().toISOString() } }));
  await p.route("**/api/calendar/google/sync", async (r) => { syncBody = JSON.parse(r.request().postData()); await r.fulfill({ json: { ok: true, added: 3, removed: 0, failed: 1, unchanged: 5, reason: "403 rateLimitExceeded" } }); });
  await p.goto(`${base}/settings?demo=1#connections`, { waitUntil: "networkidle" });
  const panel = p.locator("#google-calendar");
  await panel.waitFor({ timeout: 15000 });
  ok(await panel.getByText("Healthy").count() > 0 || await panel.getByText("Needs attention").count() > 0, `${w}: status chip`);
  ok(await panel.getByText("8 events from this desk").isVisible(), `${w}: event count`);
  await panel.getByRole("button", { name: "Sync now" }).click();
  await p.waitForTimeout(1500);
  ok(!!syncBody && syncBody.options?.alarm === 900, `${w}: sync sends day-before alarm`);
  ok(await panel.getByText("Google said: 403 rateLimitExceeded").isVisible(), `${w}: last error shown`);
  ok(await panel.getByText("Needs attention").isVisible(), `${w}: attention after a failure`);
  syncBody = null;
  await panel.locator("select").nth(1).selectOption("none");
  await p.waitForTimeout(1500);
  ok(!!syncBody && syncBody.options?.alarm === null && syncBody.options?.force === true, `${w}: reminder none forces resync`);
  ok(!JSON.stringify(syncBody?.cards ?? []).toLowerCase().includes("sealed"), `${w}: no sealed marker in payload`);
  const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ok(over <= 1, `${w}: no horizontal overflow (${over})`);
  await panel.screenshot({ path: `/tmp/gcal-${w}.png` });
  await p.close();
}
await b.close(); console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
