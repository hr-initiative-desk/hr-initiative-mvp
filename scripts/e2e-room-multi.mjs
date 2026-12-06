// Several people in one live room at once, each in their own browser context (separate storage, separate "device").
// Usage: build and start the app with NEXT_PUBLIC_ROOM_TEST_RELAY=ws://127.0.0.1:7881, then: node scripts/e2e-room-multi.mjs [url]
//
// What carries the room here: a local relay (scripts/room-relay.mjs) in place of LiveKit, because a test cannot sign in as real
// people. Each browser's token request is answered by this script with a test identity (never a real login). The relay stamps every
// line with the sender's identity the way LiveKit does. Speech is a scripted fake, as in e2e-room.mjs. So this checks our room:
// names on lines, per-person mute, join and leave, masking, late joiners, notes-only people, and send to desk with several speakers.
// It does not check LiveKit's audio, a real microphone, or Google's transcription; those need two real people on the live site.
import { createRequire } from "node:module";
import { startRelay } from "./room-relay.mjs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.argv[2] ?? "http://localhost:3000";
const OUT = process.env.SHOTS ?? "/tmp";
const results = [];
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const FAKE = () => {
  const recs = [];
  class FakeRec {
    constructor() { this.active = false; this.onresult = null; this.onend = null; this.onerror = null; recs.push(this); }
    start() { if (this.active) throw new Error("already started"); this.active = true; }
    stop() { if (!this.active) return; this.active = false; setTimeout(() => this.onend && this.onend(), 20); }
    abort() { this.active = false; setTimeout(() => this.onend && this.onend(), 5); }
  }
  window.SpeechRecognition = FakeRec;
  // Speaks into the newest recognizer, active or not: a muted person's words must still be dropped by the room itself.
  window.__say = (t) => { const r = recs[recs.length - 1]; if (r && r.onresult) r.onresult({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: t } }] }); };
  window.__active = () => recs.filter((r) => r.active).length;
};

const relay = startRelay(7881);
const browser = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });

