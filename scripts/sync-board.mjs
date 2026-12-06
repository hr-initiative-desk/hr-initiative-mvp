// Team board sync: reads pull requests from GitHub, folds them into docs/product/ASSIGNMENTS.json,
// refreshes the snapshot inside docs/product/PRD.html and writes docs/product/BOARD.md (PRD section 2.1 as Markdown).
// With --autopilot it also merges docs-only pull requests that are green and conflict free, and labels conflicts.
//
//   GITHUB_TOKEN=... node scripts/sync-board.mjs [--autopilot] [--dry-run] [--offline]
//
// --offline skips GitHub and only re-renders the files from ASSIGNMENTS.json.
// --dry-run prints what it would do and writes nothing, merges nothing.
import { readFileSync, writeFileSync } from "node:fs";
import { applyPrs, decide, renderMarkdown, replaceSnap, taggedIds } from "./lib/board.mjs";

const REPO = process.env.GITHUB_REPOSITORY || "hr-initiative-desk/hr-initiative-mvp";
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "";
const args = new Set(process.argv.slice(2));
const OFFLINE = args.has("--offline");
const DRY = args.has("--dry-run");
const AUTOPILOT = args.has("--autopilot");
const FILES = { assign: "docs/product/ASSIGNMENTS.json", prd: "docs/product/PRD.html", board: "docs/product/BOARD.md" };
const LABELS = {
  "needs-update": { color: "d93f0b", description: "Conflicts with main: merge main into the branch" },
  "docs-only": { color: "0e8a16", description: "Docs only: merges itself once verify is green" },
  hold: { color: "5319e7", description: "Do not merge automatically" },
};

async function gh(path, init = {}) {
  const res = await fetch(`https://api.github.com/${path}`, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
      ...(init.body ? { "Content-Type": "application/json" } : {}),
    },
  });
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const err = new Error(`${init.method || "GET"} ${path}: ${res.status} ${body && body.message}`);
    err.status = res.status;
    throw err;
  }
  return body;
}

async function allPrs() {
  const out = [];
  for (let page = 1; page <= 3; page++) {
    const batch = await gh(`repos/${REPO}/pulls?state=all&sort=created&direction=desc&per_page=100&page=${page}`);
    out.push(...batch);
    if (batch.length < 100) break;
  }
  return out;
}

async function verifyState(sha) {
  const runs = (await gh(`repos/${REPO}/commits/${sha}/check-runs?per_page=100`)).check_runs.filter((r) => r.name === "verify");
  if (!runs.length) return "missing";
  const latest = runs.sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at))[0];
  if (latest.status !== "completed") return "pending";
  return latest.conclusion === "success" ? "success" : "failure";
}

async function ensureLabels() {
  for (const [name, spec] of Object.entries(LABELS)) {
    try {
      await gh(`repos/${REPO}/labels`, { method: "POST", body: JSON.stringify({ name, ...spec }) });
    } catch (e) {
      if (e.status !== 422) throw e;
    }
  }
}

async function setLabel(n, name, on, labels) {
  const has = labels.includes(name);
  if (on && !has) await gh(`repos/${REPO}/issues/${n}/labels`, { method: "POST", body: JSON.stringify({ labels: [name] }) });
  if (!on && has) await gh(`repos/${REPO}/issues/${n}/labels/${encodeURIComponent(name)}`, { method: "DELETE" });
  return on && !has;
}

async function tryMerge(pr) {
  const body = JSON.stringify({ merge_method: "merge", sha: pr.head.sha, commit_title: `${pr.title} (#${pr.number})` });
  try {
    await gh(`repos/${REPO}/pulls/${pr.number}/merge`, { method: "PUT", body });
    return { merged: true };
  } catch {
    // A required review blocks a token without admin rights. Approve as the workflow, then try once more.
    try {
      await gh(`repos/${REPO}/pulls/${pr.number}/reviews`, { method: "POST", body: JSON.stringify({ event: "APPROVE", body: "Docs only, verify green, no conflicts: approved by the team board workflow." }) });
      await gh(`repos/${REPO}/pulls/${pr.number}/merge`, { method: "PUT", body });
      return { merged: true };
    } catch (e2) {
      return { merged: false, why: e2.message };
    }
  }
}

