// Step 2: turn each scene in scenes.json into a 1920 x 1080 frame.
// Usage: node media/video/compose.mjs. Reads .work/shots, writes .work/frames/<n>.png.
// Colours and fonts follow the app: rail #16181c, ink #f2eee6, laurel #d9b45e, Cinzel and Source Sans 3.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";

const dir = (p) => new URL(p, import.meta.url).pathname;
const { scenes } = JSON.parse(readFileSync(dir("./scenes.json"), "utf8"));
const SHOTS = dir("./.work/shots/");
const OUT = dir("./.work/frames/");
mkdirSync(OUT, { recursive: true });

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const img = (id) => `data:image/png;base64,${readFileSync(`${SHOTS}${id}.png`).toString("base64")}`;
const DOT = '<span class="dot">.</span>';

const head = `<link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700&family=Source+Sans+3:wght@400;600&display=swap" rel="stylesheet">
<style>*{margin:0;box-sizing:border-box}body{width:1920px;height:1080px;overflow:hidden;background:#16181c;color:#f2eee6;font-family:"Source Sans 3",sans-serif}
h1{font-family:Cinzel,serif;font-weight:700;letter-spacing:.02em}.dot{color:#d9b45e}
.card{height:100%;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:28px;text-align:center}
.card h1{font-size:120px;line-height:1}.card h1.long{font-size:84px;line-height:1.15}.card p{font-size:44px;color:#d7d3cb}.rule{width:120px;height:2px;background:#d9b45e;opacity:.7}
.cap{position:absolute;left:128px;right:128px;top:44px;display:flex;align-items:baseline;gap:28px}.cap h1{font-size:50px}.cap p{font-size:34px;color:#d7d3cb}
.screen{position:absolute;left:128px;top:150px;width:1664px;border-radius:18px 18px 0 0;border:1px solid #3a3428;box-shadow:0 30px 80px rgba(0,0,0,.5)}
.phones{position:absolute;top:150px;left:0;right:0;display:flex;justify-content:center;gap:80px}
.phones img{width:420px;border-radius:36px;border:6px solid #3a3428;box-shadow:0 30px 80px rgba(0,0,0,.5)}</style>`;

function html(s) {
  const cap = `<div class="cap"><h1>${esc(s.title)}${DOT}</h1><p>${esc(s.subtitle)}</p></div>`;
  if (s.kind === "card") {
    const h = s.heading
      ? `<h1 class="long">${s.heading.map(esc).join("<br>")}${DOT}</h1>`
      : `<h1>HR Initiative Desk${DOT}</h1>`;
    return `<div class="card">${h}<div class="rule"></div><p>${esc(s.subtitle)}</p></div>`;
  }
  if (s.kind === "phones") return `${cap}<div class="phones">${s.shots.map((id) => `<img src="${img(id)}">`).join("")}</div>`;
  return `${cap}<img class="screen" src="${img(s.shot)}">`;
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  for (const [i, s] of scenes.entries()) {
    await page.setContent(`<html><head>${head}</head><body>${html(s)}</body></html>`, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `${OUT}${i + 1}.png` });
  }
} finally {
  await browser.close();
}
console.log(`compose: ${scenes.length} frames written to ${OUT}`);
