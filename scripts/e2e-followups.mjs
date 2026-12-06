// Follow-up agent check against a running site (default: live). Guest demo desk: the queue shows late and soon work, every draft quotes its
// notes and goes to the card's owner, nothing sends without a click, sealed words never show, the drawer and Cmd+K reach it, the overnight desk
// lists changes, and the server drops a flagged card. Usage: node scripts/e2e-followups.mjs [url] [shotDir]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] ?? "https://hr-initiative-mvp.vercel.app";
const SHOTS = process.argv[3] ?? null;
const SEALED = /salary|salaries|compensation|severance|fmla|leave of absence|medical|diagnosis|disability|accommodation|investigation|harassment|complaint|\bpip\b|performance improvement|termination|write-up/i;
const JUDGING = /behind|lazy|again|always|than anyone|unreliable/i;
const results = [];
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };

async function run(browser, width) {
  const tag = `${width} px`;
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await ctx.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  let calls = 0; page.on("request", (r) => { if (r.url().includes("/api/followups")) calls++; });
  await page.goto(`${BASE}/?demo=1`, { waitUntil: "networkidle" });
  await page.locator("#ask-title").waitFor({ timeout: 30_000 });
  await page.evaluate(() => localStorage.setItem("hrid-tour-seen", "1"));
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await page.locator("#followups-title").waitFor({ timeout: 30_000 });
  const rows = page.locator("[data-testid=followup]");
  await rows.first().waitFor({ timeout: 15_000 });
  const n = await rows.count();
  check(`${tag}: the queue lists late and soon commitments`, n >= 1, `${n}`);
  const panel = await page.locator("#followups-title").locator("xpath=..").innerText();
  check(`${tag}: no sealed word anywhere in the queue`, !SEALED.test(panel));
  let quoted = true, judged = false, toOwner = true;
  for (let k = 0; k < n; k++) {
    const r = rows.nth(k);
    const text = await r.locator("textarea").inputValue();
    const to = (await r.getByText(/^To /).innerText()).replace(/^To /, "");
    quoted &&= /From the notes: "|the meeting notes say: "|The notes say: "/.test(text);
    judged ||= JUDGING.test(text);
    toOwner &&= text.startsWith(`Hi ${to.split(" ")[0]}`) || text.startsWith(`Hello ${to.split(" ")[0]}`);
  }
  check(`${tag}: every draft quotes the notes`, quoted);
  check(`${tag}: every draft greets the card's owner`, toOwner);
  check(`${tag}: no draft judges a person`, !judged);
  check(`${tag}: nothing was sent to the AI without a click`, calls === 0, `${calls} calls`);
  check(`${tag}: the overnight desk ran on first visit`, /Prepared today at/.test(await page.locator("[data-testid=overnight]").innerText()));

  const first = rows.first();
  await page.getByRole("group", { name: "Tone" }).first().getByRole("button", { name: "Brief" }).click();
  check(`${tag}: tone changes the wording`, /Still on track/.test(await first.locator("textarea").inputValue()));
  check(`${tag}: no send button before approval`, (await first.getByRole("link", { name: /^Open in mail/ }).count()) === 0);
  // R23: the guest is Sam Okafor, who owns cards on the demo board. None of Sam's own cards is a check-in to Sam.
  const tos = await rows.getByText(/^To /).allInnerTexts();
  check(`${tag}: no draft is addressed to the viewer about their own card`, tos.every((t) => !/Sam Okafor/.test(t)), tos.join(", "));
  check(`${tag}: the viewer's own due cards are pointed to Yours instead`, (await page.locator("[data-testid=followups-own]").count()) === 1);
  check(`${tag}: Yours lists the viewer's open cards`, (await page.getByRole("region", { name: /^Yours/ }).getByRole("listitem").count()) >= 1);
  await page.getByRole("group", { name: "Send as" }).first().getByRole("button", { name: "Chat" }).click();
  const chat = await first.locator("textarea").inputValue().catch(() => "");
  check(`${tag}: chat drafts are one paragraph`, chat.length > 0 && !chat.includes("\n"));
  await page.getByRole("group", { name: "Send as" }).first().getByRole("button", { name: "Email" }).click();

  // The drawer offers the same nudge for one card.
  await first.getByRole("button", { name: /^Open the card/ }).click();
  await page.locator("[data-testid=drawer-followup]").waitFor({ timeout: 5000 });
  check(`${tag}: the card drawer drafts a nudge`, /From the notes: "/.test(await page.locator("[data-testid=drawer-draft]").innerText()));
  if (SHOTS) await page.locator("[data-testid=drawer-followup]").scrollIntoViewIfNeeded().then(() => page.screenshot({ path: `${SHOTS}/followups-drawer-${width}.png` }));
  await page.keyboard.press("Escape");
  await page.locator("[data-testid=drawer-followup]").waitFor({ state: "detached", timeout: 5000 }).catch(() => {});

  const firstTitle = await first.locator("p.font-semibold").first().innerText();
  await first.getByRole("button", { name: /^Approve the follow-up/ }).click();
  // An approved draft folds into one line under "Ready for you to send", with copy and open in mail.
  const done = page.locator("[data-testid=followups-ready] [data-testid=followup][data-state=approved]").filter({ hasText: firstTitle }).first();
  const mail = done.getByRole("link", { name: /^Open in mail/ });
  await mail.waitFor({ timeout: 5000 });
  const href = await mail.getAttribute("href");
  await done.getByRole("button", { name: "Show the words" }).click();
  const words = done.locator("p.whitespace-pre-wrap");
  const approvedText = await words.innerText();
  await page.getByRole("group", { name: "Tone" }).first().getByRole("button", { name: "Formal" }).click();
  check(`${tag}: an approved draft keeps the words that were approved`, (await words.innerText()) === approvedText);
  await page.getByRole("group", { name: "Tone" }).first().getByRole("button", { name: "Brief" }).click();
  check(`${tag}: approving offers copy and open in mail, prefilled, no address`, !!href && href.startsWith("mailto:?subject=") && decodeURIComponent(href).includes("From the notes"));
  if (SHOTS) await page.locator("#followups-title").scrollIntoViewIfNeeded().then(() => page.screenshot({ path: `${SHOTS}/followups-approved-${width}.png` }));
  await done.getByRole("button", { name: "Mark as sent" }).click();
  await page.waitForTimeout(300);
  check(`${tag}: mark as sent records it, below the waiting drafts`, (await page.locator("[data-testid=followup][data-state=sent]").count()) === 1 && (n < 2 || (await rows.first().getAttribute("data-state")) === "waiting"));

  // Approve all: one press approves every waiting draft, and one Undo takes the batch back.
  const waiting = await page.locator("[data-testid=followup][data-state=waiting]").count();
  const all = page.locator("[data-testid=followups-approve-all]");
  if (waiting > 1) {
    check(`${tag}: waiting drafts are capped so the queue does not pile up`, waiting <= 4 || (await page.getByRole("button", { name: /^Show \d+ more$/ }).count()) === 1, `${waiting} shown`);
    const label = await all.innerText();
    await all.click();
    await page.locator("[data-testid=followups-batch]").waitFor({ timeout: 5000 });
    check(`${tag}: Approve all approves every waiting draft and sends nothing`, (await page.locator("[data-testid=followup][data-state=waiting]").count()) === 0 && /Nothing|ready for you to send/i.test(await page.locator("[data-testid=followups-batch]").innerText()) && calls === 0, label);
    await page.locator("[data-testid=followups-batch]").getByRole("button", { name: /^Undo/ }).click();
    await page.waitForTimeout(300);
    check(`${tag}: one Undo brings the whole batch back`, (await page.locator("[data-testid=followup][data-state=waiting]").count()) === waiting);
    if (SHOTS) await page.locator("#followups-title").scrollIntoViewIfNeeded().then(() => page.screenshot({ path: `${SHOTS}/followups-grouped-${width}.png` }));
  } else check(`${tag}: Approve all shows only with two or more waiting drafts`, (await all.count()) === 0);
  await page.reload({ waitUntil: "networkidle" });
  await page.locator("[data-testid=followup]").first().waitFor();
  check(`${tag}: decisions survive a reload`, (await page.locator("[data-testid=followup][data-state=sent]").count()) === 1);

  // Cmd+K finds it.
  await page.goto(`${BASE}/work`, { waitUntil: "networkidle" });
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox", { name: /Jump to a page/ }).fill("follow");
  await page.getByRole("option", { name: /Draft follow-ups/ }).waitFor({ timeout: 5000 });
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/#followups$/, { timeout: 10_000 }).then(() => check(`${tag}: Cmd+K opens the follow-up queue`, true)).catch(() => check(`${tag}: Cmd+K opens the follow-up queue`, false, page.url()));

  // Overnight desk: pretend yesterday's pass saw an earlier board, and see what changed.
  await page.locator("[data-testid=followup]").first().waitFor();
  await page.evaluate(() => {
    const k = Object.keys(localStorage).find((x) => x.startsWith("hrid-followups-v1:"));
    const v = JSON.parse(localStorage.getItem(k));
    const ids = Object.keys(v.snap);
    v.snap[ids[0]] = { ...v.snap[ids[0]], s: "open" };
    delete v.snap[ids[1]];
    v.preppedOn = "2000-01-01"; v.snapDay = "2000-01-01";
    localStorage.setItem(k, JSON.stringify(v));
  });
  await page.reload({ waitUntil: "networkidle" });
  const changes = page.locator("[data-testid=overnight-changes] li");
  await changes.first().waitFor({ timeout: 10_000 }).catch(() => {});
  const cn = await changes.count();
  check(`${tag}: the overnight desk lists what changed`, cn >= 1, `${cn}`);
  check(`${tag}: changes name no sealed work`, !SEALED.test(await page.locator("[data-testid=overnight]").innerText()));
  if (SHOTS) await page.locator("#followups-title").scrollIntoViewIfNeeded().then(() => page.screenshot({ path: `${SHOTS}/followups-overnight-${width}.png` }));

  // Server gate: a flagged card is held back even if a tampered browser sends it.
  const res = await page.request.post(`${BASE}/api/followups`, { data: { today: "2026-12-05", tone: "warm", channel: "email", owners: ["Sam Okafor"], local: true, cards: [
    { id: "a", title: "Send the reminder", owner: "Sam Okafor", due: "2026-12-03", status: "open", quote: "Sam will send the reminder by Dec 3.", project: null },
    { id: "b", title: "Pick a buddy", owner: "Sam Okafor", due: "2026-12-03", status: "open", quote: "Marcus is on medical leave, Sam will pick a buddy.", project: null },
  ] } });
  const j = await res.json();
  check(`${tag}: the server drops a flagged card`, j.ok && j.held === 1 && j.drafts.length === 1 && !SEALED.test(JSON.stringify(j.drafts)));
  check(`${tag}: no page errors`, errors.length === 0, errors[0]);
  await ctx.close();
}
const browser = await chromium.launch();
for (const w of [1280, 390]) await run(browser, w);
await browser.close();
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
