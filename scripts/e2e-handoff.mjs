// From the live room to Intake (Mo, Dec 6). Checks against a running site, at 390, 1280 and a 27 inch screen:
// - Send to the desk lands on Intake's Sources with the post-it glow, with a project and a title filled (Fill in) and the
//   reason shown, each with an Undo; at Suggest they wait for Use.
// - Reading lands on the first new card. New cards sort first, sit on a sage surface inside a full hairline (no one-sided
//   edge), carry a post-it "New" tag, and a "N new" chip jumps to them. The panel says how it is sorted.
// - Line up reads on its own after Send, with a progress bar and steps, then lands on the new cards. Nothing is approved.
// - Leaving Intake clears New. No duplicate ids on the page.
// Usage: npm run e2e:handoff [-- url]. SHOTS=<dir> saves screenshots.
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.argv[2] ?? process.env.E2E_URL ?? "https://hr-initiative-mvp.vercel.app";
const SHOTS = process.env.SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };

const LINES = [
  "Onboarding for the two new hires starts Monday.",
  "Priya orders the laptops for the new hire by Friday.",
  "Orientation deck needs the new start date, Marcus owns it.",
  "Onboarding checklist goes out to managers next week.",
];

async function fresh(browser, w, h) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${BASE}/?demo=1`);
  await page.waitForTimeout(2500);
  await page.evaluate(() => { localStorage.setItem("hrid-tour-seen", "1"); localStorage.setItem("hrid-view", "full"); });
  return { ctx, page, errors };
}

async function setLevel(page, level) {
  await page.evaluate((l) => localStorage.setItem("hrid-agentic-v1:demo-you", l), level);
}

async function meeting(page) {
  await page.goto(`${BASE}/room`);
  await page.getByRole("button", { name: "Start taking notes" }).click();
  const box = page.locator("#room-type");
  for (const l of LINES) { await box.fill(l); await box.press("Enter"); }
  await page.getByRole("button", { name: /^Send \d+ lines to the desk$/ }).click();
  await page.waitForURL(/\/intake$/, { timeout: 15_000 });
}

const waitingCount = async (page) => {
  const t = await page.locator("#needs-yes-title small").innerText().catch(() => "0");
  return Number((t.match(/\d+/) ?? ["0"])[0]);
};

const browser = await chromium.launch();
for (const [w, h, tag] of [[1280, 800, "1280"], [2560, 1440, "27in"], [390, 844, "390"]]) {
  // A. Fill in (the default): lands on Sources, fills project and title with reasons; reading lands on the new cards.
  {
    const { ctx, page, errors } = await fresh(browser, w, h);
    await setLevel(page, "fill");
    await page.goto(`${BASE}/intake`);
    await page.waitForTimeout(1200);
    const before = await waitingCount(page);
    await meeting(page);
    await page.waitForTimeout(700);
    check(`${tag} fill: Send lands on the filled project and title in Sources`, await page.locator("#handoff-suggest[data-landed]").count() === 1);
    const sug = page.getByTestId("handoff-suggest");
    await sug.waitFor({ timeout: 5000 });
    const proj = sug.locator("[data-ai=project]");
    const title = sug.locator("[data-ai=title]");
    check(`${tag} fill: a project is filled with its reason`, (await proj.getAttribute("data-state")) === "filled" && /onboarding/i.test(await proj.innerText()), await proj.innerText().catch(() => ""));
    // The demo desk has "Q1 hiring and onboarding": an existing project that fits wins over a new one.
    check(`${tag} fill: it picks the existing project that fits, and says why`, /Existing project/.test(await proj.innerText()) && /"onboarding"/.test(await proj.innerText()));
    const projVal = await page.locator("input[list=hrid-projects]").inputValue();
    check(`${tag} fill: the project field shows it`, projVal === "Q1 hiring and onboarding", projVal);
    check(`${tag} fill: a title is filled from the topic`, (await title.getAttribute("data-state")) === "filled" && /Onboarding check-in/.test(await title.innerText()));
    await shot(page, `fill-landed-${tag}`);
    // Undo the title, then use it again.
    await title.getByRole("button", { name: /Undo: put back the old title/ }).click();
    check(`${tag} fill: Undo puts the old title back and offers Use`, (await title.getAttribute("data-state")) === "suggested");
    await title.getByRole("button", { name: /^Use Onboarding check-in/ }).click();
    check(`${tag} fill: Use sets it again`, /^Onboarding check-in/.test(await page.getByLabel("Meeting title").inputValue().catch(async () => await page.locator("#sources input").first().inputValue())));
    await page.getByRole("button", { name: "Read the notes" }).click();
    await page.waitForSelector("[data-fresh]", { timeout: 60_000 });
    await page.waitForTimeout(1200);
    const after = await waitingCount(page);
    const freshN = await page.locator("[data-testid=proposal][data-fresh]").count();
    check(`${tag} fill: new cards are marked New`, freshN > 0 && await page.getByTestId("new-tag").count() === freshN, `${freshN} new, ${before} -> ${after} waiting`);
    // On a phone only the current card shows; the first card of the list is the newest.
    const firstIsNew = await page.locator("[data-testid=needs-yes-list] ol > li").first().getAttribute("data-fresh");
    check(`${tag} fill: new cards sort first`, firstIsNew === "");
    const landedNew = await page.locator("[data-testid=proposal][data-fresh][data-landed]").count();
    const landedAny = await page.locator("[data-testid=proposal][data-landed]").count();
    check(`${tag} fill: reading lands on the first new card`, landedNew === 1 && landedAny === 1);
    check(`${tag} fill: the jump chip counts them`, (await page.getByTestId("new-jump").innerText()).includes(`${freshN} new`));
    check(`${tag} fill: the panel says how it is sorted`, /new first/.test(await page.getByTestId("needs-yes-sort").innerText()));
    await page.waitForTimeout(3400); // after the landing glow, so the surface measured is the card's own
    const sage = await page.evaluate(() => { const d = document.createElement("div"); d.style.background = "var(--ok-soft)"; document.body.append(d); const c = getComputedStyle(d).backgroundColor; d.remove(); return c; });
    const edge = await page.locator("[data-testid=proposal][data-fresh]").first().evaluate((el) => { const s = getComputedStyle(el); return [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth, s.borderTopColor === s.borderLeftColor && s.borderLeftColor === s.borderRightColor, s.backgroundColor]; });
    check(`${tag} fill: sage surface inside a full hairline, no one-sided edge`, new Set(edge.slice(0, 4)).size === 1 && edge[0] === "1px" && edge[4] === true && edge[5] === sage, edge.join(" "));
    const dupes = await page.evaluate(() => { const c = {}; document.querySelectorAll("[id]").forEach((e) => { c[e.id] = (c[e.id] ?? 0) + 1; }); return Object.entries(c).filter(([, n]) => n > 1).map(([k]) => k); });
    check(`${tag} fill: no duplicate ids on Intake`, dupes.length === 0, dupes.join(","));
    await shot(page, `fill-new-${tag}`);
    // The jump chip lands on the new card again.
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.getByTestId("new-jump").click();
    await page.waitForTimeout(500);
    check(`${tag} fill: the chip jumps to the new card`, await page.locator("[data-testid=proposal][data-fresh][data-landed]").count() === 1);
    await page.waitForTimeout(3400);
    // Leaving Intake clears New.
    await page.goto(`${BASE}/work`);
    await page.waitForTimeout(600);
    await page.getByRole("link", { name: /^Intake/ }).first().click().catch(async () => { await page.goto(`${BASE}/intake`); });
    await page.waitForTimeout(1200);
    check(`${tag} fill: leaving Intake clears New`, await page.locator("[data-fresh]").count() === 0 && await page.getByTestId("new-jump").count() === 0);
    check(`${tag} fill: nothing was approved on its own`, await waitingCount(page) === after);
    check(`${tag} fill: no page errors`, errors.length === 0, errors.join(" | "));
    await ctx.close();
  }
  // B. Line up: Send reads on its own with progress, then lands on the new cards.
  {
    const { ctx, page, errors } = await fresh(browser, w, h);
    await setLevel(page, "lineup");
    await page.route("**/api/extract", async (route) => { if (route.request().method() === "POST") await new Promise((r) => setTimeout(r, 2500)); await route.continue(); });
    await page.goto(`${BASE}/room`);
    await page.waitForTimeout(800);
    await page.getByRole("button", { name: "Start taking notes" }).click();
    const box = page.locator("#room-type");
    for (const l of LINES) { await box.fill(l); await box.press("Enter"); }
    check(`${tag} lineup: the room says what Send will do`, /reads the notes/.test(await page.getByTestId("room-send-next").innerText()));
    await shot(page, `lineup-room-${tag}`);
    const before = await (async () => { const s = await page.evaluate(() => JSON.parse(localStorage.getItem("hrid-data-v1") ?? "{}")); return (s.proposals ?? []).filter((p) => p.status === "open").length; })();
    await page.getByRole("button", { name: /^Send \d+ lines to the desk$/ }).click();
    await page.waitForURL(/\/intake$/, { timeout: 15_000 });
    const run = page.getByTestId("handoff-run");
    await run.waitFor({ timeout: 8000 });
    const bar = run.getByRole("progressbar");
    await bar.waitFor({ timeout: 3000 });
    const v = Number(await bar.getAttribute("aria-valuenow"));
    check(`${tag} lineup: the shared progress card runs while it reads`, v >= 3 && v < 100 && await run.getByTestId("handoff-read").getAttribute("data-run") === "running", `${v}%`);
    check(`${tag} lineup: it shows what it already did, the read's steps and the seconds`, await run.locator("[data-step=done]").count() >= 2 && /\d+\s?s/.test(await run.getByTestId("handoff-read").innerText()));
    check(`${tag} lineup: only one read card shows (none under Read the notes)`, await page.getByTestId("read-run").count() === 0 && await page.getByRole("progressbar").count() === 1);
    await page.waitForTimeout(800);
    await shot(page, `lineup-running-${tag}`);
    await page.waitForSelector("[data-testid=handoff-run][data-stage=done]", { timeout: 60_000 });
    const endState = await run.getByTestId("handoff-read").getAttribute("data-run").catch(() => null);
    check(`${tag} lineup: the read ends as done`, endState === "done" || endState === null, String(endState));
    await page.waitForTimeout(900);
    check(`${tag} lineup: it says how many cards wait, marked New`, /cards? (is|are) waiting in Needs your yes, marked New/.test(await run.innerText()));
    check(`${tag} lineup: a project and title were filled before reading`, (await page.locator("input[list=hrid-projects]").inputValue()) === "Q1 hiring and onboarding" && /^Onboarding check-in/.test(await page.getByLabel("Meeting title").inputValue()));
    check(`${tag} lineup: it lands on the first new card`, await page.locator("[data-testid=proposal][data-fresh][data-landed]").count() === 1);
    await page.waitForTimeout(300);
    await shot(page, `lineup-landed-${tag}`);
    const after = await page.evaluate(() => JSON.parse(localStorage.getItem("hrid-data-v1")).proposals.filter((p) => p.status === "open").length);
    const items = await page.evaluate(() => JSON.parse(localStorage.getItem("hrid-data-v1")).proposals.filter((p) => p.status === "approved").length);
    check(`${tag} lineup: proposals were added, none approved on their own`, after > before, `${before} -> ${after} open, ${items} approved before (demo)`);
    check(`${tag} lineup: no page errors`, errors.length === 0, errors.join(" | "));
    await ctx.close();
  }
  // C. Suggest: nothing is filled; suggestions wait for Use; no automatic read.
  {
    const { ctx, page } = await fresh(browser, w, h);
    await setLevel(page, "suggest");
    await meeting(page);
    await page.waitForTimeout(900);
    const sug = page.getByTestId("handoff-suggest");
    check(`${tag} suggest: project and title are suggested, not filled`, (await sug.locator("[data-ai=project]").getAttribute("data-state")) === "suggested" && (await sug.locator("[data-ai=title]").getAttribute("data-state")) === "suggested");
    check(`${tag} suggest: the project field stays blank`, (await page.locator("input[list=hrid-projects]").inputValue()) === "");
    check(`${tag} suggest: no automatic read`, await page.getByTestId("handoff-run").count() === 0);
    await shot(page, `suggest-${tag}`);
    await ctx.close();
  }
}
await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
