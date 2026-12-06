// Pop out Sprig, checked against a running site (default: live). Runs in Chromium, which has Document Picture-in-Picture.
// Proves: the header button shows where the API exists and is absent where it does not; the pop-out window shows a counts-only
// status chip (never a proposal title); the Live Room and Intake links point at the right pages; Quiet mode flips the chip and
// is remembered; push to talk shows its "Listening" banner only while listening and stops on Stop and after 60 seconds;
// a typed note sent from the window lands in Needs your yes as a proposal (the built-in reader, so no AI key is spent).
// Chromium cannot screenshot the pop-out window itself, so shots clone its document into a 280 by 400 page.
// Usage: node scripts/e2e-sprig-pop.mjs [url] [shotDir]
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.argv[2] ?? "https://hr-initiative-mvp.vercel.app";
const SHOTS = process.argv[3] ?? null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };

const FAKE_SPEECH = () => {
  window.__starts = 0;
  window.SpeechRecognition = class {
    start() { window.__starts++; }
    abort() {}
    stop() {
      queueMicrotask(() => {
        if (this.onresult) this.onresult({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: "Order the badges by Monday" } }] });
        if (this.onend) this.onend();
      });
    }
  };
};
const NO_PIP = () => { try { delete window.documentPictureInPicture; } catch { /* fall through */ } if ("documentPictureInPicture" in window) Object.defineProperty(window, "documentPictureInPicture", { value: undefined, configurable: true }); };

/** Runs fn(pipWindow, arg) inside the main page, against the pop-out window. */
const inPip = (page, fn, arg) => page.evaluate(([src, a]) => { const w = window.documentPictureInPicture.window; if (!w) return null; return new Function("w", "a", `return (${src})(w, a)`)(w, a); }, [fn.toString(), arg]);
const pipText = (page) => inPip(page, (w) => w.document.body.innerText);
const pipClick = (page, sel, text) => inPip(page, (w, [s, t]) => { const el = [...w.document.querySelectorAll(s)].find((e) => !t || e.textContent.trim().startsWith(t)); if (!el) return false; el.click(); return true; }, [sel, text ?? null]);
const pipType = (page, v) => inPip(page, (w, val) => { const ta = w.document.querySelector("textarea"); Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype, "value").set.call(ta, val); ta.dispatchEvent(new w.Event("input", { bubbles: true })); return true; }, v);
const until = async (page, fn, arg, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await inPip(page, fn, arg).catch(() => false)) return true; await page.waitForTimeout(100); } return false; };

