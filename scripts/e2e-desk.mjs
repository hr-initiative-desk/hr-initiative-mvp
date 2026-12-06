// The one Desk box against a running site (default: live): a quick question answers instantly with no model call, "who needs the
// most help" is answered about work (no per-person tally), a job goes to the agent, Stop and Esc cancel a run and put the words
// back, and "Approve all" applies the proposed changes. Usage: node scripts/e2e-desk.mjs [url] [shotDir]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] ?? "https://hr-initiative-mvp.vercel.app";
const SHOTS = process.argv[3] ?? null;
const results = [];
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };

async function run(browser, width) {
  const tag = `${width} px`;
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await ctx.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  let agentCalls = 0; let hold = false; let fake = false;
  await page.route("**/api/agent", async (r) => {
    agentCalls++;
    if (hold) { await new Promise((res) => setTimeout(res, 4000)); return r.abort().catch(() => {}); }
    if (!fake) return r.continue();
    // A fixed plan with two changes, so Approve all is exercised whatever the planner would pick.
    const board = JSON.parse(r.request().postData() ?? "{}").board ?? [];
    const open = board.filter((c) => c.status === "open").slice(0, 2);
    return r.fulfill({ json: { ok: true, by: "local", steps: [{ tool: "list_cards", args: { overdue: true }, count: open.length }], dropped: 0,
      finish: { summary: `Two cards are ready to start. I lined up ${open.length} steps for your yes.`, drafts: [], actions: open.map((c) => ({ kind: "move", ref: c.ref, to: "in_progress", why: "Starting it shows the team it is moving." })) } } });
  });
  await page.goto(`${BASE}/?demo=1`, { waitUntil: "networkidle" });
  await page.locator("#ask-title").waitFor({ timeout: 30_000 });
  const box = page.locator("#ask-in");
  const turn = page.locator("[data-testid=desk-turn]");

  // 1. A quick question: instant, no model call.
  await box.fill("What's due this week?"); await box.press("Enter");
  await turn.getByText("Instant, from the board").waitFor({ timeout: 5000 });
  check(`${tag}: a quick question answers instantly from the board`, agentCalls === 0);

  // 1b. A polite question stays instant too.
  await box.fill("Can you show me what's due this week?"); await box.press("Enter");
  await turn.getByText("Instant, from the board").waitFor({ timeout: 5000 });
  check(`${tag}: a polite question stays instant`, agentCalls === 0);

  // 2. "Who needs the most help" talks about work, not a tally per person.
  await box.fill("who needs the most help"); await box.press("Enter");
  await turn.getByText(/could use a hand|Nothing needs a hand/).waitFor({ timeout: 5000 });
  await page.waitForTimeout(1200);
  const helpText = await turn.innerText();
  check(`${tag}: "who needs the most help" answers with cards, not a count per person`, !/open cards?\b/.test(helpText) && !/judgment/.test(helpText), helpText.split("\n").slice(0, 3).join(" | "));
  if (SHOTS) await page.locator("section[aria-labelledby=ask-title]").screenshot({ path: `${SHOTS}/desk-help-${width}.png` });

  // 3. Stop button cancels a running job and puts the words back.
  hold = true;
  await box.fill("Clear the bottlenecks before Monday"); await box.press("Enter");
  await page.locator("[data-testid=agent-working]").waitFor({ timeout: 5000 });
  await page.waitForTimeout(1500);
  if (SHOTS) await page.locator("section[aria-labelledby=ask-title]").screenshot({ path: `${SHOTS}/desk-working-${width}.png` });
  await page.locator("[data-testid=desk-stop]").click();
  await turn.getByText(/Stopped/).waitFor({ timeout: 3000 }).then(() => check(`${tag}: Stop cancels a running job`, true)).catch(() => check(`${tag}: Stop cancels a running job`, false));
  check(`${tag}: the words go back in the box after Stop`, (await box.inputValue()) === "Clear the bottlenecks before Monday");

  // 4. Esc does the same.
  await box.press("Enter");
  await page.locator("[data-testid=agent-working]").waitFor({ timeout: 5000 });
  await page.keyboard.press("Escape");
  await turn.getByText(/Stopped/).waitFor({ timeout: 3000 }).then(() => check(`${tag}: Esc cancels a running job`, true)).catch(() => check(`${tag}: Esc cancels a running job`, false));
  hold = false;

  // 5. A job runs the agent; Approve all applies the changes.
  await box.fill(""); await page.getByRole("button", { name: "Clear the bottlenecks", exact: true }).click();
  await page.locator("[data-testid=agent-run]").waitFor({ timeout: 90_000 });
  check(`${tag}: a job goes to the agent`, true, await turn.getByText(/AI-drafted plan|Built-in planner/).innerText());
  await page.waitForTimeout(1200);
  if (SHOTS) await page.locator("section[aria-labelledby=ask-title]").screenshot({ path: `${SHOTS}/desk-plan-${width}.png` });

  // 6. Approve all, on a plan with two changes.
  fake = true;
  await page.getByRole("button", { name: "What should I do first?", exact: true }).click();
  await page.locator("[data-testid=approve-all]").waitFor({ timeout: 10_000 }).catch(() => {});
  const all = page.locator("[data-testid=approve-all]");
  if (await all.count()) {
    await all.click();
    await turn.getByText(/steps? applied/).waitFor({ timeout: 15_000 }).then(() => check(`${tag}: Approve all applies the steps`, true)).catch(() => check(`${tag}: Approve all applies the steps`, false));
    check(`${tag}: every step shows Done`, (await page.locator("[data-testid=agent-action]").getByText("Done", { exact: true }).count()) === 2);
    await page.waitForTimeout(600);
    if (SHOTS) await page.locator("section[aria-labelledby=ask-title]").screenshot({ path: `${SHOTS}/desk-approved-${width}.png` });
    await page.locator("[data-testid=undo-all]").click();
    await turn.getByText(/put back/).waitFor({ timeout: 15_000 }).then(() => check(`${tag}: Undo all puts both cards back`, true)).catch(() => check(`${tag}: Undo all puts both cards back`, false));
    check(`${tag}: steps can be approved again after the undo`, (await page.locator("[data-testid=agent-action]").getByRole("button", { name: /^Approve the step/ }).count()) === 2);
  } else check(`${tag}: Approve all shows for two changes`, false);
  // 7. Documents: a draft request asks which card, then opens the studio; the status report opens straight away.
  await page.keyboard.press("Escape").catch(() => {});
  const callsBefore = agentCalls;
  await box.fill("Draft an offer letter"); await box.press("Enter");
  const docTurn = page.locator("[data-testid=desk-doc]");
  await docTurn.waitFor({ timeout: 5000 });
  check(`${tag}: a draft request asks which card it is for`, (await docTurn.locator("button").count()) >= 1);
  await docTurn.locator("button").first().click();
  const studio = page.locator("dialog[aria-labelledby=doc-title]");
  await studio.locator("[data-testid=doc-paper]").waitFor({ timeout: 15_000 }).then(() => check(`${tag}: picking a card opens the document studio`, true)).catch(() => check(`${tag}: picking a card opens the document studio`, false));
  await page.waitForTimeout(800);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/desk-doc-${width}.png` });
  await page.keyboard.press("Escape"); await page.waitForTimeout(400);
  check(`${tag}: nothing was sent to the agent for a document`, agentCalls === callsBefore);

  check(`${tag}: no page errors`, errors.length === 0, errors[0]);
  await ctx.close();
}
const browser = await chromium.launch();
for (const w of [1280, 390]) await run(browser, w);
await browser.close();
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
