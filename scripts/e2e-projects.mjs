// End-to-end check of project basics and demo titles on the guest demo desk (R27, Dec 6): People titles, project status,
// lead, note, rename with Undo, and in the card drawer: move to another project, owner suggestion by title or area, due date.
// Usage: npm run e2e:projects [-- http://localhost:3000] [shots-dir]. Needs Playwright with Chromium.
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.argv[2] ?? process.env.E2E_URL ?? "https://hr-initiative-mvp.vercel.app";
const SHOTS = process.argv[3] ?? null;
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: false }); };
const undoToast = (page) => page.getByRole("button", { name: /^Undo/ }).first();

async function run(browser, width) {
  const tag = `${width} px`;
  const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  await page.clock.setFixedTime(new Date(2026, 11, 5, 9));
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${BASE}/?demo=1`, { waitUntil: "networkidle" });
  await page.locator("[data-project='Handbook refresh']").waitFor({ timeout: 30_000 });

  // Today: the project with a due date shows it as a tag; colour and progress stay.
  const hb = page.locator("[data-project='Handbook refresh']");
  check(`${tag}: Today shows the project due date tag`, ((await hb.locator("[data-project-tags]").textContent()) ?? "").includes("Due"));

  // People: every demo teammate has a title.
  await page.goto(`${BASE}/people`, { waitUntil: "networkidle" });
  await page.getByText("Jordan Kim").first().waitFor({ timeout: 20_000 });
  const body = (await page.locator("main").textContent()) ?? "";
  check(`${tag}: People shows demo titles`, body.includes("Onboarding coordinator") && body.includes("Benefits partner") && body.includes("Payroll specialist"));
  await shot(page, `people-${width}`);

  // Project page: status, lead, note, rename and undo.
  await page.goto(`${BASE}/projects?p=${encodeURIComponent("Open enrollment 2027")}`, { waitUntil: "networkidle" });
  const basics = page.locator("section[aria-labelledby=project-basics-title]");
  await basics.waitFor({ timeout: 20_000 });
  await basics.getByTestId("project-status").selectOption("at_risk");
  await page.waitForTimeout(600);
  check(`${tag}: status saved as a tag`, ((await basics.locator("[data-project-tags]").textContent()) ?? "").includes("At risk"));
  await basics.getByTestId("project-lead").selectOption("Dana Reyes");
  await page.waitForTimeout(600);
  check(`${tag}: lead saved`, ((await basics.locator("[data-project-tags]").textContent()) ?? "").includes("Dana Reyes"));
  await basics.getByTestId("project-note").fill("Vendor quote is a week late");
  await basics.getByRole("button", { name: "Save note" }).click();
  await page.waitForTimeout(600);
  check(`${tag}: note saved`, (await basics.getByTestId("project-note").inputValue()) === "Vendor quote is a week late");
  await undoToast(page).click();
  await page.waitForTimeout(800);
  check(`${tag}: undo puts the old note back`, (await basics.getByTestId("project-note").inputValue()) === "");
  await shot(page, `project-basics-${width}`);

  await basics.getByTestId("project-rename").click();
  await basics.getByTestId("project-name").fill("Open enrollment 2027 to 2028");
  await basics.getByRole("button", { name: "Save name" }).click();
  await page.waitForURL(/2028/, { timeout: 10_000 });
  await page.waitForTimeout(800);
  check(`${tag}: rename moves the page`, ((await page.locator("h1").first().textContent()) ?? "").includes("2028"));
  check(`${tag}: renamed project keeps its status`, ((await page.locator("section[aria-labelledby=project-basics-title] [data-project-tags]").textContent()) ?? "").includes("At risk"));
  await undoToast(page).click();
  await page.waitForTimeout(800);
  await page.goto(`${BASE}/projects?p=${encodeURIComponent("Open enrollment 2027")}`, { waitUntil: "networkidle" });
  await page.locator("section[aria-labelledby=project-basics-title]").waitFor({ timeout: 20_000 });
  check(`${tag}: undo renames it back`, ((await page.locator("h1").first().textContent()) ?? "").includes("Open enrollment 2027"));

  // Card drawer: the equipment checklist card has no owner, so the desk suggests one by area; Use sets it; Undo clears it.
  await page.getByRole("button", { name: /equipment checklist/ }).first().click();
  const drawer = page.locator("dialog[open]");
  await drawer.waitFor();
  const sug = drawer.getByTestId("drawer-suggest");
  check(`${tag}: drawer suggests Jordan Kim`, ((await sug.textContent()) ?? "").includes("Jordan Kim"));
  await shot(page, `drawer-${width}`);
  await sug.getByRole("button", { name: "Use Jordan Kim" }).click();
  await page.waitForTimeout(800);
  check(`${tag}: owner set from suggestion`, (await drawer.getByTestId("drawer-owner").inputValue()) === "Jordan Kim");
  // The drawer is a modal, so its Undo toast is pressed after closing it (as for every drawer change).
  const reopen = async () => { await page.getByRole("button", { name: /equipment checklist/ }).first().click(); await drawer.waitFor(); };
  await page.keyboard.press("Escape");
  await undoToast(page).click();
  await page.waitForTimeout(800);
  await reopen();
  check(`${tag}: undo clears the owner`, (await drawer.getByTestId("drawer-owner").inputValue()) === "");

  await drawer.getByTestId("drawer-due").fill("2026-12-14");
  await page.waitForTimeout(800);
  check(`${tag}: card due date changed`, (await drawer.getByTestId("drawer-due").inputValue()) === "2026-12-14");

  await drawer.getByTestId("drawer-project").selectOption("Q1 hiring and onboarding");
  await page.waitForTimeout(800);
  check(`${tag}: card moved to another project`, (await drawer.getByTestId("drawer-project").inputValue()) === "Q1 hiring and onboarding");
  const hist = (await drawer.locator("[aria-labelledby=drawer-history]").textContent()) ?? "";
  check(`${tag}: history records the move`, hist.includes("Moved to the project Q1 hiring and onboarding"));
  await page.keyboard.press("Escape");
  await undoToast(page).click();
  await page.waitForTimeout(800);
  await reopen();
  check(`${tag}: undo moves it back`, (await drawer.getByTestId("drawer-project").inputValue()) === "Open enrollment 2027");

  check(`${tag}: no page errors`, errors.length === 0, errors.join(" | "));
  await page.close();
}

const browser = await chromium.launch();
try { for (const w of [1280, 390]) await run(browser, w); }
finally { await browser.close(); }
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} of ${results.length} passed`);
process.exit(failed ? 1 : 0);
