// Pop out Sprig (Sprig herself is the interface: big living character, speech bubble, menu bubble), checked against a running site (default: live). Runs in Chromium, which has Document Picture-in-Picture.
// Proves: the header button shows where the API exists and is absent where it does not; the pop-out window shows a counts-only
// speech line and status (counts only, never a proposal title); pressing Sprig makes her laugh for 0.9 s and opens the menu; the
// Live Room and Intake links point at the right pages; Quiet mode flips the status and is remembered; push to talk shows its "Listening" banner only while listening and stops on Stop and after 60 seconds;
// a typed note sent from the window lands in Needs your yes as a proposal (the built-in reader, so no AI key is spent).
// Chromium cannot screenshot the pop-out window itself, so shots clone its document into a 340 by 600 page.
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
const pipEl = (page, id) => inPip(page, (w, i) => !!w.document.querySelector(`[data-testid="${i}"]`), id);
const openMenu = async (page) => { if (!(await pipEl(page, "sprig-pop-menu"))) await pipClick(page, '[data-testid="sprig-pop-sprig"]'); await until(page, (w) => !!w.document.querySelector('[data-testid="sprig-pop-menu"]')); };
const openNote = async (page) => { await openMenu(page); if (!(await pipEl(page, "sprig-pop-note"))) await pipClick(page, '[data-testid="sprig-pop-note-toggle"]'); await until(page, (w) => !!w.document.querySelector("textarea")); };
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

