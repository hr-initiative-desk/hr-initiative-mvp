// Pure logic for the team progress board (PRD section 2.1) and the pull request autopilot.
// No network and no file access here, so node:test can check every rule (board.test.mjs).

export const TAG = /\[item:([a-z0-9-]+)\]/gi;
const MOSCOW = { Must: 0, Should: 1, Could: 2, "Won't": 3 };
const BOT = /\[bot\]$|^dependabot|^github-actions/i;

// Item ids a pull request names in its title or body: [item:12] or [item:analytics].
export function taggedIds(pr, items) {
  const byN = new Map(items.map((i) => [String(i.n), i.id]));
  const known = new Set(items.map((i) => i.id));
  const out = new Set();
  for (const m of `${pr.title || ""} ${pr.body || ""}`.matchAll(TAG)) {
    const t = m[1].toLowerCase();
    const id = byN.get(t) || t;
    if (known.has(id)) out.add(id);
  }
  return [...out];
}

// Folds pull requests into the assignments file. Returns { data, changes }.
// Rules: an open tagged PR claims the item (todo becomes doing, its author becomes an owner if a slot of 2 is free);
// a merged tagged PR with no open tagged PR left marks it done. Done never moves back. Closed, unmerged PRs are ignored.
export function applyPrs(data, prs) {
  const items = data.items.map((i) => ({ ...i, owners: [...(i.owners || [])], ...(i.prs ? { prs: [...i.prs] } : {}) }));
  const byId = new Map(items.map((i) => [i.id, i]));
  const open = new Map();
  const merged = new Map();
  const changes = [];
  for (const pr of prs) {
    const isMerged = Boolean(pr.merged_at);
    if (!isMerged && pr.state !== "open") continue;
    for (const id of taggedIds(pr, items)) {
      const bucket = isMerged ? merged : open;
      if (!bucket.has(id)) bucket.set(id, []);
      bucket.get(id).push(pr);
    }
  }
  for (const it of items) {
    const o = open.get(it.id) || [];
    const m = merged.get(it.id) || [];
    if (!o.length && !m.length) continue;
    const before = JSON.stringify(it);
    for (const pr of [...m, ...o].sort((a, b) => a.number - b.number)) {
      if (!it.prs) it.prs = [];
      if (!it.prs.includes(pr.number)) it.prs.push(pr.number);
      const who = pr.user && pr.user.login;
      if (who && !BOT.test(who) && !it.owners.includes(who) && it.owners.length < 2) it.owners.push(who);
    }
    if (it.prs) it.prs.sort((a, b) => a - b);
    if (it.status !== "done") {
      if (m.length && !o.length) it.status = "done";
      else if (o.length && it.status === "todo") it.status = "doing";
    }
    if (JSON.stringify(it) !== before) changes.push(`item ${it.n} (${it.id}): ${it.status}, PRs ${(it.prs || []).join(", ")}`);
  }
  for (const id of open.keys()) if (!byId.has(id)) changes.push(`unknown item ${id}`);
  return { data: { ...data, items }, changes };
}

// Files a pull request may touch and still merge without a human code review.
// Docs, root Markdown and pictures under docs. Not the binding contracts, not CLAUDE.md or AGENTS.md (they steer the agents),
// not prompts/ (they change what the model does), not .github/ (they change the gates).
export function isDocsPath(path) {
  if (/^(CLAUDE|AGENTS)\.md$/.test(path)) return false;
  if (path.startsWith("docs/contracts/")) return false;
  if (path.startsWith("docs/")) return true;
  return /^[^/]+\.md$/.test(path);
}

export function isDocsOnly(files) {
  return files.length > 0 && files.every((f) => isDocsPath(f.filename || f));
}

// What the autopilot does with one open pull request. Pure: the caller does the API calls.
// pr: { draft, labels, mergeable }, files, verify: "success" | "failure" | "pending" | "missing".
export function decide({ pr, files, verify }) {
  const labels = (pr.labels || []).map((l) => l.name || l);
  if (pr.draft) return { action: "skip", reason: "draft" };
  if (labels.includes("hold")) return { action: "skip", reason: "labelled hold" };
  if (pr.mergeable === false) return { action: "conflict", reason: "conflicts with main" };
  if (pr.mergeable == null) return { action: "wait", reason: "GitHub is still checking for conflicts" };
  const docs = isDocsOnly(files);
  if (verify === "failure") return { action: "red", reason: "verify failed", docs };
  if (verify !== "success") return { action: "wait", reason: "verify has not passed yet", docs };
  if (!docs) return { action: "review", reason: "code change, needs a review", docs };
  return { action: "merge", reason: "docs only, verify green, no conflicts", docs };
}

