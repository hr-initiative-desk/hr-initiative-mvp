// Responsive overflow check against a running site (default: live). Walks every page and panel of the guest demo, plus the
// landing page and the open dialogs, at phone, tablet, laptop and wide widths, and at the narrow widths a laptop has with a side
// panel docked. Fails when the page scrolls sideways, when a row, chip or line of text pokes out of the box that holds it, or
// (at phone widths) when a button or link is under 44 px. Detector: scripts/lib/overflow.mjs.
// Usage: node scripts/e2e-overflow.mjs [url] [shotDir]. WIDTHS=390,1280 limits the widths; PAGES=today,work limits the pages;
// TEXT=150 sets the Accessibility menu's text size first.
import { createRequire } from "node:module";
import { findOverflow } from "./lib/overflow.mjs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] ?? "https://hr-initiative-mvp.vercel.app";
const SHOTS = process.argv[3] ?? null;
// 360 small phone, 390 phone, 768 tablet, 900 and 1100 a 15 inch laptop with a side panel docked, 1024, 1280, 1440, 2560.
const WIDTHS = (process.env.WIDTHS ?? "360,390,768,900,1024,1100,1280,1440,2560").split(",").map(Number);
const ONLY = process.env.PAGES ? new Set(process.env.PAGES.split(",")) : null;

const results = [];
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `\n      ${detail}` : ""}`); };
const settle = (page, ms = 700) => page.waitForTimeout(ms);
const esc = async (page) => { await page.keyboard.press("Escape").catch(() => {}); await settle(page, 300); };

/** Each step leaves the page in one state to measure. Steps that open something close it again. */
const STEPS = [
  { key: "today", go: "/" },
  { key: "today-card", go: "/", act: async (p) => { await p.locator("main").getByRole("button", { name: /^Open "/ }).first().click(); await p.locator("dialog[open]").first().waitFor({ timeout: 8000 }); } },
  // Mo's bug (Dec 6): Documents rows escaped the panel on a laptop with a side panel open. Draft one document, then keep five
  // more with long card titles, so the list has the rows that pushed out.
  { key: "today-docs", go: "/", act: async (p) => {
    await p.locator("#documents").getByRole("button", { name: /status report/i }).click();
    await p.locator("dialog.docstudio[open]").waitFor({ timeout: 20_000 }); await settle(p, 1500); await esc(p);
    const seeded = await p.evaluate(() => {
      const key = Object.keys(localStorage).find((k) => k.startsWith("hrid-docs-v1:")); if (!key) return false;
      const kept = JSON.parse(localStorage.getItem(key)); const base = kept.docs[0];
      const titles = ["Send the enrollment reminder to all managers across every office", "Publish the remote work policy for the whole company this quarter", "Benefits open enrollment FAQ for new and returning employees", "Onboarding checklist for the January cohort of support specialists", "Update the handbook acknowledgement FAQ"];
      kept.docs = [...titles.map((t, i) => ({ ...base, id: `${base.id}-x${i}`, type: "announcement", cardId: null, cardTitle: t })), ...kept.docs];
      localStorage.setItem(key, JSON.stringify(kept));
      return true;
    });
    if (!seeded) throw new Error("no drafted document to copy, so the long rows were never added");
    await p.reload({ waitUntil: "networkidle" }); await settle(p, 1500);
    await p.locator("#documents").scrollIntoViewIfNeeded();
  } },
  { key: "intake", go: "/intake" },
  { key: "intake-read", go: "/intake", act: async (p) => { await p.getByRole("button", { name: "Load sample notes" }).click(); await p.getByRole("button", { name: "Read the notes" }).click(); await p.waitForSelector("[data-testid=proposal]", { timeout: 60_000 }); } },
  { key: "work-board", go: "/work" },
  { key: "work-cards", go: "/work", act: async (p) => { await p.locator("[data-guide=view-cards]").click(); } },
  { key: "work-map", go: "/work", act: async (p) => { await p.locator("[data-guide=view-map]").click(); } },
  { key: "work-card", go: "/work", act: async (p) => { await p.locator("[data-guide=card-open]").first().click(); await p.locator("dialog[open]").first().waitFor({ timeout: 8000 }); } },
  { key: "people", go: "/people" },
  { key: "projects", go: "/projects" },
  { key: "room", go: "/room" },
  { key: "sprig", go: "/sprig" },
  ...["overview", "ai", "usage", "insights", "connections", "team", "demo"].map((s) => ({ key: `settings-${s}`, go: `/settings#${s}` })),
  { key: "palette", go: "/", act: async (p) => { await p.keyboard.press("Control+k"); await p.locator("dialog[open], [role=dialog]").first().waitFor({ timeout: 5000 }); } },
  { key: "feedback", go: "/feedback" },
  { key: "privacy", go: "/privacy" },
  { key: "terms", go: "/terms" },
  { key: "welcome", go: "/welcome" },
];

