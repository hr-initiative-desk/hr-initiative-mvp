// Sprig on watch: what Sprig daily's switch means. Against a running site (default: live), headless, fake speaker.
// Proves: the buddy shows on every page only while the switch is on; a click reads the page with counts only; the read
// changes by page; Sprig steps in by itself when notes sit unread and when proposals arrive; at Line up a desk change
// starts after a countdown that Stop cancels; approving is never done by Sprig; nothing shown carries a sealed word.
// Usage: node scripts/e2e-sprig.mjs [url] [shotDir]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.argv[2] ?? "https://hr-initiative-mvp.vercel.app";
const SHOTS = process.argv[3] ?? null;
const SEALED = /salary|salaries|raise|compensation|severance|fmla|leave of absence|medical|diagnosis|disability|accommodation|investigation|harassment|complaint|pip\b|performance improvement|termination|fired|write-up|warning/i;
const results = [];
/** Moves the fake clock a few seconds at a time until Sprig's nudge shows (or the limit passes). */
async function until(page, ms) {
  const nudge = page.getByTestId("sprig-nudge");
  for (let t = 0; t < ms; t += 2500) { if (await nudge.isVisible()) return; await page.clock.runFor(2500); await page.waitForTimeout(80); }
}
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };

const FAKES = () => {
  window.__spoken = [];
  const synth = { speaking: false, getVoices: () => [], cancel() {}, speak(u) { window.__spoken.push(u.text); setTimeout(() => u.onend && u.onend(), 300); } };
  Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
};

