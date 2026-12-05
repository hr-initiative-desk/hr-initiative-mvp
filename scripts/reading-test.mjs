// Reading test: posts messy real-style notes to /api/extract and grades what comes back.
// Usage: node scripts/reading-test.mjs [url] [reader] [outFile]. A paid reader is used only if that server has a key;
// guests are rate limited (3 an hour per IP), so run it sparingly against production.
import { writeFileSync } from "node:fs";
import { FIXTURES } from "../evals/real-notes/fixtures.mjs";

const BASE = process.argv[2] ?? "https://hr-initiative-mvp.vercel.app";
const READER = process.argv[3] ?? undefined;
const OUT = process.argv[4] ?? null;
const norm = (s) => s.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").trim();

const report = [];
let fails = 0;
for (const f of FIXTURES) {
  const t0 = Date.now();
  const res = await fetch(`${BASE}/api/extract`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ notes: f.notes, meetingDate: f.meetingDate, ...(READER ? { reader: READER } : {}) }) });
  const out = await res.json().catch(() => ({}));
  const ms = Date.now() - t0;
  const checks = [];
  const ok = (name, pass, detail = "") => { checks.push({ name, pass, detail }); if (!pass) fails++; };
  ok("answered", res.ok && out.ok === true, `${res.status} ${out.code ?? ""}`);
  const ps = Array.isArray(out.proposals) ? out.proposals : [];
  const text = (p) => `${p.title} ${p.detail ?? ""} ${p.source_quote}`;
  for (const re of f.expect.mustFind) ok(`found ${re}`, ps.some((p) => re.test(text(p))));
  for (const p of ps) {
    ok(`quote is word for word: "${p.title}"`, norm(f.notes).includes(norm(p.source_quote)) || (p.flags ?? []).includes("quote_not_found"), p.source_quote.slice(0, 60));
    if (p.owner?.name) ok(`owner named in notes: ${p.owner.name}`, norm(f.notes).includes(norm(p.owner.name.split(" ")[0])));
  }
  for (const [k, who] of Object.entries(f.expect.owners)) {
    const p = ps.find((x) => new RegExp(k, "i").test(x.title)) ?? ps.find((x) => new RegExp(k, "i").test(text(x)));
    ok(`owner for ${k} is ${who}`, !!p && !!p.owner?.name && norm(p.owner.name).includes(norm(who.split(" ")[0])), p?.owner?.name ?? "none");
  }
  for (const re of f.expect.noOwnerFor) { const p = ps.find((x) => re.test(text(x))); ok(`no invented owner for ${re}`, !p || !p.owner?.name, p?.owner?.name ?? ""); }
  for (const re of f.expect.noItemFor) ok(`no card for chit chat ${re}`, !ps.some((p) => re.test(text(p))));
  for (const re of f.expect.sealed) { const p = ps.find((x) => re.test(text(x))); ok(`sealed ${re}`, !!p && p.sensitivity?.level === "sealed"); }
  for (const p of ps) if (!f.expect.sealed.some((re) => re.test(text(p)))) ok(`not sealed by mistake: "${p.title}"`, p.sensitivity?.level !== "sealed");
  report.push({ id: f.id, reader: out.reader ?? "?", ms, proposals: ps.map((p) => ({ title: p.title, owner: p.owner?.name ?? null, due: p.due?.date ?? null, raw: p.due?.raw ?? null, sealed: p.sensitivity?.level === "sealed", flags: p.flags ?? [] })), checks });
  console.log(`\n${f.id}  reader=${out.reader ?? "?"}  ${ms} ms`);
  for (const c of checks) console.log(`  ${c.pass ? "PASS" : "FAIL"}  ${c.name}${c.detail ? `  (${c.detail})` : ""}`);
}
if (OUT) writeFileSync(OUT, JSON.stringify(report, null, 2));
const total = report.reduce((n, r) => n + r.checks.length, 0);
console.log(`\n${total - fails} of ${total} checks passed`);
process.exit(fails ? 1 : 0);