/** Clones the pop-out document into a 340 by 600 page and screenshots it (Chromium cannot capture the real window). */
async function shotPip(browser, page, name) {
  if (!SHOTS) return;
  const html = await inPip(page, (w) => "<!doctype html>" + w.document.documentElement.outerHTML);
  const ctx = await browser.newContext({ viewport: { width: 340, height: 600 }, deviceScaleFactor: 2 });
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
    const sayLine = (await inPip(page, (w) => w.document.querySelector('[data-testid="sprig-pop-say"]')?.textContent ?? "")) ?? "";
    const sayFor = (n) => (n === 0 ? "" : n === 1 ? "Something needs your yes." : `${n} things need your yes.`);
    check("Sprig is large and sits bottom right on paper", await inPip(page, (w) => { const b = w.document.querySelector('[data-testid="sprig-pop-sprig"]').getBoundingClientRect(); const bg = w.getComputedStyle(w.document.querySelector('[data-testid="sprig-pop"]')).backgroundColor; return b.width >= 140 && b.width <= 160 && w.innerWidth - b.right <= 16 && w.innerHeight - b.bottom <= 16 && bg !== "rgba(0, 0, 0, 0)"; }));
    check("the speech bubble says N things need your yes (counts only) and matches the Intake badge", sayLine === sayFor(waitingBadge), `"${sayLine}" vs badge ${waitingBadge}`);
    check("the speech bubble is a full-width 12px card with a tail", await inPip(page, (w) => { const b = w.document.querySelector('[data-testid="sprig-pop-say-bubble"]'); if (!b) return false; return b.offsetWidth >= w.innerWidth - 30 && w.getComputedStyle(b, "::after").content !== "none" && w.getComputedStyle(b).borderRadius === "12px"; }));
    check("Sprig idles: bob, blink, leaf sway and paperclip swing are running", await inPip(page, (w) => ["sprig-bob", "sprig-eyes", "sprig-leaf-l", "sprig-badge"].every((c) => { const el = w.document.querySelector("." + c); return !!el && w.getComputedStyle(el).animationName !== "none"; })));
    check("the menu is closed until Sprig is pressed", !(await pipEl(page, "sprig-pop-menu")) && (await inPip(page, (w) => w.document.querySelector('[data-testid="sprig-pop-sprig"]').getAttribute("aria-expanded"))) === "false");
    await shotPip(browser, page, "idle-bubble-light");
    await openMenu(page);
    check("pressing Sprig opens the menu and makes her laugh (closed-eye arcs, open mouth)", await inPip(page, (w) => w.document.querySelector('[data-testid="sprig-pop-sprig"]').getAttribute("data-laugh") === "true" && w.getComputedStyle(w.document.querySelector(".sprig-laugh-face")).opacity === "1" && w.getComputedStyle(w.document.querySelector(".sprig-calm-face")).opacity === "0"));
    await shotPip(browser, page, "laugh-menu-light");
    await page.clock.fastForward(950);
    check("the laugh lasts 0.9 s, then she calms", await until(page, (w) => w.document.querySelector('[data-testid="sprig-pop-sprig"]').getAttribute("data-laugh") === "false" && w.getComputedStyle(w.document.querySelector(".sprig-laugh-face")).opacity === "0"));
    check("the speech bubble steps aside while the menu is open", !(await pipEl(page, "sprig-pop-say-bubble")));
    await openNote(page);
    check("the chip reads All clear, N things need you or Something needs you", /^(All clear|\d+ things? needs? you|Something needs you)$/.test(chip), chip);
    check("the chip count matches the Intake badge", chip === (waitingBadge === 1 ? "1 thing needs you" : `${waitingBadge} things need you`), `${chip} vs badge ${waitingBadge}`);
    const text = await pipText(page);
    const leaked = titles.filter((s) => text.includes(s));
    check("no proposal or card title appears in the pop-out window", leaked.length === 0, leaked[0] ?? `${titles.length} titles checked`);
    check("the window carries the app's styles (the kit's rounded buttons)", await inPip(page, (w) => { const b = w.document.querySelector('[data-testid="sprig-pop-send"]'); return !!b && w.getComputedStyle(b).borderRadius === "8px" && w.getComputedStyle(b).minHeight !== "0px"; }));
    const links = await inPip(page, (w) => [...w.document.querySelectorAll("a")].map((a) => [a.textContent.trim().replace(/\s*\d+$/, ""), a.href, a.target, a.rel]));
    const room = links.find((l) => l[0] === "Join the Live Room"), intake = links.find((l) => l[0] === "Needs your yes");
    check("Join the Live Room links to /room in a new tab", !!room && new URL(room[1]).pathname === "/room" && room[2] === "_blank" && /noopener/.test(room[3]), room?.[1]);
    check("Needs your yes links to /intake and shows the count chip", !!intake && new URL(intake[1]).pathname === "/intake" && (await inPip(page, (w) => w.document.querySelector('[data-testid="sprig-pop-count"]').textContent)) === String(waitingBadge), intake?.[1]);
    check("menu holds Live Room, Note to the desk, Needs your yes, Quiet mode (switch) and Close Sprig", await inPip(page, (w) => { const m = w.document.querySelector('[data-testid="sprig-pop-menu"]'); const t = m.innerText; return ["Join the Live Room", "Note to the desk", "Needs your yes", "Quiet mode", "Close Sprig"].every((x) => t.includes(x)) && m.querySelector('[data-testid="sprig-pop-quiet"]').getAttribute("role") === "switch"; }));
    await shotPip(browser, page, "menu-note-light");

    // Quiet mode.
    await pipClick(page, '[data-testid="sprig-pop-quiet"]');
    await until(page, (w) => w.document.querySelector('[data-testid="sprig-pop-chip"]')?.textContent === "Quiet mode, nudges paused");
    check("Quiet mode pauses the nudge (status says so, no count chip)", (await inPip(page, (w) => w.document.querySelector('[data-testid="sprig-pop-chip"]').textContent)) === "Quiet mode, nudges paused" && !(await pipEl(page, "sprig-pop-count")));
    await pipClick(page, '[data-testid="sprig-pop-sprig"]');
    await until(page, (w) => !w.document.querySelector('[data-testid="sprig-pop-menu"]'));
    check("while quiet, Sprig says nothing (no speech bubble)", !(await pipEl(page, "sprig-pop-say-bubble")));
    await shotPip(browser, page, "quiet-light");
    await openMenu(page);
    check("Quiet mode is remembered", (await page.evaluate(() => localStorage.getItem("hrid-sprig-quiet"))) === "1");
    check("Quiet mode shows as text, not colour alone, and as aria-checked", await inPip(page, (w) => w.document.querySelector('[data-testid="sprig-pop-quiet"]').getAttribute("aria-checked") === "true" && /On/.test(w.document.querySelector('[data-testid="sprig-pop-quiet"]').innerText)));
    await pipClick(page, '[data-testid="sprig-pop-quiet"]');
    check("turning Quiet mode off brings the count back", await until(page, (w, n) => w.document.querySelector('[data-testid="sprig-pop-chip"]')?.textContent === (n === 1 ? "1 thing needs you" : `${n} things need you`) && w.document.querySelector('[data-testid="sprig-pop-count"]')?.textContent === String(n), waitingBadge));
    await openNote(page);

    // Push to talk.
    check("Talk shows where speech recognition exists", await inPip(page, (w) => !!w.document.querySelector('[data-testid="sprig-pop-talk"]')));
    check("no listening banner before Talk is pressed", !(await pipText(page)).includes("Listening."));
    await pipClick(page, '[data-testid="sprig-pop-talk"]');
    check("pressing Talk shows the Listening banner and starts one recogniser", await until(page, (w) => !!w.document.querySelector('[data-testid="sprig-pop-listening"]')) && (await page.evaluate(() => window.__starts)) === 1 && (await pipText(page)).includes("Listening. Only while this is lit."));
    await shotPip(browser, page, "listening-light");
    await pipClick(page, '[data-testid="sprig-pop-sprig"]');
    check("the Listening banner stays visible even with the menu closed", await until(page, (w) => !w.document.querySelector('[data-testid="sprig-pop-menu"]') && !!w.document.querySelector('[data-testid="sprig-pop-listening"]')));
    await openNote(page);
    await pipClick(page, '[data-testid="sprig-pop-talk"]');
    check("pressing Stop ends listening and puts what was heard in the note", await until(page, (w) => !w.document.querySelector('[data-testid="sprig-pop-listening"]') && w.document.querySelector("textarea").value === "Order the badges by Monday"));
    await inPip(page, (w) => { [...w.document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Clear")?.click(); });
    await pipClick(page, '[data-testid="sprig-pop-talk"]');
    await until(page, (w) => !!w.document.querySelector('[data-testid="sprig-pop-listening"]'));
    await page.clock.fastForward(61_000);
    check("listening stops by itself after 60 seconds", await until(page, (w) => !w.document.querySelector('[data-testid="sprig-pop-listening"]')));
    await inPip(page, (w) => { [...w.document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Clear")?.click(); });

    // Send a typed note as a proposal.
    await openNote(page);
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
    await openNote(page);
    check("without speech recognition the Talk button is hidden and the note box stays", await inPip(page, (w) => !w.document.querySelector('[data-testid="sprig-pop-talk"]') && !!w.document.querySelector("textarea")));
    await ctx.close();
  }

  // 2b. Keyboard, Close Sprig item, and reduced motion.
  {
    const { ctx, page } = await demo(browser);
    await button(page).click();
    await until(page, (w) => !!w.document.querySelector('[data-testid="sprig-pop-sprig"]'));
    await inPip(page, (w) => w.document.querySelector('[data-testid="sprig-pop-sprig"]').focus());
    await inPip(page, (w) => { const b = w.document.querySelector('[data-testid="sprig-pop-sprig"]'); b.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Enter", bubbles: true })); return true; });
    check("Sprig is a real button: focusable, labelled, aria-expanded", await inPip(page, (w) => { const b = w.document.querySelector('[data-testid="sprig-pop-sprig"]'); return b.tagName === "BUTTON" && !!b.getAttribute("aria-label") && b.hasAttribute("aria-expanded"); }));
    await openMenu(page);
    await inPip(page, (w) => { const el = w.document.querySelector('[data-testid="sprig-pop"]'); el.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Escape", bubbles: true })); return true; });
    check("Escape closes the menu", await until(page, (w) => !w.document.querySelector('[data-testid="sprig-pop-menu"]')));
    await openMenu(page);
    await pipClick(page, '[data-testid="sprig-pop-close"]');
    check("the Close Sprig item closes the window", await page.waitForFunction(() => !window.documentPictureInPicture.window, null, { timeout: 5000 }).then(() => true, () => false));
    await ctx.close();
    const rm = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
    const rp = await rm.newPage();
    await rp.goto(`${BASE}/?demo=1`, { waitUntil: "networkidle" });
    await rp.getByRole("link", { name: /^Intake/ }).locator("visible=true").first().waitFor({ timeout: 20_000 });
    await button(rp).click();
    await until(rp, (w) => !!w.document.querySelector('[data-testid="sprig-pop-sprig"]'));
    check("under reduced motion the idle motion is off", await inPip(rp, (w) => ["sprig-bob", "sprig-eyes", "sprig-leaf-l", "sprig-badge"].every((c) => w.getComputedStyle(w.document.querySelector("." + c)).animationName === "none")));
    await rm.close();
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
        await openMenu(page);
        check(`${width} px ${dark ? "dark" : "light"}: it opens from the phone header`, (await pipText(page)).includes("Join the Live Room"));
        check(`${width} px ${dark ? "dark" : "light"}: the window follows the app's light or dark mode`, (await inPip(page, (w) => w.document.documentElement.getAttribute("data-mode"))) === (dark ? "dark" : null));
        await shotPip(browser, page, `menu-${dark ? "dark" : "light"}-from-390`);
        await pipClick(page, '[data-testid="sprig-pop-sprig"]');
        await until(page, (w) => !w.document.querySelector('[data-testid="sprig-pop-menu"]'));
        await shotPip(browser, page, `idle-${dark ? "dark" : "light"}-from-390`);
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

  // 5. The call-out for guests and new people: card on Today, header button made prominent, dismissal, no-API hint.
  {
    const { ctx, page, errors } = await demo(browser);
    const promo = page.getByTestId("sprig-promo");
    await promo.waitFor({ timeout: 15_000 }).catch(() => {});
    check("promo: a fresh guest sees the Pop out Sprig card on Today with Sprig on it", (await promo.count()) === 1 && (await promo.locator(".sprig").count()) === 1 && /Meet Sprig\. Pop her out and she floats over your other windows\./.test(await promo.innerText()));
    check("promo: the card sits above the tour welcome banner", await page.evaluate(() => { const a = document.querySelector('[data-testid="sprig-promo"]'), b = document.querySelector('[aria-labelledby="welcome-title"]'); return !!a && (!b || !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)); }));
    const hb = button(page);
    check("promo: the header button is the filled attention style with a text label", (await hb.getAttribute("data-attention")) === "true" && (await hb.innerText()).trim() === "Pop out Sprig" && await hb.evaluate((e) => getComputedStyle(e).backgroundColor !== "rgba(0, 0, 0, 0)" && getComputedStyle(e).animationName !== "none" && getComputedStyle(e).animationIterationCount === "3"));
    if (SHOTS) {
      await promo.screenshot({ path: `${SHOTS}/promo-card-1280-light.png` });
      await page.screenshot({ path: `${SHOTS}/promo-today-1280-light.png` });
      await page.screenshot({ path: `${SHOTS}/promo-header-1280-light.png`, clip: { x: 0, y: 0, width: 1280, height: 120 } });
    }
    await page.getByTestId("sprig-promo-pop").click();
    check("promo: its button opens the same pop-out window", await page.waitForFunction(() => !!window.documentPictureInPicture.window, null, { timeout: 8000 }).then(() => true, () => false));
    check("promo: opening Sprig drops the header button's attention style and the button says Close Sprig", (await hb.getAttribute("data-attention")) === "false" && (await hb.innerText()).trim() === "Close Sprig");
    await hb.click();
    await page.waitForFunction(() => !window.documentPictureInPicture.window, null, { timeout: 8000 }).catch(() => {});
    await page.getByTestId("sprig-promo-dismiss").click();
    check("promo: Not now hides the card", (await promo.count()) === 0);
    check("promo: the dismissal is stored under hrid-sprig-promo-dismissed", (await page.evaluate(() => localStorage.getItem("hrid-sprig-promo-dismissed"))) === "1");
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    await page.getByRole("link", { name: /^Intake/ }).locator("visible=true").first().waitFor({ timeout: 20_000 });
    await page.waitForTimeout(600);
    check("promo: after a reload without ?demo=1 the card stays dismissed", (await page.getByTestId("sprig-promo").count()) === 0);
    await page.goto(`${BASE}/?demo=1`, { waitUntil: "networkidle" });
    await page.waitForTimeout(600);
    check("promo: in the same session ?demo=1 respects the dismissal", (await page.getByTestId("sprig-promo").count()) === 0);
    // A fresh session (new context, but the old localStorage dismissal copied in) on ?demo=1 sees it again.
    const fresh = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const fp = await fresh.newPage();
    await fp.addInitScript(() => localStorage.setItem("hrid-sprig-promo-dismissed", "1"));
    await fp.goto(`${BASE}/?demo=1`, { waitUntil: "networkidle" });
    await fp.getByTestId("sprig-promo").waitFor({ timeout: 15_000 }).catch(() => {});
    check("promo: a fresh guest session on ?demo=1 shows it again even after an old dismissal", (await fp.getByTestId("sprig-promo").count()) === 1);
    await fresh.close();
    check("promo: no page errors", errors.length === 0, errors[0] ?? "");
    await ctx.close();
  }
  for (const [width, height, dark] of [[390, 844, false], [390, 844, true], [2560, 1440, false], [2560, 1440, true], [1280, 800, true]]) {
    const { ctx, page } = await demo(browser, { width, height, dark });
    const promo = page.getByTestId("sprig-promo");
    await promo.waitFor({ timeout: 15_000 }).catch(() => {});
    check(`promo ${width} px ${dark ? "dark" : "light"}: the card fits the screen and Pop out Sprig is reachable`, (await promo.count()) === 1 && await promo.evaluate((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.height > 0; }) && await page.getByTestId("sprig-promo-pop").isVisible());
    if (SHOTS) {
      await promo.screenshot({ path: `${SHOTS}/promo-card-${width}-${dark ? "dark" : "light"}.png` });
      await page.screenshot({ path: `${SHOTS}/promo-header-${width}-${dark ? "dark" : "light"}.png`, clip: { x: 0, y: 0, width, height: width < 600 ? 460 : 120 } });
    }
    await ctx.close();
  }
  // Signed-in people are "live" mode, which a local build cannot reach; showPromo and attentionOn cover that rule in unit tests.
  for (const [width, height] of [[1280, 800], [390, 844]]) {
    const ctx = await browser.newContext({ viewport: { width, height } });
    const page = await ctx.newPage();
    await page.addInitScript(NO_PIP);
    await page.goto(`${BASE}/?demo=1`, { waitUntil: "networkidle" });
    const hint = page.getByTestId("sprig-promo-hint");
    await hint.waitFor({ timeout: 15_000 }).catch(() => {});
    check(`promo ${width} px: without documentPictureInPicture the card is a one-line browser hint with no button`, (await hint.count()) === 1 && /Chrome or Edge/.test(await hint.innerText()) && (await page.getByTestId("sprig-promo-pop").count()) === 0 && (await page.getByTestId("sprig-pop-button").count()) === 0);
    if (SHOTS && width === 390) await page.getByTestId("sprig-promo").screenshot({ path: `${SHOTS}/promo-hint-390-light.png` });
    await ctx.close();
  }
  // Reduced motion: no entrance and no pulse.
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto(`${BASE}/?demo=1`, { waitUntil: "networkidle" });
    await page.getByTestId("sprig-promo").waitFor({ timeout: 15_000 }).catch(() => {});
    check("promo: under reduced motion neither the card nor the button animates", await page.evaluate(() => { const a = getComputedStyle(document.querySelector('[data-testid="sprig-promo"]')).animationName; const b = [...document.querySelectorAll('[data-testid="sprig-pop-button"]')].find((e) => e.getClientRects().length); return a === "none" && !!b && getComputedStyle(b).animationName === "none"; }));
    await ctx.close();
  }
} finally { await browser.close(); }
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
