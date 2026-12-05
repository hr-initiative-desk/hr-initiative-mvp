// Invite teammates panel (Settings) against a running site in guest mode, where the panel is a preview that emails nobody.
// The real send path (Clerk + Convex) is covered by convex/team.test.ts and src/lib/team/inviteHttp.test.ts.
// Usage: node scripts/e2e-invites.mjs [url] [shotDir]
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const base = process.argv[2] ?? "http://localhost:3311";
const out = process.argv[3] ?? "/tmp/invite-shots";
const b = await chromium.launch();
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
for (const [w, h, tag] of [[1280, 900, "1280"], [390, 844, "390"]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, permissions: ["clipboard-read", "clipboard-write"] });
  const p = await ctx.newPage();
  await p.goto(`${base}/settings`, { waitUntil: "networkidle" });
  const panel = p.locator("section#invite, section[aria-labelledby='invite-title']");
  ok(await panel.count() === 1, "panel shows for the guest owner");
  await panel.scrollIntoViewIfNeeded();
  await panel.screenshot({ path: `${out}/empty-${tag}.png` });
  const send = panel.getByRole("button", { name: "Send invite" });
  ok(await send.isDisabled(), "send disabled when empty");
  await panel.getByLabel("Email").fill("bad-email");
  await panel.getByLabel("Name").fill("Nia Brooks");
  await send.click();
  ok(await panel.getByLabel("Email").evaluate((e) => !e.checkValidity()), "bad email stopped by the field");
  ok(await panel.getByText("nia@example.com").count() === 0, "nothing sent for a bad email");
  await panel.getByLabel("Email").fill("Nia@Example.com");
  await panel.getByLabel("Role").selectOption("owner");
  await panel.getByLabel("Job title (optional)").fill("Benefits partner");
  await send.click();
  await p.waitForTimeout(400);
  ok(await panel.getByText("nia@example.com").isVisible(), "row listed lower-cased");
  ok(await panel.getByText("Waiting to join", { exact: true }).isVisible(), "pending chip");
  await panel.getByLabel("Email").fill("nia@example.com");
  await panel.getByLabel("Name").fill("Nia again");
  await send.click();
  ok((await panel.getByRole("alert").textContent())?.includes("open invite"), "duplicate refused");
  await panel.getByLabel("Email").fill("ben@example.com");
  await panel.getByLabel("Name").fill("Ben Okafor");
  await panel.getByLabel("Role").selectOption("member");
  await panel.getByLabel("Job title (optional)").fill("");
  await send.click();
  await p.waitForTimeout(400);
  await panel.getByRole("button", { name: "Copy WhatsApp message" }).first().click();
  const clip = await p.evaluate(() => navigator.clipboard.readText());
  ok(clip.startsWith("Hi Ben") && clip.includes("/?invite=inv_"), "whatsapp message copied");
  ok(!/[–—]/.test(clip), "no dashes in message");
  await panel.screenshot({ path: `${out}/two-invites-${tag}.png` });
  await panel.getByRole("button", { name: "Revoke" }).first().click();
  await panel.screenshot({ path: `${out}/revoke-ask-${tag}.png` });
  await panel.getByRole("button", { name: "Revoke invite" }).click();
  await p.waitForTimeout(300);
  ok(await panel.getByText("Revoked", { exact: true }).first().isVisible(), "revoked chip");
  await panel.getByRole("button", { name: "Resend" }).first().click();
  await p.waitForTimeout(300);
  await panel.screenshot({ path: `${out}/after-revoke-resend-${tag}.png` });
  await ctx.close();
}
// Colleague (non-owner) sees no panel: switch "Viewing as" via storage
{
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage();
  await p.goto(`${base}/settings`, { waitUntil: "networkidle" });
  await p.evaluate(() => sessionStorage.setItem("hrid-viewer-v1", "colleague"));
  await p.reload({ waitUntil: "networkidle" });
  ok(await p.locator("section[aria-labelledby='invite-title']").count() === 0, "colleague (non-owner) sees no invite panel");
  await ctx.close();
}
await b.close();
console.log(`${pass} passed, ${fail} failed`);
