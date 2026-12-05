// Voice check against a running site (default: live). Fakes the microphone and the speaker so it runs headless:
// asks by voice, hears the answer, reads the brief, and proves nothing spoken carries a sealed category word.
// Usage: node scripts/e2e-voice.mjs [url] [shotDir]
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
  const synth = { speaking: false, getVoices: () => [], cancel() {}, speak(u) { window.__spoken.push(u.text); setTimeout(() => u.onend && u.onend(), 300); } };
  Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
  window.__say = "What's due this week?";
  window.SpeechRecognition = window.webkitSpeechRecognition = class {
    start() { setTimeout(() => { this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: window.__say }], { isFinal: true })] }); this.onend?.(); }, 200); }
    stop() { this.onend?.(); } abort() {}
  };
};

async function run(browser, cloud, width) {
  const tag = `${cloud ? "cloud voice" : "browser voice"}, ${width} px`;
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await ctx.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  const posted = [];
  await page.addInitScript(FAKES);
  if (!cloud) await page.route("**/api/speak", (r) => (r.request().method() === "GET" ? r.fulfill({ json: { voice: "browser" } }) : r.continue()));
  if (cloud) {
    await page.route("**/api/speak", async (r) => {
      if (r.request().method() === "GET") return r.fulfill({ json: { voice: "cloud" } });
      posted.push(JSON.parse(r.request().postData() ?? "{}").text);
      return r.fulfill({ status: 200, contentType: "audio/mpeg", body: Buffer.from([0, 0, 0]) }); // unplayable on purpose: must fall back
    });
  }
  await page.goto(`${BASE}/?demo=1`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Ask by voice" }).waitFor({ timeout: 30_000 });
  await page.getByRole("button", { name: "Ask by voice" }).click();
  await page.waitForFunction(() => window.__spoken.length > 0, null, { timeout: 15_000 }).catch(() => {});
  const spoken1 = await page.evaluate(() => window.__spoken.slice());
  check(`${tag}: a voice question is answered out loud`, spoken1.length >= 1 && /next 7 days|due/i.test(spoken1[0] ?? ""), spoken1[0]?.slice(0, 80));
  check(`${tag}: the heard question shows on screen`, await page.getByText("“What's due this week?”").count() > 0);
  if (cloud) check(`${tag}: cloud voice was asked first, then the browser took over`, posted.length >= 1 && spoken1.length >= 1);

  const toggle = page.getByRole("button", { name: /Speak answers/ });
  await toggle.click();
  check(`${tag}: speak toggle shows On with pressed state`, (await toggle.getAttribute("aria-pressed")) === "true" && /On/.test(await toggle.innerText()));
  await page.getByRole("button", { name: "Where are the bottlenecks?" }).click();
  await page.waitForTimeout(800);
  await page.getByRole("button", { name: "Read the brief aloud" }).click();
  await page.waitForTimeout(800);
  if (SHOTS) await page.locator("#ask-title").scrollIntoViewIfNeeded().then(() => page.screenshot({ path: `${SHOTS}/voice-ask-${width}.png` }));
  const spoken = await page.evaluate(() => window.__spoken.slice());
  const all = [...spoken, ...posted];
  check(`${tag}: brief and answers were spoken`, spoken.length >= 3, `${spoken.length}`);
  const leak = all.find((t) => SEALED.test(t));
  check(`${tag}: nothing spoken carries a sealed category word`, !leak, leak?.slice(0, 80));
  check(`${tag}: no page errors`, errors.length === 0, errors[0]);
  await ctx.close();
}

const browser = await chromium.launch();
for (const [cloud, w] of [[false, 1280], [true, 1280], [false, 390]]) await run(browser, cloud, w);
await browser.close();
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