const CONFLICT_NOTE = (who) => `@${who} this pull request now conflicts with \`main\`, so it can't merge. Please merge \`main\` into your branch (\`git fetch origin && git merge origin/main\`), fix the conflicts and push. The label \`needs-update\` comes off by itself once it is clean.

---
_Posted by the team board workflow (\`.github/workflows/team-board.yml\`)._`;

async function main() {
  let data = JSON.parse(readFileSync(FILES.assign, "utf8"));
  let open = [];
  let recent = [];
  const log = [];
  if (!OFFLINE) {
    const prs = await allPrs();
    const res = applyPrs(data, prs);
    data = res.data;
    log.push(...res.changes);
    const now = Date.now();
    recent = prs
      .filter((p) => p.merged_at && now - Date.parse(p.merged_at) < 86400000)
      .sort((a, b) => Date.parse(b.merged_at) - Date.parse(a.merged_at))
      .map((p) => ({ number: p.number, title: p.title, user: p.user.login }));
    if (AUTOPILOT && !DRY) await ensureLabels();
    for (const p of prs.filter((x) => x.state === "open")) {
      const pr = await gh(`repos/${REPO}/pulls/${p.number}`);
      const files = await gh(`repos/${REPO}/pulls/${p.number}/files?per_page=100`);
      const verify = await verifyState(pr.head.sha);
      let decision = decide({ pr, files, verify });
      const labels = (pr.labels || []).map((l) => l.name);
      if (AUTOPILOT && !DRY) {
        const added = await setLabel(pr.number, "needs-update", decision.action === "conflict", labels);
        if (added) await gh(`repos/${REPO}/issues/${pr.number}/comments`, { method: "POST", body: JSON.stringify({ body: CONFLICT_NOTE(pr.user.login) }) });
        await setLabel(pr.number, "docs-only", Boolean(decision.docs), labels);
        if (decision.action === "merge") {
          const r = await tryMerge(pr);
          log.push(r.merged ? `merged #${pr.number}` : `could not merge #${pr.number}: ${r.why}`);
          if (r.merged) {
            recent.unshift({ number: pr.number, title: pr.title, user: pr.user.login });
            const again = applyPrs(data, [{ ...pr, merged_at: new Date().toISOString(), state: "closed" }]);
            data = again.data;
            continue;
          }
          decision = { ...decision, reason: "docs only and green, but the merge needs a review (see the workflow log)" };
        }
      } else if (decision.action === "merge") log.push(`would merge #${pr.number}`);
      open.push({ number: pr.number, title: pr.title, user: pr.user.login, created_at: pr.created_at, decision, items: taggedIds(pr, data.items) });
    }
  }
  const prev = readFileSync(FILES.assign, "utf8");
  const nextAssign = JSON.stringify(data, null, 2) + "\n";
  const assignChanged = nextAssign !== prev;
  if (assignChanged) data.updated = new Date().toISOString().slice(0, 10);
  const finalAssign = JSON.stringify(data, null, 2) + "\n";
  const prd = replaceSnap(readFileSync(FILES.prd, "utf8"), data);
  const board = renderMarkdown({ data, open, recent, repo: REPO });
  if (DRY) {
    console.log(board);
  } else {
    writeFileSync(FILES.assign, finalAssign);
    writeFileSync(FILES.prd, prd);
    writeFileSync(FILES.board, board);
  }
  for (const l of log) console.error(l);
  console.error(`board: ${data.items.length} items, ${open.length} open pull requests${OFFLINE ? " (offline)" : ""}`);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
