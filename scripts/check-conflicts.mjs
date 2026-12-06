// Fails if any tracked text file still has git merge conflict markers (a line starting with 7 "<" or 7 ">" and a space).
// Added after a squash merge shipped markers in prompts/product.md: verify passed because nothing looked for them.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).split("\0").filter(Boolean);
const text = /(\.(md|mdx|ts|tsx|mts|cts|js|mjs|cjs|json|css|html|yml|yaml|txt|toml|py|sh|sql)|\.gitignore)$/i;
const bad = [];
for (const f of files) {
  if (!text.test(f) || f.startsWith("node_modules/") || f === "package-lock.json") continue;
  let s;
  try { s = readFileSync(f, "utf8"); } catch { continue; }
  s.split("\n").forEach((line, i) => { if (/^(<{7}|>{7})( |$)/.test(line)) bad.push(`${f}:${i + 1}`); });
}
if (bad.length) { console.error(`Merge conflict markers found:\n${bad.join("\n")}`); process.exit(1); }
console.log("No merge conflict markers.");