async function person(name, id, width = 1280) {
  const ctx = await browser.newContext({ viewport: { width, height: 1000 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(FAKE);
  // Test identity only. The real endpoint needs a Clerk sign-in and never sees these requests.
  await page.route("**/api/livekit/token", (r) => r.fulfill({ json: { token: JSON.stringify({ id, name }), url: relay.url } }));
  await page.goto(`${BASE}/room`, { waitUntil: "networkidle" });
  const lines = page.locator("ol[aria-live] > li");
  return {
    name, page, ctx, errors, lines,
    state: () => page.locator("[data-room-state]").getAttribute("data-room-state"),
    roster: () => page.locator("li[data-person]").evaluateAll((els) => els.map((e) => `${e.dataset.person}:${e.dataset.mic}`).sort()),
    texts: () => lines.evaluateAll((els) => els.map((e) => `${e.dataset.who}|${e.querySelector("p")?.textContent ?? ""}`)),
    say: (t) => page.evaluate((x) => window.__say(x), t),
    type: async (t) => { const box = page.getByLabel("Type a note"); await box.fill(t); await box.press("Enter"); },
  };
}

try {
  const ana = await person("Ana Ruiz", "test-ana");
  const ben = await person("Ben Cole", "test-ben");
  const cy = await person("Cy Park", "test-cy", 390);

  // Arrival: purpose, steps and promises are on screen before anyone joins.
  check("arrival: 4 numbered steps explain the room", (await ana.page.locator("details ol > li").count()) === 4);
  check("arrival: promises are visible (approve, sealed, no scoring, Google)", (await ana.page.getByText("Sensitive work always waits for a yes").count()) === 1 && (await ana.page.getByText("Sealed stays sealed").count()) === 1 && (await ana.page.getByText("No one is scored").count()) === 1 && (await ana.page.getByText("Chrome sends voice to Google").count()) === 1);
  check("arrival: state says Not joined", (await ana.state()) === "out" && (await ana.page.getByText("Not joined.").count()) === 1);
  check("arrival: empty notes explain what will appear", (await ana.page.getByText("No lines yet").count()) === 1);
  await ana.page.screenshot({ path: `${OUT}/room-arrival-1280.png`, fullPage: true });
  await cy.page.screenshot({ path: `${OUT}/room-arrival-390.png`, fullPage: true });

  // Join: Ana with mic, Ben muted, Cy with mic.
  await ana.page.getByRole("button", { name: "Join and agree" }).click();
  await ana.page.locator("[data-room-state=live]").waitFor();
  check("the guide folds away once you join, and opens again on a click", (await ana.page.locator("details[open]").count()) === 0 && (await (async () => { await ana.page.getByText("How this room works").click(); const n = await ana.page.locator("details[open]").count(); await ana.page.getByText("How this room works").click(); return n; })()) === 1);
  check("Ana joins live: state Live, dictation on", (await ana.state()) === "live" && (await ana.page.locator("button[data-state=on]").count()) === 1);
  await ben.page.getByRole("button", { name: "Join muted" }).click();
  await ben.page.locator("[data-room-state=muted]").waitFor();
  check("Ben joins muted: state Muted", (await ben.state()) === "muted");
  await wait(200);
  check("Ana is told Ben joined", (await ana.page.getByText("Ben Cole joined the room.").count()) === 1);
  await cy.page.getByRole("button", { name: "Join and agree" }).click();
  await cy.page.locator("[data-room-state=live]").waitFor();
  await wait(300);
  const want = ["Ana Ruiz:on", "Ben Cole:off", "Cy Park:on"];
  for (const p of [ana, ben, cy]) check(`${p.name} sees all three with the right mic state`, JSON.stringify(await p.roster()) === JSON.stringify(want), JSON.stringify(await p.roster()));

  // Lines: each one carries its speaker's name for everyone.
  await ana.say("Sam will send the benefits FAQ by Friday");
  await wait(200);
  await ben.type("I can own the payroll cutover test on the 18th");
  await wait(200);
  await cy.say("Laptops for the January hires need ordering by the 15th");
  await wait(300);
  const expected = ["Ana Ruiz|Sam will send the benefits FAQ by Friday", "Ben Cole|I can own the payroll cutover test on the 18th", "Cy Park|Laptops for the January hires need ordering by the 15th"];
  for (const p of [ana, ben, cy]) check(`${p.name} sees 3 lines, each with the right name, in order`, JSON.stringify(await p.texts()) === JSON.stringify(expected), JSON.stringify(await p.texts()));
  check("a typed line is tagged typed", (await ben.lines.nth(1).innerText()).includes("typed"));
  check("summary counts lines and people", (await ana.page.getByText("3 lines from 3 people.").count()) === 1);

  // Mute is per person: Ana mutes, Ben unmutes.
  await ana.page.getByRole("button", { name: "Mic on" }).click();
  await ana.page.locator("[data-room-state=muted]").waitFor();
  await ben.page.getByRole("button", { name: "Muted" }).click();
  await ben.page.locator("[data-room-state=live]").waitFor();
  await wait(300);
  check("Ana muted: dictation pauses, no recognizer running", (await ana.page.locator("button[data-state=paused]").count()) === 1 && (await ana.page.evaluate(() => window.__active())) === 0);
  await ana.say("words while muted must not land");
  await wait(300);
  check("nothing Ana says while muted reaches anyone", !(await ana.texts()).concat(await cy.texts()).some((t) => t.includes("while muted")));
  const want2 = ["Ana Ruiz:off", "Ben Cole:on", "Cy Park:on"];
  for (const p of [ana, ben, cy]) check(`${p.name} sees Ana muted and Ben live`, JSON.stringify(await p.roster()) === JSON.stringify(want2), JSON.stringify(await p.roster()));
  check("Cy stays live while others toggle", (await cy.state()) === "live");

  // Masking: others' sensitive phrases are hidden on screen; the speaker sees their own words.
  await cy.say("Jordan is out on FMLA leave next week");
  await wait(300);
  const cyLast = await cy.lines.last().innerText();
  const anaLast = await ana.lines.last().innerText();
  check("speaker sees their own sensitive line in full", cyLast.includes("FMLA"));
  check("others see the sensitive phrase hidden", !anaLast.includes("FMLA") && anaLast.includes("[sensitive, hidden]"), anaLast);

  // A late joiner sees lines from the moment they join, and is told so.
  const dee = await person("Dee Lin", "test-dee");
  await dee.page.getByRole("button", { name: "Join muted" }).click();
  await dee.page.locator("[data-room-state=muted]").waitFor();
  await wait(300);
  check("late joiner is told why", (await dee.page.getByText("You see lines from the moment you join").count()) === 1);
  await ben.type("Welcome Dee, we just covered payroll and laptops");
  await wait(300);
  check("late joiner gets new lines with names", JSON.stringify(await dee.texts()) === JSON.stringify(["Ben Cole|Welcome Dee, we just covered payroll and laptops"]));

  // A dropped connection says so, instead of still showing Live, and keeps the notes already taken.
  const deeLines = await dee.lines.count();
  relay.kick("Dee Lin");
  await dee.page.locator("[data-room-state=out]").waitFor({ timeout: 5000 }).catch(() => {});
  check("a dropped connection is shown, not left saying Live", (await dee.state()) === "out" && (await dee.page.getByRole("alert").filter({ hasText: "connection dropped" }).count()) === 1);
  check("notes survive a drop", (await dee.lines.count()) === deeLines);
  await wait(300);
  check("others see the dropped person leave", (await ana.page.getByText("Dee Lin left the room.").count()) === 1);

  // Notes only: a person who picks Notes only is not in the room, and their lines stay on their device.
  const eve = await person("Eve Ito", "test-eve");
  await eve.page.getByRole("button", { name: "Notes only, no audio" }).click();
  await eve.page.locator("[data-room-state=solo]").waitFor();
  await eve.type("my private scratch note");
  await wait(300);
  check("notes-only person is not on anyone's roster", !(await ana.roster()).some((r) => r.startsWith("Eve")));
  check("notes-only lines stay on that device", !(await ana.texts()).some((t) => t.includes("scratch")) && (await eve.lines.count()) === 1);
  check("notes-only person sees no room lines", !(await eve.texts()).some((t) => t.includes("Welcome Dee")));
  await eve.ctx.close();

  // Leave: Cy leaves; everyone else sees it.
  await cy.page.screenshot({ path: `${OUT}/room-cy-390.png`, fullPage: true });
  await cy.page.getByRole("button", { name: "Leave" }).click();
  await cy.page.locator("[data-room-state=out]").waitFor();
  await wait(300);
  check("Cy's own screen is back to Not joined, with no false drop warning", (await cy.state()) === "out" && (await cy.page.locator("main p[role=alert], section p[role=alert]").count()) === 0);
  check("Ana sees Cy left", (await ana.page.getByText("Cy Park left the room.").count()) === 1 && !(await ana.roster()).some((r) => r.startsWith("Cy")));
  check("Cy's lines stay in Ana's notes after Cy leaves", (await ana.texts()).some((t) => t.startsWith("Cy Park|")));
  await ana.page.screenshot({ path: `${OUT}/room-ana-1280.png`, fullPage: true });
  await ben.page.screenshot({ path: `${OUT}/room-ben-1280.png`, fullPage: true });

  // Rejoin works.
  await cy.page.getByRole("button", { name: "Join muted" }).click();
  await cy.page.locator("[data-room-state=muted]").waitFor();
  await wait(300);
  check("Cy can rejoin, and others see Cy again", JSON.stringify(await ana.roster()) === JSON.stringify(["Ana Ruiz:off", "Ben Cole:on", "Cy Park:off"]), JSON.stringify(await ana.roster()));

  // Send to desk with several speakers: one "Name: words" line each, others' sensitive phrases still hidden.
  const n = await ana.lines.count();
  await ana.page.getByRole("button", { name: `Send ${n} lines to the desk` }).click();
  await ana.page.waitForURL("**/intake");
  const box = ana.page.getByLabel(/notes/i).first();
  await box.waitFor();
  const notes = await box.inputValue();
  check("desk notes carry every speaker's name", ["Ana Ruiz:", "Ben Cole:", "Cy Park:"].every((s) => notes.includes(s)), notes.split("\n").length + " lines");
  check("desk notes keep the room's order", notes.indexOf("Ana Ruiz: Sam") < notes.indexOf("Ben Cole: I can own") && notes.indexOf("Ben Cole: I can own") < notes.indexOf("Cy Park: Laptops"));
  check("desk notes keep Cy's sensitive phrase hidden", !notes.includes("FMLA") && notes.includes("[sensitive, hidden]"));
  check("the desk waits for a person: notes sit in the box with a press Read notes prompt", (await ana.page.getByText(/Notes from the room are ready/).count()) === 1);
  await ana.page.screenshot({ path: `${OUT}/room-handoff-1280.png`, fullPage: true });

  console.log("NOTE  mic and roster state here come from the relay, so this checks our screen, not LiveKit's track events.");
  for (const p of [ana, ben, cy, dee]) check(`${p.name}: no page errors`, p.errors.length === 0, p.errors.join(" | "));
} finally {
  await browser.close();
  await relay.close();
}
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed} of ${results.length} passed`);
process.exit(failed ? 1 : 0);
