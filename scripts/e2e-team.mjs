// People > The team: open-card counts (Dec 6 bug). In the guest demo, a teammate owns two open cards (one in progress) whose
// meeting RASCI named no one or someone else, plus a sealed card and a done card. His team card must say "On 2 open cards".
// Then every person in "Who carries what" (owners of open shared cards) shows at least that many on their team card.
// Usage: npm run e2e:team [-- url] [shots]
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] ?? process.env.E2E_URL ?? "https://hr-initiative-mvp.vercel.app";
const SHOTS = process.argv[3] ?? null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };
const WHO = "Fakhruddin Akbari";

async function run(browser, width, height) {
  const tag = String(width);
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto(`${BASE}/settings`, { waitUntil: "networkidle" });
  await page.locator("#demo-title").scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: "Load the demo desk" }).first().click();
  await page.locator('[data-testid=demo-run][data-run="done"]').waitFor({ timeout: 30_000 });

  // Seed the case: a titled profile and cards owned by him whose RASCI responsible is stale.
  await page.evaluate((who) => {
    const s = JSON.parse(localStorage.getItem("hrid-data-v1"));
    const any = s.items[0];
    const ws = s.workspaces.find((w) => w.id === any.workspaceId);
    ws.profiles = [...(ws.profiles ?? []).filter((p) => p.name !== who), { name: who, title: "Head of Employee Experience", areas: [], startDate: null }];
    const roles = (r) => ({ responsible: null, approve: null, consult: [], support: [], inform: [], ...r });
    const card = (id, extra) => ({ ...any, id, proposalId: null, title: `E2E ${id}`, ownerName: who, dueDate: "2026-12-07", hrFunction: "TA", sealed: false, project: any.project, roles: roles({}), ...extra });
    s.items.push(
      card("e2e-open", { status: "open", roles: roles({ responsible: null }) }),
      card("e2e-progress", { status: "in_progress", hrFunction: "EX", roles: roles({ responsible: "Code" }) }),
      card("e2e-sealed", { status: "open", sealed: true }),
      card("e2e-done", { status: "done" }),
    );
    localStorage.setItem("hrid-data-v1", JSON.stringify(s));
  }, WHO);

  await page.goto(`${BASE}/people`, { waitUntil: "networkidle" });
  const team = page.getByTestId("team");
  await team.waitFor({ timeout: 10_000 });
  const his = team.locator("li").filter({ has: page.getByText(WHO, { exact: true }) }).first();
  const text = await his.innerText().catch(() => "");
  check(`${tag}: his team card counts his open and in-progress cards, not sealed or done`, /On 2 open cards/.test(text), text.replace(/\n/g, " | "));
  check(`${tag}: no stale RASCI name ("Code") appears as a teammate`, (await team.getByText("Code", { exact: true }).count()) === 0);
  if (SHOTS) await team.screenshot({ path: `${SHOTS}/team-${tag}.png` });

  // Every owner in "Who carries what" carries at least that many on their team card.
  const load = await page.locator('section[aria-labelledby="load-title"] li').evaluateAll((lis) => lis.map((li) => { const s = li.querySelectorAll("span"); return [s[0]?.textContent?.trim() ?? "", Number(s[s.length - 1]?.textContent ?? 0)]; }));
  const cards = await team.locator("li").evaluateAll((lis) => lis.map((li) => [li.querySelector("p")?.textContent?.trim() ?? "", li.textContent ?? ""]));
  const bad = [];
  for (const [name, n] of load) {
    if (name === "No owner yet") continue;
    const norm = (x) => x.normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase();
    const row = cards.find(([nm]) => norm(nm) === norm(name));
    if (!row) { bad.push(`${name}: no team card`); continue; }
    const m = row[1].match(/On (\d+) open cards?|On (no) open cards/);
    const got = m ? (m[2] ? 0 : Number(m[1])) : -1;
    if (got < n) bad.push(`${name}: team ${got} < owns ${n}`);
  }
  check(`${tag}: every owner's team count covers the cards they own`, load.length > 0 && bad.length === 0, bad.join("; ") || `${load.length} owners`);
  check(`${tag}: no page errors`, errors.length === 0, errors.join(" | "));
  await ctx.close();
}

const browser = await chromium.launch();
try { for (const [w, h] of [[1280, 900], [390, 844]]) await run(browser, w, h); } finally { await browser.close(); }
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
