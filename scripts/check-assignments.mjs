// Fails if docs/product/ASSIGNMENTS.json breaks its rules: max 2 owners, unique ids, known status.
import { readFileSync } from "node:fs";

const data = JSON.parse(readFileSync("docs/product/ASSIGNMENTS.json", "utf8"));
const bad = [];
const seen = new Set();
const nums = new Set();
for (const it of data.items) {
  if (!/^[a-z0-9-]+$/.test(it.id)) bad.push(`${it.id}: id must be lowercase letters, digits, dashes`);
  if (seen.has(it.id)) bad.push(`${it.id}: duplicate id`);
  seen.add(it.id);
  if (!Number.isInteger(it.n) || it.n < 1) bad.push(`${it.id}: n must be a positive whole number`);
  if (nums.has(it.n)) bad.push(`${it.id}: duplicate number ${it.n}`);
  nums.add(it.n);
  if (!["todo", "doing", "done"].includes(it.status)) bad.push(`${it.id}: unknown status ${it.status}`);
  if (it.owners.length > 2) bad.push(`${it.id}: ${it.owners.length} owners, the limit is 2`);
  if (new Set(it.owners).size !== it.owners.length) bad.push(`${it.id}: duplicate owner`);
}
if (bad.length) {
  console.error("ASSIGNMENTS.json problems:\n" + bad.join("\n"));
  process.exit(1);
}
console.log(`ASSIGNMENTS.json ok (${data.items.length} items)`);