async function demo(browser, { width = 1280, height = 800, dark = false, fake = false, clock = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  const page = await ctx.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  if (dark) await page.addInitScript(() => localStorage.setItem("hrid-mode", "dark"));
  if (fake) await page.addInitScript(FAKE_SPEECH);
  if (clock) await page.clock.install();
  await page.goto(`${BASE}/?demo=1`, { waitUntil: "networkidle" });
  await page.getByRole("link", { name: /^Intake/ }).locator("visible=true").first().waitFor({ timeout: 20_000 });
  return { ctx, page, errors };
}
const button = (page) => page.getByTestId("sprig-pop-button").locator("visible=true");

/** Clones the pop-out document into a 280 by 400 page and screenshots it (Chromium cannot capture the real window). */
async function shotPip(browser, page, name) {
  if (!SHOTS) return;
  const html = await inPip(page, (w) => "<!doctype html>" + w.document.documentElement.outerHTML);
  const ctx = await browser.newContext({ viewport: { width: 280, height: 400 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  await p.route("**/__pip", (r) => r.fulfill({ contentType: "text/html", body: html.replace("<head>", `<head><base href="${BASE}/">`) }));
  await p.goto(`${BASE}/__pip`, { waitUntil: "networkidle" }).catch(() => {});
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${SHOTS}/pip-${name}.png` });
  await ctx.close();
}

const browser = await chromium.launch();
try {
  // 1. The full run at laptop width, light, with a fake speech recogniser and a controllable clock.
  {
    const { ctx, page, errors } = await demo(browser, { fake: true, clock: true });
    const btn = button(page);
    check("1280 px: the Pop out Sprig button is in the header", (await btn.count()) === 1 && (await btn.innerText()).trim() === "Pop out Sprig");
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/header-1280-light.png`, clip: { x: 0, y: 0, width: 1280, height: 120 } });

    // Collect every proposal and card title the desk shows, so none can appear in the pop-out window.
    const waitingBadge = Number((await page.locator('nav a[href="/intake"] b').first().innerText()).trim());
    await page.getByRole("link", { name: /^Intake/ }).locator("visible=true").first().click();
    await page.locator('[data-testid="proposal"]').first().waitFor({ timeout: 15_000 });
    const propTitles = await page.$$eval("[data-land-name]", (els) => els.map((e) => e.getAttribute("data-land-name")).filter(Boolean));
    await page.getByRole("link", { name: /^Work/ }).locator("visible=true").first().click();
    await page.locator('[data-testid="item"]').first().waitFor({ timeout: 15_000 });
    const cardTitles = await page.$$eval("[data-land-name]", (els) => els.map((e) => e.getAttribute("data-land-name")).filter(Boolean));
    const titles = [...new Set([...propTitles, ...cardTitles])].filter((s) => s.length > 6);
    check("the demo desk has proposal and card titles to look for", propTitles.length > 0 && cardTitles.length > 0, `${propTitles.length} proposals, ${cardTitles.length} cards`);

    await btn.click();
    check("opening it makes a Document Picture-in-Picture window", await page.waitForFunction(() => !!window.documentPictureInPicture.window, null, { timeout: 8000 }).then(() => true, () => false));
    check("the button now says Close Sprig", (await btn.innerText()).trim() === "Close Sprig");
    await until(page, (w) => !!w.document.querySelector('[data-testid="sprig-pop"]'));
    const chip = (await inPip(page, (w) => w.document.querySelector('[data-testid="sprig-pop-chip"]')?.textContent ?? "")) ?? "";
    check("the chip reads All clear, N things need you or Something needs you", /^(All clear|\d+ things? needs? you|Something needs you)$/.test(chip), chip);
    check("the chip count matches the Intake badge", chip === (waitingBadge === 1 ? "1 thing needs you" : `${waitingBadge} things need you`), `${chip} vs badge ${waitingBadge}`);
    const text = await pipText(page);
    const leaked = titles.filter((s) => text.includes(s));
    check("no proposal or card title appears in the pop-out window", leaked.length === 0, leaked[0] ?? `${titles.length} titles checked`);
    check("the window carries the app's styles (the kit's rounded buttons)", await inPip(page, (w) => { const b = w.document.querySelector('[data-testid="sprig-pop-send"]'); return !!b && w.getComputedStyle(b).borderRadius === "8px" && w.getComputedStyle(b).minHeight !== "0px"; }));
    const links = await inPip(page, (w) => [...w.document.querySelectorAll("a")].map((a) => [a.textContent.trim().replace(/\s*\d+$/, ""), a.href, a.target, a.rel]));
    const room = links.find((l) => l[0] === "Join the Live Room"), intake = links.find((l) => l[0] === "Open Needs your yes");
    check("Join the Live Room links to /room in a new tab", !!room && new URL(room[1]).pathname === "/room" && room[2] === "_blank" && /noopener/.test(room[3]), room?.[1]);
    check("Open Needs your yes links to /intake and shows the count", !!intake && new URL(intake[1]).pathname === "/intake" && (await pipText(page)).includes(`Open Needs your yes\n${waitingBadge}`), intake?.[1]);
    await shotPip(browser, page, "need-light");

    // Quiet mode.
    await pipClick(page, '[data-testid="sprig-pop-quiet"]');
    await until(page, (w) => w.document.querySelector('[data-testid="sprig-pop-chip"]')?.textContent === "Quiet mode, nudges paused");
    check("Quiet mode pauses the chip's nudge", (await pipText(page)).includes("Quiet mode, nudges paused") && !(await pipText(page)).includes(`${waitingBadge} things need you`));
    check("Quiet mode is remembered", (await page.evaluate(() => localStorage.getItem("hrid-sprig-quiet"))) === "1");
    check("Quiet mode shows as text, not colour alone", await inPip(page, (w) => w.document.querySelector('[data-testid="sprig-pop-quiet"]').getAttribute("aria-pressed") === "true" && /On/.test(w.document.querySelector('[data-testid="sprig-pop-quiet"]').innerText)));
    await shotPip(browser, page, "quiet-light");
    await pipClick(page, '[data-testid="sprig-pop-quiet"]');
    check("turning Quiet mode off brings the count back", await until(page, (w, n) => w.document.querySelector('[data-testid="sprig-pop-chip"]')?.textContent === (n === 1 ? "1 thing needs you" : `${n} things need you`), waitingBadge));

    // Push to talk.
    check("Talk shows where speech recognition exists", await inPip(page, (w) => !!w.document.querySelector('[data-testid="sprig-pop-talk"]')));
    check("no listening banner before Talk is pressed", !(await pipText(page)).includes("Listening."));
    await pipClick(page, '[data-testid="sprig-pop-talk"]');
    check("pressing Talk shows the Listening banner and starts one recogniser", await until(page, (w) => !!w.document.querySelector('[data-testid="sprig-pop-listening"]')) && (await page.evaluate(() => window.__starts)) === 1 && (await pipText(page)).includes("Listening. Only while this is lit."));
    await shotPip(browser, page, "listening-light");
    await pipClick(page, '[data-testid="sprig-pop-talk"]');
    check("pressing Stop ends listening and puts what was heard in the note", await until(page, (w) => !w.document.querySelector('[data-testid="sprig-pop-listening"]') && w.document.querySelector("textarea").value === "Order the badges by Monday"));
    await inPip(page, (w) => { [...w.document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Clear")?.click(); });
    await pipClick(page, '[data-testid="sprig-pop-talk"]');
    await until(page, (w) => !!w.document.querySelector('[data-testid="sprig-pop-listening"]'));
    await page.clock.fastForward(61_000);
    check("listening stops by itself after 60 seconds", await until(page, (w) => !w.document.querySelector('[data-testid="sprig-pop-listening"]')));
    await inPip(page, (w) => { [...w.document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Clear")?.click(); });

    // Send a typed note as a proposal.
    await pipClick(page, '[data-testid="sprig-pop-send"]');
    check("sending an empty note says to write one first", await until(page, (w) => w.document.querySelector('[data-testid="sprig-pop-msg"]').textContent.startsWith("Write or say a note first")));
    await pipType(page, "Dana will update the onboarding checklist by Friday.");
    await pipClick(page, '[data-testid="sprig-pop-send"]');
    check("Send as a proposal says it waits in Needs your yes", await until(page, (w) => w.document.querySelector('[data-testid="sprig-pop-msg"]').textContent.startsWith("Sent. It waits in Needs your yes."), null, 15_000));
    const after = await until(page, (w, n) => w.document.querySelector('[data-testid="sprig-pop-chip"]')?.textContent === `${n + 1} things need you`, waitingBadge, 8000);
    check("the note became one more proposal waiting for a yes (nothing went on the board)", after);
    const sentLink = await inPip(page, (w) => [...w.document.querySelectorAll('[data-testid="sprig-pop-msg"] a')].map((a) => new URL(a.href).pathname));
    check("the sent message links to /intake", JSON.stringify(sentLink) === '["/intake"]');
    await shotPip(browser, page, "sent-light");
    const after2 = await pipText(page);
    check("the new proposal's title is not shown either", !after2.includes("onboarding checklist"));

    // Close.
    await btn.click();
    check("Close Sprig closes the window and the button goes back", await page.waitForFunction(() => !window.documentPictureInPicture.window, null, { timeout: 5000 }).then(() => true, () => false) && (await btn.innerText()).trim() === "Pop out Sprig");
    await btn.click();
    await until(page, (w) => !!w.document.querySelector('[data-testid="sprig-pop"]'));
    await inPip(page, (w) => w.close());
    check("closing the window itself (pagehide) puts the button back", await page.waitForFunction(() => document.querySelector('[data-testid="sprig-pop-button"][data-state="closed"]'), null, { timeout: 5000 }).then(() => true, () => false));
    check("no page errors", errors.length === 0, errors[0] ?? "");
    await ctx.close();
  }

  // 2. No speech recognition: Talk is hidden, typing stays.
  {
    const { ctx, page } = await demo(browser);
    await page.evaluate(() => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; });
    await button(page).click();
    await until(page, (w) => !!w.document.querySelector('[data-testid="sprig-pop"]'));
    check("without speech recognition the Talk button is hidden and the note box stays", await inPip(page, (w) => !w.document.querySelector('[data-testid="sprig-pop-talk"]') && !!w.document.querySelector("textarea")));
    await ctx.close();
  }

  // 3. Dark mode, and the button at phone and 27 inch widths.
  for (const [width, height] of [[390, 844], [2560, 1440]]) {
    for (const dark of [false, true]) {
      const { ctx, page } = await demo(browser, { width, height, dark });
      const btn = button(page);
      check(`${width} px ${dark ? "dark" : "light"}: the button is visible and inside the screen`, (await btn.count()) === 1 && await btn.evaluate((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }));
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/header-${width}-${dark ? "dark" : "light"}.png`, clip: { x: 0, y: 0, width, height: width < 600 ? 420 : 120 } });
      if (width === 390) {
        await btn.click();
        await until(page, (w) => !!w.document.querySelector('[data-testid="sprig-pop"]'));
        check(`${width} px ${dark ? "dark" : "light"}: it opens from the phone header`, (await pipText(page)).includes("Join the Live Room"));
        check(`${width} px ${dark ? "dark" : "light"}: the window follows the app's light or dark mode`, (await inPip(page, (w) => w.document.documentElement.getAttribute("data-mode"))) === (dark ? "dark" : null));
        await shotPip(browser, page, `need-${dark ? "dark" : "light"}-from-390`);
      }
      await ctx.close();
    }
  }

  // 4. Where the API is missing the button is not there at all.
  for (const [width, height] of [[1280, 800], [390, 844]]) {
    const ctx = await browser.newContext({ viewport: { width, height } });
    const page = await ctx.newPage();
    await page.addInitScript(NO_PIP);
    await page.goto(`${BASE}/?demo=1`, { waitUntil: "networkidle" });
    await page.getByRole("link", { name: /^Intake/ }).locator("visible=true").first().waitFor({ timeout: 20_000 });
    check(`${width} px: without documentPictureInPicture the button is absent`, (await page.evaluate(() => typeof window.documentPictureInPicture)) === "undefined" && (await page.getByTestId("sprig-pop-button").count()) === 0 && (await page.getByText("Pop out Sprig").count()) === 0);
    await ctx.close();
  }
} finally { await browser.close(); }
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
