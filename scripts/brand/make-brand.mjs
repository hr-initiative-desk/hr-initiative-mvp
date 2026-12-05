// Regenerates the favicon set and the share card from public/favicon.svg, scripts/brand/icon-square.svg and
// scripts/brand/og-card.html. Run: node scripts/brand/make-brand.mjs  (needs Playwright's Chromium and python3 with Pillow for the .ico).
// To refresh the screenshot first: node scripts/brand/make-brand.mjs --shot [url]   (default: the live site's demo desk).
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const at = (p) => path.join(root, p);
const browser = await chromium.launch();

if (process.argv.includes("--shot")) {
  const url = process.argv[process.argv.indexOf("--shot") + 1] ?? "https://hr-initiative-mvp.vercel.app/?demo=1";
  const p = await browser.newPage({ viewport: { width: 1280, height: 820 } });
  await p.goto(url, { waitUntil: "networkidle" });
  await p.waitForTimeout(2500);
  await p.screenshot({ path: at("scripts/brand/shot.png") });
  await p.close();
}

async function svgToPng(svgFile, size, out, transparent) {
  const p = await browser.newPage({ viewport: { width: size, height: size } });
  const svg = readFileSync(at(svgFile), "utf8");
  await p.setContent(`<html><body style="margin:0;background:transparent"><img style="display:block;width:${size}px;height:${size}px" src="data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}"></body></html>`);
  await p.screenshot({ path: at(out), omitBackground: transparent });
  await p.close();
}

await svgToPng("public/favicon.svg", 32, "public/favicon.png", true);
for (const z of [16, 32, 48]) await svgToPng("public/favicon.svg", z, `scripts/brand/.ico-${z}.png`, true);
// Full-bleed squares: iOS and Android round the corners themselves.
await svgToPng("scripts/brand/icon-square.svg", 180, "public/apple-touch-icon.png", false);
await svgToPng("scripts/brand/icon-square.svg", 512, "public/icon-512.png", false);
await svgToPng("scripts/brand/icon-square.svg", 192, "public/icon-192.png", false);

const card = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await card.goto("file://" + at("scripts/brand/og-card.html"), { waitUntil: "networkidle" });
await card.evaluate(() => document.fonts.ready);
await card.screenshot({ path: at("public/og/home-v1.jpg"), type: "jpeg", quality: 88 });
await browser.close();

// One .ico with 16, 32 and 48 px layers, each rendered at its own size so the small one stays crisp.
const layers = [16, 32, 48].map((z) => at(`scripts/brand/.ico-${z}.png`));
execFileSync("python3", ["-c", [
  "import sys; from PIL import Image",
  "ims = [Image.open(p).convert('RGBA') for p in sys.argv[1:4]]",
  "ims[2].save(sys.argv[4], format='ICO', sizes=[(16,16),(32,32),(48,48)], append_images=ims[:2])",
].join("\n"), ...layers, at("public/favicon.ico")]);
for (const f of layers) execFileSync("rm", ["-f", f]);
console.log("Brand assets written: public/favicon.{svg,png,ico}, apple-touch-icon.png, icon-192.png, icon-512.png, og/home-v1.jpg");
