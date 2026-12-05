// Guide mode check against a running site (default: live). Fakes the speaker and the microphone so it runs headless.
// Turns the guide on, runs tasks end to end, proves the hand never presses Approve or Seal for you, proves nothing
// spoken carries a sealed category word, and checks the switch remembers its state.
// Usage: node scripts/e2e-guide.mjs [url] [shotDir]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.argv[2] ?? "https://hr-initiative-mvp.vercel.app";
const SHOTS = process.argv[3] ?? null;
const SEALED = /salary|salaries|raise|compensation|severance|fmla|leave of absence|medical|diagnosis|disability|accommodation|investigation|harassment|complaint|pip\b|performance improvement|termination|fired|write-up|warning/i;
const results = [];
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };

const FAKES = () => {
  window.__spoken = [];
  const synth = { speaking: false, getVoices: () => [], cancel() {}, speak(u) { window.__spoken.push(u.text); setTimeout(() => u.onend && u.onend(), 150); } };
  Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
  window.__say = "how do I keep a card private";
  window.SpeechRecognition = window.webkitSpeechRecognition = class {
    start() { setTimeout(() => { this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: window.__say }], { isFinal: true })] }); this.onend?.(); }, 200); }
    stop() { this.onend?.(); } abort() {}
  };
};

async function run(browser, width) {
  const tag = `${width} px`;
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await ctx.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(FAKES);
  await page.route("**/api/speak", (r) => (r.request().method() === "GET" ? r.fulfill({ json: { voice: "browser" } }) : r.fulfill({ status: 503, body: "" })));
  await page.goto(`${BASE}/?demo=1`, { waitUntil: "networkidle" });
  // Close the welcome tour banner if it is there, so it does not cover anything.
  const sw = page.getByRole("switch", { name: /Guide/ }).locator("visible=true");
  await sw.waitFor({ timeout: 30_000 });
  check(`${tag}: switch starts Off, in words`, (await sw.getAttribute("aria-checked")) === "false" && /Off/.test(await sw.innerText()));
  await sw.click();
  check(`${tag}: switch shows On, in words`, (await sw.getAttribute("aria-checked")) === "true" && /On|Talking/.test(await sw.innerText()));
  const picker = page.getByTestId("guide-picker");
  check(`${tag}: picker opens with what-next and the tasks`, await picker.isVisible() && await picker.getByText("What should I do next?").isVisible());
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/guide-picker-${width}.png` });

  // Task 1: look inside a card. The guide walks to Work and opens a card by itself (a safe screen move).
  await picker.getByRole("button", { name: /^Look inside a card/ }).click();
  const card = page.getByTestId("guide-card");
  await page.waitForURL("**/work", { timeout: 15_000 });
  await card.waitFor({ state: "visible", timeout: 15_000 });
  check(`${tag}: hand is on screen`, await page.getByTestId("guide-hand").count() === 1);
  await page.waitForSelector("dialog[open]", { timeout: 30_000 }).catch(() => {});
  check(`${tag}: guide opened a card for you`, await page.locator("dialog[open]").count() === 1);
  await page.waitForTimeout(1200);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/guide-drawer-${width}.png` });
  const inDialog = await page.locator('dialog[open] [data-testid="guide-card"]').count();
  check(`${tag}: caption moves into the open card, so its buttons work`, inDialog === 1);
  await page.locator("dialog[open] [data-guide-next]").click();
  await page.getByTestId("guide-picker").waitFor({ timeout: 20_000 });
  check(`${tag}: finishing a task closes the card it opened`, (await page.locator("dialog[open]").count()) === 0);
  check(`${tag}: finishing a task brings back the picker with a done note`, await page.getByText(/All done/).isVisible());
  await page.waitForTimeout(800);
  check(`${tag}: the closing line is spoken`, await page.evaluate(() => window.__spoken.some((t) => /All done/.test(t))));

  // Task 2: say yes to a proposal. The hand points at Approve and waits. It never presses it; your click moves it on.
  await page.getByTestId("guide-picker").getByRole("button", { name: /^Say yes to a proposal/ }).click();
  await page.waitForURL("**/intake", { timeout: 15_000 });
  await page.getByTestId("proposal").first().waitFor({ timeout: 15_000 });
  const before = await page.getByTestId("proposal").count();
  check(`${tag}: the demo has proposals to approve`, before > 0, `${before}`);
  await page.getByText("Your turn").first().waitFor({ timeout: 40_000 });
  check(`${tag}: approve step waits for your click`, await page.getByText("Your turn").first().isVisible());
  await page.waitForTimeout(6000);
  check(`${tag}: the guide did not approve anything`, (await page.getByTestId("proposal").count()) === before, `${before}`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/guide-approve-${width}.png` });
  await page.locator('[data-guide="approve"]').locator("visible=true").first().click();
  await page.getByText("Step 5 of 5").first().waitFor({ timeout: 10_000 });
  check(`${tag}: your own click moves the guide on`, await card.getByText("Step 5 of 5").isVisible());
  check(`${tag}: exactly one proposal approved, by you`, (await page.getByTestId("proposal").count()) === before - 1);
  await page.getByRole("button", { name: "End guide" }).click();

  // Ask by voice: "how do I keep a card private" starts the seal task.
  await page.getByRole("button", { name: /Tasks|Pick a task/ }).locator("visible=true").first().click();
  await page.getByTestId("guide-picker").getByRole("button", { name: "Ask by voice" }).click();
  await page.waitForURL("**/work", { timeout: 15_000 }).catch(() => {});
  await card.waitFor({ state: "visible", timeout: 15_000 }).catch(() => {});
  check(`${tag}: a voice question starts the right task`, await card.innerText().then((t) => /Keep a card private/.test(t)).catch(() => false));
  const sealedBefore = await page.getByRole("button", { name: "Unseal" }).count();
  await page.getByText("Step 3 of 5").first().waitFor({ timeout: 30_000 });
  await page.waitForTimeout(5000);
  check(`${tag}: the guide did not seal anything`, (await page.getByRole("button", { name: "Unseal" }).count()) === sealedBefore);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/guide-seal-${width}.png` });
  await page.getByRole("button", { name: "End guide" }).click();

  // What should I do next? runs a task picked from the desk's own counts.
  await page.getByRole("button", { name: /Tasks|Pick a task/ }).locator("visible=true").first().click();
  await page.getByRole("button", { name: /What should I do next/ }).click();
  await card.waitFor({ state: "visible", timeout: 15_000 }).catch(() => {});
  check(`${tag}: what-next starts a task`, await card.isVisible());

  const spoken = await page.evaluate(() => window.__spoken.slice());
  // The switch turns it all off, and remembers.
  await sw.click();
  check(`${tag}: switch off hides the hand and caption`, (await page.getByTestId("guide-card").count()) === 0 && (await sw.getAttribute("aria-checked")) === "false");
  await sw.click();
  await page.reload({ waitUntil: "networkidle" });
  const sw2 = page.getByRole("switch", { name: /Guide/ }).locator("visible=true");
  await sw2.waitFor();
  await page.waitForTimeout(300);
  check(`${tag}: switch remembers On after a reload`, (await sw2.getAttribute("aria-checked")) === "true");
  await sw2.click();

  check(`${tag}: captions were spoken`, spoken.length >= 4, `${spoken.length}`);
  const leak = spoken.find((t) => SEALED.test(t));
  check(`${tag}: nothing spoken carries a sealed word`, !leak, leak ?? "");
  check(`${tag}: no page errors`, errors.length === 0, errors[0] ?? "");
  await ctx.close();
}

const browser = await chromium.launch();
try { for (const w of [1280, 390]) await run(browser, w); } finally { await browser.close(); }
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
