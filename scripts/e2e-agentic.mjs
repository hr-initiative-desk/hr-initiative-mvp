// Checks the Intake "Needs your yes" sizing and the AI help dial against a running site (default: the live Vercel link).
// Sizing: with 1, 3, 5 and 40 proposals at 1280, a 27 inch screen and 390, the panel fits what waits (no empty stretch),
// never runs past the screen, and the Guide's centered scroll lands on a card. Dial: Fill in fills a blank owner and date
// in the AI color with a reason, Undo leaves it blank, the dropdown changes it, Suggest takes fills away, the choice is
// remembered, approving keeps what the card showed, Line up marks complete cards Ready, and sealed cards are never filled.
// Usage: npm run e2e:agentic [-- https://other-url]. SHOTS=<dir> saves screenshots.
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.argv[2] ?? process.env.E2E_URL ?? "https://hr-initiative-mvp.vercel.app";
const SHOTS = process.env.SHOTS;
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };

async function setup(browser, w, h) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.goto(`${BASE}/?demo=1`);
  await page.waitForTimeout(2500);
  await page.evaluate(() => { localStorage.setItem("hrid-tour-seen", "1"); localStorage.setItem("hrid-view", "full"); });
  await page.goto(`${BASE}/intake`);
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Load sample notes" }).click();
  await page.getByRole("button", { name: "Read the notes" }).click();
  await page.waitForSelector("[data-testid=proposal]", { timeout: 60_000 });
  await page.waitForTimeout(600);
  return page;
}
// Replace the open proposals with n copies of the sample's standard ones (and optionally one sealed one with no owner).
async function seed(page, n, sealed = false) {
  await page.evaluate(({ n, sealed }) => {
    const s = JSON.parse(localStorage.getItem("hrid-data-v1"));
    const open = s.proposals.filter((p) => p.status === "open");
    window.__base = window.__base ?? open.filter((p) => p.data.sensitivity.level !== "sealed");
    const base = window.__base;
    s.proposals = s.proposals.filter((p) => p.status !== "open");
    for (let i = 0; i < n; i++) { const p = JSON.parse(JSON.stringify(base[i % base.length])); p.id = `seed${i}`; p.data.title = `${p.data.title} #${i + 1}`; s.proposals.push(p); }
    if (sealed) {
      const p = JSON.parse(JSON.stringify(base[0])); p.id = "sealed1"; p.data.title = "Sealed leave follow-up";
      p.data.owner = { name: null, status: "missing", evidence: null }; p.data.due = { date: null, raw: null, status: "missing" };
      p.data.sensitivity = { level: "sealed", categories: ["leave"], reason: "About one person's leave." }; p.data.hr_function = "TR";
      s.proposals.push(p);
    }
    localStorage.setItem("hrid-data-v1", JSON.stringify(s));
  }, { n, sealed });
  await page.reload();
  await page.waitForSelector("[data-testid=proposal]", { timeout: 20_000 });
  await page.waitForTimeout(900);
}
const panel = (page) => page.locator("section[aria-labelledby=needs-yes-title]");

const browser = await chromium.launch();

// 1. Sizing and Guide targeting.
for (const [w, h, tag] of [[1280, 800, "1280"], [2560, 1440, "27in"], [390, 844, "390"]]) {
  const page = await setup(browser, w, h);
  for (const n of [1, 3, 5, 40]) {
    await seed(page, n);
    const m = await panel(page).evaluate((el) => {
      const r = el.getBoundingClientRect();
      const cards = [...el.querySelectorAll("[data-testid=proposal]")].filter((c) => c.offsetParent);
      const last = cards[cards.length - 1].getBoundingClientRect();
      const list = el.querySelector("[data-testid=needs-yes-list]");
      return { h: r.height, gap: r.bottom - last.bottom, scrolls: list.scrollHeight > list.clientHeight + 2 };
    });
    if (w >= 640) {
      check(`${tag}, ${n} waiting: panel fits the screen`, m.h <= h, `${Math.round(m.h)} px of ${h}`);
      // Short lists may leave the floor's room (about four compact rows) below the cards, never the old stretch.
      check(`${tag}, ${n} waiting: no long empty stretch`, m.gap < 420 || m.scrolls, `${Math.round(m.gap)} px below the last card`);
      if (n === 40) check(`${tag}, 40 waiting: the list scrolls inside the panel`, m.scrolls);
    } else check(`${tag}, ${n} waiting: phone shows one card at a time`, m.h < h, `${Math.round(m.h)} px`);
    // What the Guide and the tour do on a wide screen: center the panel. A card must be in view.
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await panel(page).evaluate((el) => (window.innerWidth >= 861 ? el.scrollIntoView({ block: "center" }) : window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 24 })));
    await page.waitForTimeout(250);
    const seen = await page.evaluate(() => {
      const c = [...document.querySelectorAll("section[aria-labelledby=needs-yes-title] [data-testid=proposal]")].find((x) => x.offsetParent);
      const r = c.getBoundingClientRect();
      return r.top >= 0 && r.top < window.innerHeight - 80;
    });
    check(`${tag}, ${n} waiting: centering the panel shows a card`, seen);
    await shot(page, `sizing-${tag}-${n}`);
  }
  await page.close();
}

