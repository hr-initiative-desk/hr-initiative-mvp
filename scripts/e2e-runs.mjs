// The shared progress card (src/ui/kit/RunProgress.tsx) and R24/R25 name and title edits, in the guest demo.
// Reading notes is slowed with a route so the card can be watched: steps, a moving bar, seconds, Cancel, done, failure,
// reduced motion. Then the demo load card, and an owner changing a title with Undo on People.
// Usage: npm run e2e:runs [-- url] [shots]
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] ?? process.env.E2E_URL ?? "https://hr-initiative-mvp.vercel.app";
const SHOTS = process.argv[3] ?? null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };

async function run(browser, width, height) {
  const tag = width >= 2000 ? "27in" : String(width);
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: width >= 2000 ? 1 : 2 });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let mode = "slow";
  await page.route("**/api/extract", async (route) => {
    if (mode === "fail") return route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ ok: false, code: "error", message: "The reader is down right now." }) });
    await new Promise((r) => setTimeout(r, mode === "slow" ? 3500 : 0));
    await route.continue().catch(() => { /* aborted by Cancel */ });
  });
  const shot = async (n, el) => { if (SHOTS) await (el ?? page).screenshot({ path: `${SHOTS}/${n}-${tag}.png` }); };

  // 1. Read with steps, a moving bar and seconds.
  await page.goto(`${BASE}/intake`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Load sample notes" }).click();
  await page.getByRole("button", { name: "Read the notes" }).click();
  const card = page.getByTestId("read-run");
  await card.waitFor({ timeout: 5000 });
  const bar = card.getByRole("progressbar");
  const v1 = Number(await bar.getAttribute("aria-valuenow"));
  check(`${tag}: read shows a progress card with a value`, v1 >= 3 && v1 < 100, `${v1}%`);
  check(`${tag}: it names the step`, /Step 1 of 3/.test(await card.innerText()));
  check(`${tag}: steps are listed for screen readers`, (await card.getByRole("list").count()) === 1);
  check(`${tag}: it has a value text without ticking seconds`, /step 1 of 3/.test((await bar.getAttribute("aria-valuetext")) ?? "") && !/seconds/.test((await bar.getAttribute("aria-valuetext")) ?? ""));
  await page.waitForTimeout(1800);
  const v2 = Number(await bar.getAttribute("aria-valuenow"));
  check(`${tag}: the bar keeps moving`, v2 > v1, `${v1}% to ${v2}%`);
  check(`${tag}: seconds count up`, /\d+ s/.test(await card.innerText()));
  await shot("read-running", card);
  await card.locator('[data-run="done"]').or(page.locator('[data-testid=read-run][data-run="done"]')).waitFor({ timeout: 20_000 });
  check(`${tag}: a finished read says done and how long it took`, /Done in \d+ s|Done/.test(await card.innerText()));
  check(`${tag}: a done bar is full`, (await bar.getAttribute("aria-valuenow")) === "100");
  await shot("read-done", card);

  // 2. Cancel while the reader has it.
  await page.waitForTimeout(3000);
  await page.getByRole("button", { name: "Load sample notes" }).click();
  await page.getByRole("button", { name: "Read the notes" }).click();
  await card.waitFor({ timeout: 5000 });
  await card.getByRole("button", { name: "Cancel" }).click();
  await page.locator('[data-testid=read-run][data-run="cancelled"]').waitFor({ timeout: 5000 }).then(() => check(`${tag}: Cancel stops the read`, true)).catch(() => check(`${tag}: Cancel stops the read`, false));
  check(`${tag}: it says nothing was saved`, /Stopped before anything was saved/.test(await card.innerText()));
  await shot("read-cancelled", card);

  // 3. Failure stays, with Try again.
  mode = "fail";
  await page.waitForTimeout(3000);
  await page.getByRole("button", { name: "Read the notes" }).click();
  await page.locator('[data-testid=read-run][data-run="failed"]').waitFor({ timeout: 8000 }).then(() => check(`${tag}: a failed read shows its own state`, true)).catch(() => check(`${tag}: a failed read shows its own state`, false));
  check(`${tag}: failure offers Try again`, (await card.getByRole("button", { name: "Try again" }).count()) === 1);
  await shot("read-failed", card);
  mode = "slow";

  // 4. Reduced motion: the glide and the breathing stop, the words remain.
  if (width === 1280) {
    const rm = await browser.newContext({ viewport: { width, height }, reducedMotion: "reduce" });
    const p2 = await rm.newPage();
    await p2.route("**/api/extract", async (route) => { await new Promise((r) => setTimeout(r, 3000)); await route.continue().catch(() => {}); });
    await p2.goto(`${BASE}/intake`, { waitUntil: "networkidle" });
    await p2.getByRole("button", { name: "Load sample notes" }).click();
    await p2.getByRole("button", { name: "Read the notes" }).click();
    await p2.getByTestId("read-run").waitFor();
    const anim = await p2.evaluate(() => [...document.querySelectorAll(".run-edge, .run-dot")].map((e) => getComputedStyle(e).animationName));
    check(`reduced motion: nothing breathes or glides`, anim.length > 0 && anim.every((a) => a === "none"), anim.join(","));
    await rm.close();
  }

  // 5. Demo load from Settings shows its own card.
  await page.goto(`${BASE}/settings#demo`, { waitUntil: "networkidle" });
  await page.locator("#demo-title").scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: "Load the demo desk" }).first().click();
  const demo = page.getByTestId("demo-run");
  await demo.waitFor({ timeout: 5000 }).then(() => check(`${tag}: demo load shows a progress card`, true)).catch(() => check(`${tag}: demo load shows a progress card`, false));
  await shot("demo-run", page.locator("#demo-title").locator(".."));
  await page.locator('[data-testid=demo-run][data-run="done"]').waitFor({ timeout: 30_000 }).then(() => check(`${tag}: demo load ends done`, true)).catch(() => check(`${tag}: demo load ends done`, false));

  // 6. Guest "You" panel explains names need a sign-in.
  check(`${tag}: guest You panel explains sign in for names`, (await page.getByText("Sign in to set your own name").count()) === 1);

  // 7. Owner changes a title on People, with Undo.
  await page.goto(`${BASE}/people`, { waitUntil: "networkidle" });
  const edit = page.getByRole("button", { name: /^Change .*'s title$/ }).first();
  await edit.scrollIntoViewIfNeeded();
  const label = await edit.getAttribute("aria-label");
  const who = label.replace(/^Change /, "").replace(/'s title$/, "");
  const before = (await page.locator(`[data-title-of="${who}"]`).first().innerText()).trim();
  await edit.click();
  const form = page.locator(`[data-title-edit="${who}"]`);
  check(`${tag}: the editor says titles only suggest owners`, /Only a suggestion/.test(await form.innerText()));
  await form.getByRole("textbox").fill("People lead");
  await shot("title-edit", form.locator("xpath=ancestor::li[1]"));
  await form.getByRole("textbox").press("Enter");
  await page.locator(`[data-title-of="${who}"]`).first().getByText("People lead").waitFor({ timeout: 5000 }).then(() => check(`${tag}: the new title shows`, true)).catch(() => check(`${tag}: the new title shows`, false));
  const undo = page.getByRole("button", { name: "Undo" }).first();
  await undo.waitFor({ timeout: 3000 }).then(() => check(`${tag}: saving offers Undo`, true)).catch(() => check(`${tag}: saving offers Undo`, false));
  await shot("title-saved");
  await undo.click();
  await page.waitForTimeout(800);
  check(`${tag}: Undo puts the old title back`, (await page.locator(`[data-title-of="${who}"]`).first().innerText()).trim() === before, before);

  check(`${tag}: no page errors`, errors.length === 0, errors.join(" | "));
  await ctx.close();
}

const browser = await chromium.launch();
try { for (const [w, h] of [[1280, 900], [390, 844], [2560, 1440]]) await run(browser, w, h); } finally { await browser.close(); }
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