function report(tag, key, r, touch) {
  const lines = r.escapes.slice(0, 8).map((e) => `${e.where} "${e.text}" pokes out ${e.over} px (box ${e.w} in ${e.parentW})`);
  check(`${tag} ${key}: no sideways scroll`, r.pageWide === 0, r.pageWide ? `page is ${r.pageWide} px too wide` : "");
  check(`${tag} ${key}: nothing escapes its box`, r.escapes.length === 0, lines.join("\n      ") + (r.escapes.length > 8 ? `\n      and ${r.escapes.length - 8} more` : ""));
  if (touch) check(`${tag} ${key}: tap targets at least 44 px`, r.small.length === 0, r.small.slice(0, 6).map((s) => `${s.where} "${s.text}" ${s.w}x${s.h}`).join("\n      ") + (r.small.length > 6 ? `\n      and ${r.small.length - 6} more` : ""));
}

// TEXT=150 runs the same walk with the Accessibility menu's biggest text size, where chips are allowed to wrap.
const TEXT = process.env.TEXT ?? null;
const textInit = TEXT ? `try { localStorage.setItem("hrid-text", "${TEXT}"); } catch {}` : null;
const browser = await chromium.launch();
const newPage = async (width) => {
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  if (textInit) await ctx.addInitScript(textInit);
  const page = await ctx.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  return { ctx, page, errors };
};
for (const width of WIDTHS) {
  const tag = `${width} px${TEXT ? ` at ${TEXT}% text` : ""}`;
  const touch = width <= 640;
  // Landing (no demo, signed out) and the first tour card, each on a fresh browser.
  for (const [key, url, wait] of [["landing", "/", 1500], ["tour", "/?demo=1", 3000]]) {
    if (ONLY && !ONLY.has(key)) continue;
    const { ctx, page } = await newPage(width);
    try {
      await page.goto(`${BASE}${url}`, { waitUntil: "networkidle" }); await settle(page, wait);
      report(tag, key, await page.evaluate(findOverflow, { touch }), touch);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${key}-${width}.png`, fullPage: key === "landing" });
    } catch (e) { check(`${tag} ${key}: step ran`, false, String(e.message).split("\n")[0]); }
    await ctx.close();
  }
  const { ctx, page, errors } = await newPage(width);
  try {
    await page.goto(`${BASE}/?demo=1`, { waitUntil: "networkidle" });
    await settle(page, 2500);
    await page.evaluate(() => { localStorage.setItem("hrid-tour-seen", "1"); });
  } catch (e) { check(`${tag}: guest demo opened`, false, String(e.message).split("\n")[0]); await ctx.close(); continue; }
  for (const s of STEPS) {
    if (ONLY && !ONLY.has(s.key) && !ONLY.has(s.key.split("-")[0])) continue;
    try {
      await page.goto(`${BASE}${s.go}`, { waitUntil: "networkidle" });
      await settle(page, 1200);
      if (s.act) { await s.act(page); await settle(page, 900); }
      report(tag, s.key, await page.evaluate(findOverflow, { touch }), touch);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${s.key}-${width}${TEXT ? `-t${TEXT}` : ""}.png`, fullPage: !s.act });
    } catch (e) {
      check(`${tag} ${s.key}: step ran`, false, String(e.message).split("\n")[0]);
    }
    await esc(page);
  }
  check(`${tag}: no page errors`, errors.length === 0, errors.slice(0, 3).join(" | "));
  await ctx.close();
}
await browser.close();
const failed = results.filter((ok) => !ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