// 2. The dial, at 1280.
{
  const page = await setup(browser, 1280, 900);
  await seed(page, 5, true);
  const dial = (l) => page.locator(`[data-agentic="${l}"]:visible`);
  check("dial: Fill in is on by default", (await dial("fill").getAttribute("aria-checked")) === "true");
  const filled = page.locator("[data-testid=ai-filled]");
  const nFilled = await filled.count();
  check("Fill in: blank owners and dates are AI filled", nFilled > 0, `${nFilled} cards`);
  check("Fill in: each fill says why", await filled.first().evaluate((el) => /owns|title says|working days/.test(el.textContent)));
  const sealed = page.locator('[data-proposal="sealed1"]');
  check("sealed card is never filled", (await sealed.locator("[data-testid=ai-filled]").count()) === 0);
  await shot(page, "dial-fill");

  // Undo the owner on the first filled card with an owner fill: it stays blank, no suggestion pops back.
  const card = page.locator("[data-testid=proposal]").filter({ has: page.locator('[data-ai="owner"]') }).first();
  const pid = await card.getAttribute("data-proposal");
  const c = page.locator(`[data-proposal="${pid}"]`);
  await c.getByRole("button", { name: /Undo: remove/ }).click();
  check("Undo: the owner is blank again", (await c.getByText("No owner yet").count()) + (await c.locator('[data-ai="owner"]').count() === 0 ? 1 : 0) >= 1);
  check("Undo: no suggestion box takes its place", (await c.locator("[data-testid=owner-suggestion]").count()) === 0);
  await shot(page, "dial-undo");

  // Change an owner with the dropdown on another card: the person's pick shows as a plain chip.
  const other = page.locator("[data-testid=proposal]").filter({ has: page.locator('[data-ai="owner"]') }).first();
  const oid = await other.getAttribute("data-proposal");
  const o = page.locator(`[data-proposal="${oid}"]`);
  const options = await o.locator('[data-ai="owner"] select option').allTextContents();
  const want = options.find((x) => x !== "No owner" && x !== (options[0])) ?? options[0];
  await o.locator('[data-ai="owner"] select').selectOption({ label: want });
  check("Change: the control stays open and says the person changed it", /changed by you/.test(await o.locator('[data-ai="owner"]').textContent()));
  check("Change: the picked owner is the one selected", (await o.locator('[data-ai="owner"] select').inputValue()) === want, want);
  // Keyboard: arrows move the dial and focus follows, inside the visible dial.
  await dial("fill").focus();
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(150);
  check("dial: arrow key moves the choice and focus", await page.evaluate(() => document.activeElement?.getAttribute("data-agentic") === "lineup"));
  await page.keyboard.press("ArrowLeft");
  await page.waitForTimeout(150);
  check("Approve all: says how many AI fills it saves", (await page.getByText(/Includes \d+ AI-filled|Includes 1 AI-filled/).count()) > 0);

  // Approve the changed card: the board item carries the picked owner.
  await o.getByRole("button", { name: "Approve", exact: true }).click();
  await page.waitForTimeout(800);
  const approved = await page.evaluate((id) => JSON.parse(localStorage.getItem("hrid-data-v1")).items.find((i) => i.proposalId === id)?.ownerName ?? null, oid);
  check("Approve: the board card has the owner the card showed", approved === want, `${approved} vs ${want}`);

  // Suggest takes untouched fills away at once and is remembered.
  await dial("suggest").click();
  await page.waitForTimeout(300);
  check("Suggest: no AI fills remain", (await filled.count()) === 0);
  check("Suggest: the Use suggestion is back", (await page.locator("[data-testid=owner-suggestion]").count()) > 0);
  await page.reload(); await page.waitForTimeout(1500);
  check("dial: the choice is remembered after a reload", (await dial("suggest").getAttribute("aria-checked")) === "true");
  await shot(page, "dial-suggest");

  // Line up (heat map, D-006): complete safe cards wait in a hold with Stop, then land by themselves; a sealed card
  // stated in full never does. First round: Stop, so they stay Ready for one press.
  const inject = (ids) => page.evaluate((ids) => {
    const s = JSON.parse(localStorage.getItem("hrid-data-v1"));
    const base = s.proposals.find((p) => p.data.sensitivity.level === "standard" && p.data.sensitivity.categories.length === 0);
    // A pasted meeting of their own: the demo's meetings wait for a person at every level, so Line up is tried on notes read in.
    const from = s.meetings.find((m) => m.id === base.meetingId);
    if (!s.meetings.some((m) => m.id === "pasted1")) s.meetings.push({ ...from, id: "pasted1", title: "Pasted notes", demo: undefined });
    for (const [id, sealed] of ids) { const p = JSON.parse(JSON.stringify(base)); p.id = id; p.meetingId = "pasted1"; p.status = "open"; p.data.title = `Stated in full ${id}`; p.data.flags = [];
      p.data.owner = { name: "Priya Shah", status: "stated", evidence: "Priya" }; p.data.due = { date: "2026-12-18", raw: "Dec 18", status: "stated" };
      if (sealed) p.data.sensitivity = { level: "sealed", categories: ["leave"], reason: "About one person's leave." };
      s.proposals.push(p); }
    localStorage.setItem("hrid-data-v1", JSON.stringify(s));
  }, ids);
  const data = () => page.evaluate(() => JSON.parse(localStorage.getItem("hrid-data-v1")));
  await inject([["stated1", false], ["stated2", true]]);
  await page.reload(); await page.waitForTimeout(1500);
  await dial("lineup").click();
  await page.waitForTimeout(800);
  check("Line up: the dial turns red and warns in words", (await page.locator("[data-testid=lineup-risk]:visible").count()) === 1 && /danger/.test(await dial("lineup").getAttribute("class")));
  check("Line up: complete cards wait in a hold with Stop first", await page.locator("[data-testid=auto-hold]").getByRole("button").count() === 1);
  check("Line up: nothing lands during the hold", !(await data()).items.some((i) => i.proposalId === "stated1"));
  await page.locator("[data-testid=auto-hold]").getByRole("button").click();
  await page.waitForTimeout(9000);
  check("Line up: Stop keeps them off the board", !(await data()).items.some((i) => i.proposalId === "stated1"));
  // Ready marks, ready first, one button approves the checked list; sealed is never Ready.
  const readyN = await page.locator("[data-testid=ready]").count();
  check("Line up: complete safe cards are marked Ready", readyN > 0, `${readyN} ready`);
  check("Line up: sealed card is never Ready", (await sealed.locator("[data-testid=ready]").count()) === 0);
  const firstReady = await page.locator("[data-testid=proposal]").first().locator("[data-testid=ready]").count();
  check("Line up: ready cards wait first", firstReady === 1);
  await shot(page, "dial-lineup");
  const readyIds = await page.locator("[data-testid=proposal]").filter({ has: page.locator("[data-testid=ready]") }).evaluateAll((els) => els.map((e) => e.getAttribute("data-proposal")));
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem("hrid-data-v1")).items.length);
  await page.locator("[data-testid=ready-bar]").getByRole("button").click();
  await page.waitForTimeout(1200);
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem("hrid-data-v1")));
  check("Line up: one press approves exactly the ready ones", after.items.length - before === readyN, `${after.items.length - before} added`);
  check("Line up: the sealed card still waits", after.proposals.some((p) => p.id === "sealed1" && p.status === "open"));
  const lined = after.items.filter((i) => readyIds.includes(i.proposalId));
  check("Line up: approved ready cards keep their filled owner and date", lined.length === readyN && lined.every((i) => !!i.ownerName && !!i.dueDate));
  // Second round: no Stop, so complete safe cards land by themselves when the hold ends; sealed still waits.
  await dial("fill").click();
  await inject([["stated3", false], ["stated4", true]]);
  await page.reload(); await page.waitForTimeout(1500);
  await dial("lineup").click();
  await page.waitForTimeout(9500);
  {
    const s = await data();
    check("Line up: a complete safe card lands by itself after the hold", s.items.some((i) => i.proposalId === "stated3"));
    check("Line up: a sealed card stated in full still waits", s.proposals.some((p) => p.id === "stated4" && p.status === "open"));
    check("Line up: says how many it put on the board", (await page.getByText(/Line up put \d+ card/).count()) > 0);
  }
  await dial("fill").click();
  await page.close();
}

// 3. Phone: the dial sits in the top bar and the filled card fits.
{
  const page = await setup(browser, 390, 844);
  await seed(page, 3);
  check("phone: the dial is visible in the header", await page.locator('[data-agentic="fill"]:visible').count() === 1);
  await panel(page).scrollIntoViewIfNeeded();
  const over = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  check("phone: nothing runs off the side", !over);
  await shot(page, "phone-fill");
  await page.close();
}

await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
