// Fails if any file under src/, docs/ or convex/ contains an em dash (U+2014) or en dash (U+2013).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const EM = String.fromCharCode(0x2014);
const EN = String.fromCharCode(0x2013);
const roots = ["src", "docs", "convex"];
const skipDirs = ["_generated"];
const skip = new Set(["node_modules", ".next"]);
const bad = [];

function walk(dir) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of entries) {
    if (skip.has(name) || skipDirs.includes(name)) continue;
    const p = join(dir, name);
    const s = statSync(p);
    if (s.isDirectory()) walk(p);
    else if (s.isFile()) {
      let text;
      try {
        text = readFileSync(p, "utf8");
      } catch {
        continue;
      }
      text.split("\n").forEach((line, i) => {
        if (line.includes(EM) || line.includes(EN)) bad.push(`${p}:${i + 1}`);
      });
    }
  }
}

roots.forEach(walk);
if (bad.length) {
  console.error("Em or en dash found (use a comma, colon, or plain hyphen):");
  bad.forEach((b) => console.error("  " + b));
  process.exit(1);
}
console.log("check:dashes OK");