const W = { todo: "Not started", doing: "In progress", done: "Done" };
const mrank = (i) => MOSCOW[i.moscow] ?? 4;
const esc = (s) => String(s).replace(/\|/g, "\\|").replace(/\n/g, " ");
const when = (iso) => new Date(iso).toISOString().replace("T", " ").slice(5, 16) + " UTC";

// The Markdown board. repo is "owner/name"; open is a list of { number, title, user, created_at, decision, items }.
export function renderMarkdown({ data, open = [], recent = [], repo, now = Date.now(), staleHours = 2 }) {
  const link = (n) => `[#${n}](https://github.com/${repo}/pull/${n})`;
  const by = (a, b) => mrank(a) - mrank(b) || a.n - b.n;
  const items = data.items;
  const unclaimed = items.filter((i) => i.status !== "done" && !i.owners.length).sort(by);
  const doing = items.filter((i) => i.status !== "done" && i.owners.length).sort(by);
  const done = items.filter((i) => i.status === "done").sort((a, b) => a.n - b.n);
  const row = (i) => `| ${i.n} | ${esc(i.title)} | ${i.moscow || "Not set"} | ${W[i.status]} | ${i.owners.join(", ") || "Open"} | ${(i.prs || []).map(link).join(", ")} |`;
  const head = "| # | Item | Priority | Status | Owners (max 2) | Pull requests |\n|---|---|---|---|---|---|";
  const stamp = new Date(now).toISOString().replace("T", " ").slice(0, 16) + " UTC";
  const L = [];
  L.push("# Progress board (PRD section 2.1)");
  L.push("");
  L.push(`Synced ${stamp} by the team board workflow (every 5 minutes and on every pull request event). Do not edit this file by hand; edit \`docs/product/ASSIGNMENTS.json\` or tag a pull request.`);
  L.push("");
  L.push(`${done.length} of ${items.length} items done, ${doing.length} in progress, ${unclaimed.length} open to claim, ${open.length} pull request${open.length === 1 ? "" : "s"} open.`);
  L.push("");
  L.push("## How to claim an item");
  L.push("");
  L.push("- Put `[item:12]` (the number) or `[item:analytics]` (the id) in your pull request title or body. An open tagged pull request makes you an owner and moves the item to In progress; a merged one marks it Done.");
  L.push("- Or say the number to Claude in the project (\"I'm taking 12\").");
  L.push("- Up to 2 owners per item. Pick a Must or Should first.");
  L.push("");
  L.push("## Open to claim");
  L.push("");
  L.push(unclaimed.length ? `${head}\n${unclaimed.map(row).join("\n")}` : "Nothing unclaimed.");
  L.push("");
  L.push("## Claimed (in progress or about to start)");
  L.push("");
  L.push(doing.length ? `${head}\n${doing.map(row).join("\n")}` : "Nothing claimed.");
  L.push("");
  L.push("## Open pull requests");
  L.push("");
  if (!open.length) L.push("None. Every pull request is merged or closed.");
  else {
    L.push("| PR | Title | Author | Opened | Items | State |\n|---|---|---|---|---|---|");
    for (const p of [...open].sort((a, b) => a.number - b.number)) {
      const stale = (now - Date.parse(p.created_at)) / 3600000 > staleHours ? " (stale)" : "";
      L.push(`| ${link(p.number)} | ${esc(p.title)} | ${p.user} | ${when(p.created_at)}${stale} | ${(p.items || []).join(", ")} | ${esc(p.decision ? p.decision.reason : "")} |`);
    }
  }
  L.push("");
  if (recent.length) {
    L.push(`## Merged in the last 24 hours${recent.length > 15 ? ` (latest 15 of ${recent.length})` : ""}`);
    L.push("");
    for (const p of recent.slice(0, 15)) L.push(`- ${link(p.number)} ${esc(p.title)} (${p.user})`);
    L.push("");
  }
  L.push("## Done");
  L.push("");
  L.push(done.length ? `${head}\n${done.map(row).join("\n")}` : "Nothing done yet.");
  L.push("");
  return L.join("\n");
}

// Replaces the one-line SNAP constant in PRD.html with the current assignments.
export function replaceSnap(html, data) {
  const re = /^const SNAP=.*;$/m;
  if (!re.test(html)) throw new Error("PRD.html has no `const SNAP=...;` line");
  return html.replace(re, () => `const SNAP=${JSON.stringify(data)};`);
}