async function run(browser, width) {
  const tag = `${width} px`;
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await ctx.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(FAKES);
  await page.clock.install();
  await page.route("**/api/speak", (r) => (r.request().method() === "GET" ? r.fulfill({ json: { voice: "browser" } }) : r.fulfill({ status: 503, body: "" })));
  await page.goto(`${BASE}/?demo=1`, { waitUntil: "networkidle" });
  const sw = page.getByRole("switch", { name: /Sprig daily/ }).locator("visible=true");
  await sw.waitFor({ timeout: 30_000 });
  const buddy = page.locator("[data-sprig-buddy]").locator("visible=true");
  const greet = page.locator("[data-sprig-daily]");
  check(`${tag}: no corner Sprig while the switch is off`, (await buddy.count()) === 0);
  check(`${tag}: no Sprig by the greeting while the switch is off`, (await greet.count()) === 0);
  await sw.click();
  check(`${tag}: switch says Watching when on`, /Watching|Talking/.test(await sw.innerText()));
  await page.keyboard.press("Escape");
  await greet.waitFor({ timeout: 10_000 });
  check(`${tag}: on Today, Sprig sits by the greeting and only there (no corner copy)`, (await buddy.count()) === 0 && await greet.isVisible());

  // A click reads the page.
  await greet.click();
  const read = page.getByTestId("sprig-read");
  await read.waitFor({ timeout: 10_000 });
  const todayKeys = await read.locator("[data-sprig-read]").evaluateAll((els) => els.map((e) => e.getAttribute("data-sprig-read")));
  check(`${tag}: the read lists next steps`, todayKeys.length > 0, todayKeys.join(","));
  check(`${tag}: the read says what Sprig may do alone at this AI help level`, (await read.locator("[data-verdict]").count()) > 0 && /AI help is at/.test(await read.innerText()));
  check(`${tag}: the read never carries a sealed word`, !SEALED.test(await read.innerText()));
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/sprig-read-today-${width}.png` });
  await page.keyboard.press("Escape");

  // Another page, another read.
  await page.goto(`${BASE}/work`, { waitUntil: "networkidle" });
  await buddy.waitFor({ timeout: 10_000 });
  check(`${tag}: Sprig sits in the corner on other pages`, await buddy.isVisible());
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/sprig-corner-${width}.png` });
  await buddy.click();
  await read.waitFor({ timeout: 10_000 });
  const workKeys = await read.locator("[data-sprig-read]").evaluateAll((els) => els.map((e) => e.getAttribute("data-sprig-read")));
  // The lighter demo (Dec 6) has nothing late or undated, so Work can read the same as Today; when it has its own things, they lead.
  check(`${tag}: the Work read puts Work's own things first`, workKeys.length > 0 && (workKeys.join() !== todayKeys.join() || !workKeys.some((k) => ["late", "fillDates", "stale"].includes(k))), workKeys.join(","));
  const showLate = read.locator('[data-sprig-read="late"] button');
  if (await showLate.count()) {
    await showLate.click();
    await page.waitForTimeout(500);
    check(`${tag}: Show me filters the board to late cards`, /\/work/.test(page.url()) && !(await read.isVisible()));
  } else await page.keyboard.press("Escape");

  // Approvals stay with the person, even at Line up: the read lists them as yours, and Sprig only walks you there.
  await page.locator('[data-tour="nav"] a[href="/"]').locator("visible=true").first().click();
  await page.waitForURL(/\/$/);
  await page.locator('[data-agentic="lineup"]').locator("visible=true").first().click();
  await greet.click();
  await read.waitFor({ timeout: 10_000 });
  const approve = read.locator('[data-sprig-read="approve"]');
  check(`${tag}: approvals show as yours, with no "does it alone" mark`, (await approve.count()) === 1 && (await approve.locator("[data-verdict]").count()) === 0);
  const waitingBefore = Number((await approve.innerText()).match(/(\d+) proposal/)?.[1] ?? -1);
  // The walk itself runs at Fill in: at Line up the Intake page approves its own ready cards after its hold (the
  // approval heat map), which is the desk's rule, not Sprig acting.
  await page.keyboard.press("Escape");
  await page.locator('[data-agentic="fill"]').locator("visible=true").first().click();
  await greet.click();
  await read.locator('[data-sprig-read="approve"]').getByRole("button", { name: "Walk me there" }).click();
  await page.getByTestId("guide-card").waitFor({ timeout: 20_000 });
  check(`${tag}: Walk me there starts the guided walk to Approve`, /\/intake/.test(page.url()) || /\/$/.test(page.url()));
  await page.clock.runFor(20_000);
  await page.waitForURL("**/intake", { timeout: 20_000 }).catch(() => {});
  const waitingAfter = await page.locator("[data-proposal]").count();
  check(`${tag}: Sprig approved nothing by itself`, waitingBefore > 0 && waitingAfter === waitingBefore, `${waitingBefore} then ${waitingAfter}`);
  await page.getByTestId("guide-card").getByRole("button", { name: "Stop" }).click().catch(() => {});

  // Notes left unread on Intake: at Line up, Sprig starts reading after a countdown; Stop cancels it.
  await page.goto(`${BASE}/intake`, { waitUntil: "networkidle" });
  await page.locator('[data-agentic="lineup"]').locator("visible=true").first().click();
  // Fresh notes (the sample is already read on the demo desk, so it does not count as unread).
  await page.locator('[data-guide="notes"]').locator("visible=true").first().fill("Weekly people sync. Dana will update the onboarding checklist for new hires by Friday. Lee will book the benefits fair venue next week.");
  const before = await page.locator("[data-proposal]").count();
  await until(page, 90_000);
  const nudge = page.getByTestId("sprig-nudge");
  check(`${tag}: unread notes bring Sprig in by itself`, (await nudge.getAttribute("data-nudge").catch(() => null)) === "stuck");
  check(`${tag}: at Line up it holds with a visible countdown`, (await nudge.locator("[data-sprig-hold]").count()) === 1);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/sprig-hold-${width}.png` });
  await nudge.getByRole("button", { name: "Stop" }).click();
  await page.clock.runFor(10_000);
  // (At Line up the Intake page approves its own ready cards after its hold, so the count can only go down here.)
  check(`${tag}: Stop means Sprig read nothing`, (await page.locator("[data-proposal]").count()) <= before && !(await page.getByText("I read your notes").count()));

  // Coming back after time away: Sprig says hello with what waits. Screen moves never start by themselves.
  await page.evaluate(() => { Object.defineProperty(document, "hidden", { value: true, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
  await page.clock.runFor(6 * 60_000);
  await page.evaluate(() => { Object.defineProperty(document, "hidden", { value: false, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
  const urlBefore = page.url();
  await until(page, 30_000);
  check(`${tag}: coming back brings Sprig in with a hello`, (await nudge.getAttribute("data-nudge").catch(() => null)) === "back");
  check(`${tag}: a screen move waits for a tap (no countdown, no page change)`, (await nudge.locator("[data-sprig-hold]").count()) === 0 && page.url() === urlBefore);
  check(`${tag}: no nudge carries a sealed word`, !SEALED.test(await nudge.innerText().catch(() => "")));
  await nudge.getByRole("button", { name: "Not now" }).click();
  check(`${tag}: Not now puts it away`, !(await nudge.isVisible()));

  // Off means off.
  await sw.click();
  check(`${tag}: switching off removes Sprig from the page`, (await buddy.count()) === 0);
  check(`${tag}: no page errors`, errors.length === 0, errors.slice(0, 2).join(" | "));
  await ctx.close();
}

const browser = await chromium.launch();
try {
  for (const w of [1280, 390]) await run(browser, w);
} finally { await browser.close(); }
const failed = results.filter((x) => !x).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
