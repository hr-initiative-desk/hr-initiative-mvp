// node --test scripts/lib/board.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyPrs, decide, isDocsPath, renderMarkdown, replaceSnap, taggedIds } from "./board.mjs";

const data = () => ({
  updated: "2026-12-05",
  items: [
    { n: 1, id: "deck", title: "Deck", size: "S", status: "todo", owners: [], moscow: "Must" },
    { n: 2, id: "walk", title: "Walk", size: "S", status: "todo", owners: ["a", "b"], moscow: "Should" },
    { n: 3, id: "old", title: "Old", size: "S", status: "done", owners: [], prs: [9], moscow: "Could" },
  ],
});
const pr = (number, extra) => ({ number, title: "", body: "", state: "open", merged_at: null, user: { login: "ricky" }, ...extra });

test("tags by number or id, ignores unknown ids", () => {
  const items = data().items;
  assert.deepEqual(taggedIds(pr(1, { title: "x [item:1]", body: "[item:WALK] [item:nope]" }), items).sort(), ["deck", "walk"]);
});

test("an open tagged PR claims the item and names its author", () => {
  const { data: d, changes } = applyPrs(data(), [pr(10, { title: "[item:1]" })]);
  const it = d.items[0];
  assert.equal(it.status, "doing");
  assert.deepEqual(it.owners, ["ricky"]);
  assert.deepEqual(it.prs, [10]);
  assert.equal(changes.length, 1);
});

test("a merged tagged PR marks done; an open one beside it keeps it in progress", () => {
  const merged = pr(10, { title: "[item:1]", state: "closed", merged_at: "2026-12-06T00:00:00Z" });
  assert.equal(applyPrs(data(), [merged]).data.items[0].status, "done");
  assert.equal(applyPrs(data(), [merged, pr(11, { body: "[item:deck]" })]).data.items[0].status, "doing");
});

test("closed unmerged PRs are ignored, owners stay at 2, done never moves back", () => {
  const d = applyPrs(data(), [
    pr(12, { title: "[item:1]", state: "closed" }),
    pr(13, { title: "[item:2]" }),
    pr(14, { title: "[item:3]" }),
  ]).data;
  assert.equal(d.items[0].status, "todo");
  assert.deepEqual(d.items[1].owners, ["a", "b"]);
  assert.equal(d.items[2].status, "done");
});

test("bots never become owners", () => {
  const d = applyPrs(data(), [pr(15, { title: "[item:1]", user: { login: "github-actions[bot]" } })]).data;
  assert.deepEqual(d.items[0].owners, []);
});

test("no change, no change list", () => {
  assert.deepEqual(applyPrs(data(), []).changes, []);
});

test("docs paths: docs and root Markdown yes; contracts, agent files, prompts, code and workflows no", () => {
  for (const p of ["docs/SUBMISSION.md", "docs/deck/x.pdf", "README.md", "CONTRIBUTING.md"]) assert.ok(isDocsPath(p), p);
  for (const p of ["docs/contracts/sealed.md", "CLAUDE.md", "AGENTS.md", "prompts/extract.md", "src/a.ts", ".github/workflows/x.yml", "scripts/x.mjs"]) assert.ok(!isDocsPath(p), p);
});

test("decide: merges only docs-only, green, conflict-free, non-draft, unheld PRs", () => {
  const docs = [{ filename: "docs/a.md" }];
  const code = [{ filename: "src/a.ts" }];
  const ok = { draft: false, labels: [], mergeable: true };
  assert.equal(decide({ pr: ok, files: docs, verify: "success" }).action, "merge");
  assert.equal(decide({ pr: ok, files: code, verify: "success" }).action, "review");
  assert.equal(decide({ pr: ok, files: docs, verify: "failure" }).action, "red");
  assert.equal(decide({ pr: ok, files: docs, verify: "pending" }).action, "wait");
  assert.equal(decide({ pr: { ...ok, mergeable: false }, files: docs, verify: "success" }).action, "conflict");
  assert.equal(decide({ pr: { ...ok, mergeable: null }, files: docs, verify: "success" }).action, "wait");
  assert.equal(decide({ pr: { ...ok, draft: true }, files: docs, verify: "success" }).action, "skip");
  assert.equal(decide({ pr: { ...ok, labels: [{ name: "hold" }] }, files: docs, verify: "success" }).action, "skip");
  assert.equal(decide({ pr: ok, files: [...docs, ...code], verify: "success" }).action, "review");
});

test("markdown lists open work by priority and flags stale PRs", () => {
  const md = renderMarkdown({
    data: data(),
    open: [{ number: 20, title: "a | b", user: "ricky", created_at: "2026-12-05T00:00:00Z", decision: { reason: "code change" }, items: ["deck"] }],
    repo: "o/r",
    now: Date.parse("2026-12-06T00:00:00Z"),
  });
  assert.match(md, /## Open to claim\n\n\| # .*\n\|---.*\n\| 1 \| Deck \| Must \| Not started \| Open \|/);
  assert.match(md, /## Claimed \(in progress or about to start\)\n\n[\s\S]*?\| 2 \| Walk /);
  assert.match(md, /\[#20\]\(https:\/\/github.com\/o\/r\/pull\/20\) \| a \\\| b \| ricky \| 12-05 00:00 UTC \(stale\)/);
  assert.match(md, /1 of 3 items done/);
  assert.doesNotMatch(md, /[–—]/);
});

test("replaceSnap swaps only the SNAP line", () => {
  const html = "a\nconst SNAP={\"x\":1};\nb";
  assert.equal(replaceSnap(html, { y: 2 }), 'a\nconst SNAP={"y":2};\nb');
  assert.throws(() => replaceSnap("nothing", {}));
});

test("the merged list keeps the latest 15", () => {
  const recent = Array.from({ length: 20 }, (_, k) => ({ number: 100 - k, title: `t${k}`, user: "u" }));
  const md = renderMarkdown({ data: data(), recent, repo: "o/r" });
  assert.match(md, /## Merged in the last 24 hours \(latest 15 of 20\)/);
  assert.match(md, /#86\]/);
  assert.doesNotMatch(md, /#85\]/);
});
