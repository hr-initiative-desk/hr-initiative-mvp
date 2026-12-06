// Posts the Markdown progress board to one GitHub issue, "Progress board (live)", so teammates can read it
// without opening the repo. Creates the issue the first time. Pin it once by hand on GitHub.
//   GITHUB_TOKEN=... node scripts/board-issue.mjs docs/product/BOARD.md
import { readFileSync } from "node:fs";

const REPO = process.env.GITHUB_REPOSITORY || "hr-initiative-desk/hr-initiative-mvp";
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "";
const LABEL = "progress-board";
const TITLE = "Progress board (live)";

async function gh(path, init = {}) {
  const res = await fetch(`https://api.github.com/${path}`, {
    ...init,
    headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}), ...(init.body ? { "Content-Type": "application/json" } : {}) },
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(new Error(`${init.method || "GET"} ${path}: ${res.status} ${body && body.message}`), { status: res.status });
  return body;
}

const md = readFileSync(process.argv[2] || "docs/product/BOARD.md", "utf8");
const body = `${md}\n---\n_Updated by the team board workflow (\`.github/workflows/team-board.yml\`). The same board is in [docs/product/BOARD.md](https://github.com/${REPO}/blob/main/docs/product/BOARD.md) and section 2.1 of the [PRD](https://github.com/${REPO}/blob/main/docs/product/PRD.html)._\n`;

try {
  await gh(`repos/${REPO}/labels`, { method: "POST", body: JSON.stringify({ name: LABEL, color: "1d76db", description: "The live progress board" }) });
} catch (e) {
  if (e.status !== 422) throw e;
}
const found = (await gh(`repos/${REPO}/issues?labels=${LABEL}&state=open&per_page=10`)).find((i) => i.title === TITLE && !i.pull_request);
if (found) {
  if (found.body !== body) await gh(`repos/${REPO}/issues/${found.number}`, { method: "PATCH", body: JSON.stringify({ body }) });
  console.log(`board issue #${found.number} ${found.body === body ? "unchanged" : "updated"}`);
} else {
  const made = await gh(`repos/${REPO}/issues`, { method: "POST", body: JSON.stringify({ title: TITLE, body, labels: [LABEL] }) });
  console.log(`board issue #${made.number} created`);
}
