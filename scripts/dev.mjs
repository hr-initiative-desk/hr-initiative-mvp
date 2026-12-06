#!/usr/bin/env node
// One command to run the whole app on your computer, local or against a cloud dev database.
//   npm run dev:local   database (Convex), voice (LiveKit, if installed), AI (built-in reader) and site all on this computer
//   npm run dev:cloud   site on this computer, database on a Convex development deployment in the cloud
// Settings come from .env.local (local) or .env.cloud (cloud), made from env/*.env.example on first run. See docs/LOCAL_DEV.md.
// Production is never touched: dev:cloud refuses the production database unless you pass --allow-prod.
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, readFileSync } from "node:fs";

const mode = process.argv[2];
const allowProd = process.argv.includes("--allow-prod");
if (mode !== "local" && mode !== "cloud") { console.error("Use: node scripts/dev.mjs local|cloud"); process.exit(2); }

const file = mode === "local" ? ".env.local" : ".env.cloud";
const example = `env/${mode}.env.example`;
if (!existsSync(file)) {
  copyFileSync(example, file);
  console.log(`Made ${file} from ${example}. Fill in the Clerk keys in it, then run this again.`);
  process.exit(1);
}

/** Minimal .env reader: KEY=value lines, # comments, optional quotes. */
function readEnv(path) {
  const out = {};
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
  return out;
}
const vars = readEnv(file);
const env = { ...process.env, ...vars };
const say = (s) => console.log(`[dev:${mode}] ${s}`);
const stop = (s) => { console.error(`[dev:${mode}] ${s}`); process.exit(1); };

if (!vars.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || !vars.CLERK_SECRET_KEY) {
  say(`No Clerk keys in ${file}: the site will run as the guest demo only (no sign-in, no database). See docs/LOCAL_DEV.md step 2.`);
}

const children = [];
function run(name, cmd, args, extra = {}) {
  const p = spawn(cmd, args, { env: { ...env, ...extra }, stdio: ["ignore", "pipe", "pipe"] });
  const tag = (chunk) => chunk.toString().split(/\n/).filter(Boolean).map((l) => `[${name}] ${l}`).join("\n") + "\n";
  p.stdout.on("data", (c) => process.stdout.write(tag(c)));
  p.stderr.on("data", (c) => process.stderr.write(tag(c)));
  p.on("exit", (code) => { if (!shuttingDown) { say(`${name} stopped (${code}). Stopping everything.`); shutdown(code ?? 1); } });
  children.push(p);
  return p;
}
let shuttingDown = false;
function shutdown(code = 0) {
  shuttingDown = true;
  for (const p of children) { try { p.kill("SIGINT"); } catch { /* already gone */ } }
  setTimeout(() => process.exit(code), 500);
}
process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

async function waitFor(url, seconds) {
  for (let i = 0; i < seconds; i++) {
    try { const r = await fetch(url); if (r.ok) return true; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}
const has = (bin) => spawnSync("which", [bin]).status === 0;

if (mode === "local") {
  const url = vars.NEXT_PUBLIC_CONVEX_URL ?? "";
  if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(url)) stop(`NEXT_PUBLIC_CONVEX_URL in ${file} must be the local backend (http://127.0.0.1:3210), not ${url || "empty"}.`);
  const convexEnv = { CONVEX_AGENT_MODE: "anonymous", CONVEX_DEPLOYMENT: vars.CONVEX_DEPLOYMENT || "anonymous:anonymous-agent" };
  say("Starting the local Convex database (first run downloads it, about a minute)...");
  run("convex", "npx", ["convex", "dev", "--tail-logs", "disable"], convexEnv);
  if (!(await waitFor(`${url}/version`, 120))) stop("The local Convex database did not start. Check the [convex] lines above.");
  // The database needs to know who signs people in, and where the site lives (links in emails and invites).
  const set = (k, v) => v && spawnSync("npx", ["convex", "env", "set", k, v], { env: { ...env, ...convexEnv }, stdio: "ignore" });
  set("CLERK_JWT_ISSUER_DOMAIN", vars.CLERK_JWT_ISSUER_DOMAIN);
  set("SITE_URL", vars.NEXT_PUBLIC_SITE_URL || "http://localhost:3000");
  say("Database ready at " + url + ". Its dashboard: run `npx convex dashboard` in another terminal.");

  if (vars.NEXT_PUBLIC_LIVEKIT_URL?.startsWith("ws://127.0.0.1") || vars.NEXT_PUBLIC_LIVEKIT_URL?.startsWith("ws://localhost")) {
    if (has("livekit-server")) { say("Starting local voice rooms (LiveKit)..."); run("livekit", "livekit-server", ["--dev", "--bind", "127.0.0.1"]); }
    else { say("LiveKit is not installed, so live audio is off (the notes-only room still works). To turn it on: brew install livekit"); delete env.NEXT_PUBLIC_LIVEKIT_URL; }
  }
} else {
  const url = vars.NEXT_PUBLIC_CONVEX_URL ?? "";
  if (!/^https:\/\//.test(url)) stop(`Set NEXT_PUBLIC_CONVEX_URL in ${file} to your Convex development deployment URL.`);
  const prod = (vars.CONVEX_PRODUCTION_URL ?? "").replace(/\/+$/, "");
  const isProd = (prod && url.replace(/\/+$/, "") === prod) || /^prod:/.test(vars.CONVEX_DEPLOYMENT ?? "");
  if (isProd && !allowProd) stop("That is the PRODUCTION database. dev:cloud will not write to it. Use a development deployment, or pass --allow-prod if you really mean it.");
  if (!prod) say("Tip: set CONVEX_PRODUCTION_URL in .env.cloud so this script can block production by accident.");
  say(`Using the cloud database at ${url}. Functions are not pushed; to push your branch's functions there, run: npx convex dev`);
}

say("Starting the site at http://localhost:3000 ...");
run("next", "npx", ["next", "dev"]);
