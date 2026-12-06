// Document drafting check against a running site (default: live). Guest demo desk: a card drafts an offer letter whose values all come
// from the card word for word, pay and company stay blank until typed, approve stays off while required blanks remain, approving stamps
// it, the .docx downloads with the values and no sealed words, the status report names no sealed card and no person, and the server
// refuses a sealed or flagged card. Usage: node scripts/e2e-documents.mjs [url] [shotDir]
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.argv[2] ?? "https://hr-initiative-mvp.vercel.app";
const SHOTS = process.argv[3] ?? null;
const SEALED = /salary|salaries|compensation|severance|fmla|leave of absence|medical|diagnosis|disability|accommodation|investigation|harassment|complaint|\bpip\b|performance improvement|termination|write-up/i;
const AXE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const axe = async (page) => { await page.addScriptTag({ content: AXE }); return page.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map((v) => `${v.id} (${v.impact}) x${v.nodes.length}: ${v.nodes[0]?.target.join(" ")}`)); };
const results = [];
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };
const shot = async (page, name, width) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${width}.png` }); };

async function run(browser, width) {
  const tag = `${width} px`;
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${BASE}/?demo=1`, { waitUntil: "networkidle" });
  await page.locator("#docs-title").waitFor({ timeout: 30_000 });
  await page.evaluate(() => localStorage.setItem("hrid-tour-seen", "1"));
  // The offer waits as a proposal in the light demo: say yes to it first, so its card is on the board.
  await page.goto(`${BASE}/intake`, { waitUntil: "networkidle" });
  const offerProp = page.getByTestId("proposal").filter({ hasText: "Nina Alvarez" });
  if (await offerProp.count()) { await offerProp.first().locator('[data-guide="approve"]').first().dispatchEvent("click"); await page.waitForTimeout(1500); }
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await page.locator("#docs-title").waitFor({ timeout: 30_000 });
  const panel = page.locator("#documents");
  check(`${tag}: the Documents panel is on Today`, await panel.isVisible());
  const options = await page.locator("[data-testid=doc-card] option").allInnerTexts();
  check(`${tag}: the card picker lists no sealed card`, !options.some((o) => SEALED.test(o)), `${options.length - 1} cards`);

  // From the card drawer: the offer card.
  await page.getByText("Send the offer to Nina Alvarez").first().scrollIntoViewIfNeeded().catch(() => {});
  await page.locator("[data-testid=doc-card]").selectOption({ label: "Send the offer to Nina Alvarez" });
  await page.locator("[data-testid=doc-type]").selectOption("offer_letter");
  await panel.getByRole("button", { name: "Draft it" }).click();
  const dlg = page.locator("dialog.docstudio");
  const paper = dlg.locator("[data-testid=doc-paper]");
  await paper.waitFor({ timeout: 40_000 });
  await page.waitForTimeout(900);
  const val = (k) => dlg.locator(`#docf-${k}`).inputValue();
  check(`${tag}: candidate, role, start date and manager come from the card`, (await val("candidate")) === "Nina Alvarez" && (await val("role")) === "Support Specialist" && /January 12/.test(await val("start_date")) && (await val("manager")) === "Jordan Kim",
    `${await val("candidate")} | ${await val("role")} | ${await val("start_date")} | ${await val("manager")}`);
  check(`${tag}: pay stays blank and is never filled for you`, (await val("pay")) === "");
  check(`${tag}: each value says where it came from`, /From the (notes|card title)/.test(await dlg.locator("[data-field=candidate]").innerText()) && (await dlg.locator("[data-field=sender]").innerText()).includes("From the card owner"));
  const blanks = await paper.locator("[data-blank]").count();
  check(`${tag}: blanks show on the page as [Label]`, blanks >= 2 && /\[Pay\]/.test(await paper.innerText()), `${blanks} blanks`);
  check(`${tag}: the offer letter carries the not legal advice note`, /Not legal advice/.test(await paper.innerText()));
  const approve = dlg.getByRole("button", { name: "Approve", exact: true });
  check(`${tag}: approve is off while required blanks remain`, await approve.isDisabled());
  check(`${tag}: the draft is watermarked`, (await paper.locator(".doc-watermark").count()) === 1);
  await shot(page, "doc-offer-draft", width);
  const v1 = await axe(page);
  check(`${tag}: axe finds no violations in the open draft`, v1.length === 0, v1.join(" | "));

  // Clicking a blank on the page jumps to its field.
  await paper.locator("[data-slot=pay]").first().click();
  check(`${tag}: clicking a blank on the page focuses its field`, await dlg.locator("#docf-pay").evaluate((e) => e === document.activeElement));
  await dlg.locator("#docf-pay").fill("$28 an hour");
  check(`${tag}: the demo company fills the letter, so it is never blank`, (await dlg.locator("#docf-company").inputValue()) === "Outskill International", await dlg.locator("#docf-company").inputValue());
  await dlg.locator("#docf-company").fill("Northwind Outfitters");
  check(`${tag}: typed values are marked as yours`, (await dlg.locator("[data-field=pay]").innerText()).includes("Typed by you"));
  check(`${tag}: approve turns on once required fields are filled`, await approve.isEnabled());
  await approve.click();
  await dlg.locator("[data-testid=doc-stamp]").waitFor({ timeout: 5000 });
  check(`${tag}: approving stamps the letter and locks the fields`, await dlg.locator("#docf-pay").isDisabled());
  await page.waitForTimeout(700);
  await shot(page, "doc-offer-approved", width);

  const [dl] = await Promise.all([page.waitForEvent("download"), dlg.getByRole("button", { name: "Download .docx" }).click()]);
  const file = await dl.path();
  // Reads word/document.xml with Python's zipfile, so the check needs no zip library.
  const xml = execFileSync("python3", ["-c", "import sys,zipfile;print(zipfile.ZipFile(sys.argv[1]).read('word/document.xml').decode())", file]).toString();
  const text = xml.replace(/<[^>]+>/g, "");
  check(`${tag}: the .docx holds the approved values`, /Nina Alvarez/.test(text) && /\$28 an hour/.test(text) && /Northwind Outfitters/.test(text), dl.suggestedFilename());
  check(`${tag}: the approved .docx has no DRAFT mark in its name`, !/DRAFT/.test(dl.suggestedFilename()));
  check(`${tag}: the approved .docx prints no placeholder for a blank optional field`, !/\[Work location\]|\[Reply by\]/.test(text) && /return this letter\. If you have any questions/.test(text));
  await dlg.getByRole("button", { name: "Close document" }).click();
  const row = panel.getByRole("button", { name: /Open Offer letter: Nina Alvarez/ });
  check(`${tag}: the approved letter is listed on Today`, (await row.count()) === 1 && /Approved/.test(await row.innerText()));

  // The company name is remembered: the status report gets it.
  await panel.getByRole("button", { name: "Draft the status report" }).click();
  await paper.waitFor({ timeout: 10_000 });
  await page.waitForTimeout(900);
  const rep = await paper.innerText();
  check(`${tag}: the status report prints the desk's company name`, rep.includes("Outskill International"));
  check(`${tag}: the status report names no sealed card`, !SEALED.test(rep));
  const people = ["Sam Okafor", "Dana Reyes", "Jordan Kim", "Maya Chen", "Priya Shah", "Ravi Patel", "Elena Park"];
  check(`${tag}: the status report names no person`, !people.some((p) => rep.includes(p)));
  check(`${tag}: the status report has the numbers and projects`, /By the numbers/i.test(rep) && /By project/i.test(rep) && /Q1 hiring and onboarding/.test(rep));
  await shot(page, "doc-report", width);
  const v2 = await axe(page);
  check(`${tag}: axe finds no violations in the status report`, v2.length === 0, v2.join(" | "));
  await dlg.getByRole("button", { name: "Close document" }).click();

  // The drawer offers documents on a shareable card.
  await page.keyboard.press("Control+k");
  await page.keyboard.type("legal read of the remote");
  await page.waitForTimeout(300);
  await page.keyboard.press("Enter");
  const drawer = page.locator("dialog.drawer");
  await drawer.getByRole("button", { name: "Draft policy" }).click();
  await paper.waitFor({ timeout: 40_000 });
  await page.waitForTimeout(900);
  check(`${tag}: a policy card fills the policy name`, /remote work/i.test(await val("policy")), await val("policy"));
  check(`${tag}: a remote work policy uses the remote work template, so no rule is asked for`, /remote and hybrid work template/i.test(await dlg.locator("[data-testid=doc-topic]").innerText()) && (await dlg.locator("#docf-rule").count()) === 0);
  const policyText = await paper.innerText();
  check(`${tag}: the policy is a full document: numbered sections, its rules, a revision history and a signature block`,
    /1\.\s*Purpose/.test(policyText) && /Core hours/i.test(policyText) && /Revision history/i.test(policyText) && /Acknowledgment/i.test(policyText), policyText.length + " chars");
  check(`${tag}: it says it runs to several pages`, /About [3-9] pages/.test(await dlg.locator("[data-testid=doc-pages]").innerText()), await dlg.locator("[data-testid=doc-pages]").innerText());
  await shot(page, "doc-policy", width);
  await dlg.getByRole("button", { name: "Close document" }).click();

  // Only real documents are offered (Mo, Dec 6): a policy section card gets a policy, never an offer letter.
  const travel = "Update the travel and expense section";
  await page.keyboard.press("Escape");
  await drawer.waitFor({ state: "detached", timeout: 5000 }).catch(() => {});
  const cardsNow = await page.locator("[data-testid=doc-card] option").allInnerTexts();
  // Only cards that make a document are listed, grouped by what they need; no fallback, no message work (Mo, Dec 6).
  const groups = await page.locator("[data-testid=doc-card] optgroup").evaluateAll((gs) => gs.map((g) => g.getAttribute("label")));
  check(`${tag}: the card list is grouped by document type`, groups.length >= 4 && groups.includes("Policies") && groups.includes("Procedures (SOPs)") && groups.includes("Checklists"), groups.join(", "));
  const listed = cardsNow.filter((t) => t !== "Pick a card");
  check(`${tag}: no listed card is a message, a booking or a chore`, listed.length >= 12 && !listed.filter((t) => !/^Send the offer to /.test(t)).some((t) => /^(Send|Book|Post|Order|Set up|Find|Make sure|Email|Remind|Schedule)\b/.test(t)), listed.join(" | "));
  const under = async (label) => page.locator(`[data-testid=doc-card] optgroup[label="${label}"] option`).allInnerTexts();
  check(`${tag}: each card sits under the document it needs`, (await under("Policies")).includes("Write the dependent eligibility policy") && (await under("Procedures (SOPs)")).includes("Write the IT access request SOP") && (await under("Checklists")).includes("Write the equipment checklist for the four January starts") && (await under("FAQs")).includes("Write the candidate experience FAQ"), groups.join(", "));
  const access = "Write the IT access request SOP";
  if (cardsNow.includes(access)) {
    await page.locator("[data-testid=doc-card]").selectOption({ label: access });
    check(`${tag}: an SOP card is offered an SOP first`, (await page.locator("[data-testid=doc-type] option").first().innerText()) === "Standard operating procedure");
    await panel.getByRole("button", { name: "Draft it" }).click();
    await paper.waitFor({ timeout: 40_000 });
    await page.waitForTimeout(900);
    check(`${tag}: the access SOP uses the system access template`, /system access template/i.test(await dlg.locator("[data-testid=doc-topic]").innerText()), await dlg.locator("[data-testid=doc-topic]").innerText());
    await shot(page, "doc-access-sop", width);
    await dlg.getByRole("button", { name: "Close document" }).click();
  } else check(`${tag}: the access SOP card is on the demo board`, false);
  if (cardsNow.includes(travel)) {
    await page.locator("[data-testid=doc-card]").selectOption({ label: travel });
    const types = await page.locator("[data-testid=doc-type] option").allInnerTexts();
    check(`${tag}: a policy section card is offered a policy and nothing irrelevant`, types[0] === "Policy" && !types.some((t) => /Offer letter|announcement|brief|memo/i.test(t)), types.join(", "));
    await panel.getByRole("button", { name: "Draft it" }).click();
    await paper.waitFor({ timeout: 40_000 });
    await page.waitForTimeout(900);
    check(`${tag}: the policy names the subject and its owner from the card`, /travel and expense/i.test(await val("policy")) && (await val("owner")) === "Priya Shah", `${await val("policy")} | ${await val("owner")}`);
    check(`${tag}: the travel policy carries real travel rules`, /Approval before travel/.test(await paper.innerText()));
    await shot(page, "doc-travel-policy", width);
    await dlg.getByRole("button", { name: "Close document" }).click();
  } else check(`${tag}: the travel card is on the demo board`, false);

  // A confidentiality agreement: the other party and the governing law are always typed by a person.
  const nda = "Draft the confidentiality agreement for the contract recruiters";
  if (cardsNow.includes(nda)) {
    await page.locator("[data-testid=doc-card]").selectOption({ label: nda });
    check(`${tag}: the agreement card is offered a confidentiality agreement first`, (await page.locator("[data-testid=doc-type] option").first().innerText()) === "Confidentiality agreement");
    await panel.getByRole("button", { name: "Draft it" }).click();
    await paper.waitFor({ timeout: 40_000 });
    await page.waitForTimeout(900);
    const t = await paper.innerText();
    check(`${tag}: the agreement names the work from the card and leaves the party and the law blank`, (await val("work")) === "contract recruiters" && (await val("party")) === "" && (await val("law")) === "", `${await val("work")}`);
    check(`${tag}: the agreement has numbered clauses, recruiting examples and two signature blocks`, /1\.1/.test(t) && /Candidate profiles/i.test(t) && /For the Company/i.test(t) && /Recipient/i.test(t));
    await shot(page, "doc-agreement", width);
    const v3 = await axe(page);
    check(`${tag}: axe finds no violations in the agreement`, v3.length === 0, v3.join(" | "));
    await dlg.getByRole("button", { name: "Close document" }).click();
  } else check(`${tag}: the agreement card is on the demo board`, false);

  check(`${tag}: no page errors`, errors.length === 0, errors.join(" | "));
  await ctx.close();
}

const browser = await chromium.launch();
try {
  await run(browser, 1280);
  await run(browser, 390);
  // The server refuses a sealed or flagged card.
  const post = (card) => fetch(`${BASE}/api/documents`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: "offer_letter", card: { id: "x", title: "Send the offer", detail: null, owner: "Elena Park", due: null, project: null, sealed: false, quote: "Send the offer.", ...card } }) });
  check("server: a sealed card is refused", (await post({ sealed: true })).status === 400);
  const flagged = await post({ quote: "Send the offer, salary 90k." });
  check("server: a flagged card is refused", flagged.status === 422);
} finally { await browser.close(); }
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
