// Sprig daily (was Guide mode) check against a running site (default: live). Fakes the speaker and the microphone so it runs headless.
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
  // Each line "talks" for a realistic time. A line cut off and replaced at once by another (not by a click) is an overlap.
  window.__overlap = 0; let cur = null, tm = 0, cutAt = -1;
  const synth = { speaking: false, getVoices: () => [],
    cancel() { if (cur) { window.__cut = (window.__cut ?? 0) + 1; const u = cur; cur = null; cutAt = performance.now(); clearTimeout(tm); u.onerror && u.onerror({ error: "interrupted" }); } },
    speak(u) {
      if (performance.now() - cutAt < 60 && !/All done/.test(u.text)) window.__overlap += 1;
      cur = u; window.__spoken.push(u.text);
      tm = setTimeout(() => { if (cur === u) { cur = null; u.onend && u.onend(); } }, Math.min(1500, u.text.length * 20));
    } };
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
  const sw = page.getByRole("switch", { name: /Sprig daily/ }).locator("visible=true");
  await sw.waitFor({ timeout: 30_000 });
  check(`${tag}: switch starts Off, in words`, (await sw.getAttribute("aria-checked")) === "false" && /Off/.test(await sw.innerText()));
  await sw.click();
  check(`${tag}: switch shows On, in words`, (await sw.getAttribute("aria-checked")) === "true" && /Watching|Talking/.test(await sw.innerText()));
  const picker = page.getByTestId("guide-picker");
  check(`${tag}: picker opens with today's list and the tasks`, await picker.isVisible() && await picker.getByTestId("sprig-day").isVisible() && (await picker.locator("[data-day-pick]").count()) > 0);
  check(`${tag}: today's list names kinds and counts, never a card's words`, !SEALED.test(await picker.getByTestId("sprig-day").innerText()));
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
  await page.locator('dialog[open] [data-testid="guide-step"]', { hasText: "Step 4 of 4" }).waitFor({ timeout: 30_000 });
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
  check(`${tag}: at Fill in the approve step is yours, said in words, with no countdown`, await card.locator("[data-guide-yours]").isVisible() && (await card.locator("[data-guide-auto]").count()) === 0);
  await page.locator('[data-guide="approve"]').locator("visible=true").first().click();
  await page.waitForURL("**/work", { timeout: 20_000 }).catch(() => {});
  await page.locator('[data-testid="guide-step"]', { hasText: "Step 5 of 5" }).waitFor({ timeout: 30_000 });
  check(`${tag}: after the yes the guide goes to the Work board`, page.url().endsWith("/work"), page.url());
  await page.locator('[data-testid="guide-ring"][data-marked="added"]').waitFor({ timeout: 10_000 }).catch(() => {});
  check(`${tag}: the new card is ringed and labelled Just added`, (await page.locator('[data-testid="guide-ring"][data-marked="added"]').count()) === 1);
  await page.waitForTimeout(1500);
  const sits = await page.evaluate(() => { const r = document.querySelector('[data-testid="guide-ring"]')?.getBoundingClientRect(); if (!r) return 999; return Math.min(...[...document.querySelectorAll("[data-item],[data-proposal],[data-guide]")].filter((e) => e.getClientRects().length).map((e) => { const b = e.getBoundingClientRect(); return Math.abs(b.top - 6 - r.top) + Math.abs(b.left - 6 - r.left); })); });
  check(`${tag}: the ring sits on the card it marks (no drift)`, sits <= 8, `${Math.round(sits)}`);
  if (SHOTS) { await page.waitForTimeout(900); await page.screenshot({ path: `${SHOTS}/guide-added-${width}.png` }); }
  await page.goto(`${BASE}/intake`, { waitUntil: "networkidle" }).catch(() => {});
  await page.getByTestId("proposal").first().waitFor({ timeout: 10_000 }).catch(() => {});
  check(`${tag}: exactly one proposal approved, after the person's yes`, (await page.getByTestId("proposal").count()) === before - 1, `${before} -> ${await page.getByTestId("proposal").count()}`);

  // Task 3: ask the desk. The guide types a sample question and asks it (no data changes), then rings the answer.
  await page.getByRole("button", { name: /Tasks|Pick a task/ }).locator("visible=true").first().click();
  await page.getByTestId("guide-picker").getByRole("button", { name: /^Ask the desk a question/ }).click();
  await page.locator('[data-testid="guide-ring"][data-marked="answer"]').waitFor({ timeout: 40_000 }).catch(() => {});
  check(`${tag}: the guide asked a question and rings the answer`, (await page.locator('[data-guide="answer"]').count()) === 1 && (await page.locator('[data-testid="guide-ring"][data-marked="answer"]').count()) === 1);
  await page.getByRole("button", { name: "Stop", exact: true }).click();

  // Task 4: who owes what. The guide opens the pressure map by itself.
  await page.getByRole("button", { name: /Tasks|Pick a task/ }).locator("visible=true").first().click();
  await page.getByTestId("guide-picker").getByRole("button", { name: /^Find who owes what/ }).click();
  await page.locator('[data-guide="map"]').waitFor({ timeout: 60_000 }).catch(() => {});
  check(`${tag}: the guide opened the pressure map for you`, (await page.locator('[data-guide="map"]').count()) === 1);
  await page.getByRole("button", { name: "Stop", exact: true }).click();

  // Ask by voice: "how do I keep a card private" starts the seal task.
  await page.getByRole("button", { name: /Tasks|Pick a task/ }).locator("visible=true").first().click();
  await page.getByTestId("guide-picker").getByRole("button", { name: "Ask by voice" }).click();
  await page.waitForURL("**/work", { timeout: 15_000 }).catch(() => {});
  await card.waitFor({ state: "visible", timeout: 15_000 }).catch(() => {});
  check(`${tag}: a voice question starts the right task`, await card.innerText().then((t) => /Keep a card private/.test(t)).catch(() => false));
  await page.locator('[data-testid="guide-step"]', { hasText: "Step 3 of 6" }).waitFor({ timeout: 40_000 });
  await page.waitForTimeout(600);
  const sealedBefore = await page.getByRole("button", { name: "Unseal" }).count();
  await page.waitForTimeout(5000);
  check(`${tag}: the guide did not seal anything`, (await page.getByRole("button", { name: "Unseal" }).count()) === sealedBefore);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/guide-seal-${width}.png` });
  check(`${tag}: sealing always waits for the person, at every level`, /always waits for you/.test(await card.innerText()) && (await card.locator("[data-guide-auto-switch]").count()) === 0);
  if (width >= 861) {
    await page.locator('[data-guide="seal"]').locator("visible=true").first().click();
    await page.locator('[data-testid="guide-ring"][data-marked="sealed"]').waitFor({ timeout: 15_000 }).catch(() => {});
    check(`${tag}: after your click, Sprig rings the sealed card`, (await page.locator('[data-testid="guide-ring"][data-marked="sealed"]').count()) === 1 && (await page.getByRole("button", { name: "Unseal" }).count()) === sealedBefore + 1);
  }
  await page.getByRole("button", { name: "Stop", exact: true }).click();

  // Sprig daily: one of your own cards. Sprig takes you to it, points at its move arrow and waits; your tap moves it.
  await page.getByRole("button", { name: /Tasks|Pick a task/ }).locator("visible=true").first().click();
  const mineLate = page.getByTestId("guide-picker").locator('[data-day-pick="late"], [data-day-pick="soon"]').first();
  check(`${tag}: today's list has one of your own cards`, (await mineLate.count()) === 1);
  if (await mineLate.count()) {
    await mineLate.click();
    await page.waitForURL("**/work", { timeout: 15_000 }).catch(() => {});
    await page.getByText("Your turn").first().waitFor({ timeout: 45_000 }).catch(() => {});
    const target = await page.evaluate(() => { const r = document.querySelector('[data-testid="guide-ring"]'); const c = document.querySelector('[data-testid="guide-card"]'); if (!r || !c) return null; const a = r.getBoundingClientRect(), b = c.getBoundingClientRect(); return { overlap: Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)) }; });
    check(`${tag}: Sprig's card does not cover the arrow it points at`, !!target && target.overlap === 0, JSON.stringify(target));
    const lanesBefore = await page.evaluate(() => [...document.querySelectorAll("[data-item]")].map((e) => e.closest("section,ul")?.getAttribute("aria-label") ?? "").join("|"));
    await page.waitForTimeout(5000);
    const lanesWait = await page.evaluate(() => [...document.querySelectorAll("[data-item]")].map((e) => e.closest("section,ul")?.getAttribute("aria-label") ?? "").join("|"));
    check(`${tag}: Sprig did not move the card by itself`, lanesBefore === lanesWait);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/daily-move-${width}.png` });
    // Switching to Auto from the card: Sprig counts down and moves it itself (a low risk, undoable change).
    await page.evaluate(() => {
      window.__cut = 0; window.__autoStates = [];
      const note = () => { const v = document.querySelector("[data-guide-auto-state]")?.getAttribute("data-guide-auto-state"); if (v && window.__autoStates.at(-1) !== v) window.__autoStates.push(v); };
      new MutationObserver(note).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-guide-auto-state"] });
    });
    await card.locator("[data-guide-auto-switch]").click();
    await card.locator("[data-guide-auto]").waitFor({ timeout: 5000 }).catch(() => {});
    check(`${tag}: at Auto Sprig says it will press, with a countdown and Stop`, (await card.locator("[data-guide-auto]").count()) === 1);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/daily-auto-${width}.png` });
    await page.locator('[data-testid="guide-ring"][data-marked="moved"]').waitFor({ timeout: 20_000 }).catch(() => {});
    check(`${tag}: at Auto Sprig moves it and rings it Just moved`, (await page.locator('[data-testid="guide-ring"][data-marked="moved"]').count()) === 1);
    const states = await page.evaluate(() => window.__autoStates);
    check(`${tag}: the countdown starts only after Sprig finishes talking`, states[0] === "talk" && states.includes("count"), states.join(","));
    check(`${tag}: the press never cuts Sprig off mid line`, (await page.evaluate(() => window.__cut)) === 0, String(await page.evaluate(() => window.__cut)));
    await page.locator('[data-agentic="fill"]').locator("visible=true").first().click().catch(() => {});
    if (SHOTS) { await page.waitForTimeout(700); await page.screenshot({ path: `${SHOTS}/daily-moved-${width}.png` }); }
    await page.getByRole("button", { name: "Stop", exact: true }).click();
  }

  // Walk me through it: the whole day, from the top.
  await page.getByRole("button", { name: /Tasks|Pick a task/ }).locator("visible=true").first().click();
  await page.getByTestId("guide-picker").getByRole("button", { name: "Walk me through it" }).click();
  await card.waitFor({ state: "visible", timeout: 15_000 }).catch(() => {});
  check(`${tag}: walk me through it starts today's walk`, await card.isVisible() && /Today/.test(await card.innerText()));
  check(`${tag}: Sprig is on the card`, (await card.locator(".sprig").count()) === 1);
  if (SHOTS) { await page.waitForTimeout(900); await page.screenshot({ path: `${SHOTS}/daily-hello-${width}.png` }); }

  const spoken = await page.evaluate(() => window.__spoken.slice());
  // The switch turns it all off, and remembers.
  await sw.click();
  check(`${tag}: switch off hides the hand and caption`, (await page.getByTestId("guide-card").count()) === 0 && (await sw.getAttribute("aria-checked")) === "false");
  await sw.click();
  await page.reload({ waitUntil: "networkidle" });
  const sw2 = page.getByRole("switch", { name: /Sprig daily/ }).locator("visible=true");
  await sw2.waitFor();
  await page.waitForTimeout(300);
  check(`${tag}: switch remembers On after a reload`, (await sw2.getAttribute("aria-checked")) === "true");
  await sw2.click();

  check(`${tag}: captions were spoken`, spoken.length >= 4, `${spoken.length}`);
  const over = await page.evaluate(() => window.__overlap);
  check(`${tag}: no line started while another was still talking (except a person's own skip)`, over === 0, `${over}`);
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
