// Opt-in end-to-end check with a real outside MCP client: MCP_INSPECTOR=1 npx vitest run src/lib/mcp/inspector.test.ts
// Serves handle() over real HTTP on localhost with convex/mcp.ts running in convex-test's mock backend (full token, sealing and
// limit rules), then drives it with the official MCP Inspector CLI (npx @modelcontextprotocol/inspector --cli).
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createServer, type Server } from "node:http";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { convexTest } from "convex-test";
import { makeFunctionReference } from "convex/server";
import schema from "../../../convex/schema";
import { createConvexRepo, type Transport } from "@/lib/data/convex";
import { world, OWNER, COLLEAGUE, INVITEE } from "@/lib/data/contract";
import { readWithFallback } from "@/lib/ai/chain";
import { localProvider } from "@/lib/ai/local";
import { handle, type Deps } from "./http";
import type { Backend } from "./server";

const run = promisify(execFile);
const modules = import.meta.glob(["../../../convex/**/*.ts", "../../../convex/_generated/*.js", "!../../../convex/**/*.test.ts"]);
const TOKEN = `hrid_${"Q".repeat(43)}`;
const RO = `hrid_${"R".repeat(43)}`;

describe.skipIf(!process.env.MCP_INSPECTOR)("MCP Inspector against the desk", () => {
  let http: Server; let url = ""; let sealedTitle = "";
  beforeAll(async () => {
    const t = convexTest(schema, modules);
    const as = (a: string | null) => (a ? t.withIdentity({ subject: a, name: a === OWNER ? "Priya" : a }) : t);
    const tr: Transport = { query: (a, n, x) => as(a).query(makeFunctionReference<"query">(n), x), mutation: (a, n, x) => as(a).mutation(makeFunctionReference<"mutation">(n), x) };
    await t.run(async (ctx) => { for (const s of [OWNER, COLLEAGUE, INVITEE]) await ctx.db.insert("users", { subject: s, name: s === OWNER ? "Priya" : s }); });
    const w = await world(createConvexRepo(tr));
    sealedTitle = w.sealed.title;
    await tr.mutation(OWNER, "mcp:createToken", { workspaceId: w.ws.id, label: "Inspector", scope: "propose", token: TOKEN });
    await tr.mutation(COLLEAGUE, "mcp:createToken", { workspaceId: w.ws.id, label: "Inspector RO", scope: "read", token: RO });
    const backend = (token: string): Backend => ({
      check: () => t.query(makeFunctionReference<"query">("mcp:check"), { token }) as Promise<boolean>,
      begin: (tool, clientKey) => t.mutation(makeFunctionReference<"mutation">("mcp:begin"), clientKey === undefined ? { token, tool } : { token, tool, clientKey }) as never,
      propose: (a) => t.mutation(makeFunctionReference<"mutation">("mcp:propose"), { token, ...a }) as never,
      preview: (a) => t.mutation(makeFunctionReference<"mutation">("mcp:preview"), { token, ...a }) as never,
      finish: async (callId, ok, count) => { await t.mutation(makeFunctionReference<"mutation">("mcp:finish"), { token, callId, ok, count }); },
      extract: (input) => readWithFallback(input, [{ name: "local", provider: localProvider }], ""),
    });
    const deps: Deps = { caller: (token) => ({ token, convexUrl: "local" }), backend: (c) => backend(c.token), deskUrl: () => "https://desk.test", workflows: async () => (await import("node:fs")).readFileSync("prompts/mcp-workflows.md", "utf8") };
    http = createServer(async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      const r = await handle(new Request(`http://127.0.0.1${req.url}`, { method: req.method, headers: req.headers as Record<string, string>, body: req.method === "POST" ? Buffer.concat(chunks) : undefined }), deps);
      res.writeHead(r.status, Object.fromEntries(r.headers));
      res.end(Buffer.from(await r.arrayBuffer()));
    });
    await new Promise<void>((ok) => http.listen(0, "127.0.0.1", ok));
    url = `http://127.0.0.1:${(http.address() as { port: number }).port}/api/mcp`;
  }, 60_000);
  afterAll(() => { http?.close(); });

  const cli = async (token: string, ...args: string[]) => {
    const { stdout } = await run("npx", ["-y", "@modelcontextprotocol/inspector@latest", "--cli", url, "--transport", "http", "--header", `Authorization: Bearer ${token}`, ...args], { timeout: 90_000 });
    return stdout;
  };

  it("lists tools, answers with quotes, never shows the sealed card, proposes without approving", async () => {
    const tools = JSON.parse(await cli(TOKEN, "--method", "tools/list")) as { tools: { name: string }[] };
    expect(tools.tools.map((x) => x.name).sort()).toEqual(["get_item", "list_my_commitments", "monday_brief", "propose_items", "search_board", "whats_waiting_on_me"]);
    const owe = await cli(TOKEN, "--method", "tools/call", "--tool-name", "list_my_commitments", "--tool-arg", "when=all", "whose=desk");
    expect(owe).toContain("Send benefits guide to managers");
    expect(owe).toContain("Priya will send the benefits guide");
    expect(owe).not.toContain(sealedTitle);
    const brief = await cli(TOKEN, "--method", "resources/read", "--uri", "hrid://brief/monday");
    expect(brief).not.toContain(sealedTitle);
    await expect(cli(RO, "--method", "tools/call", "--tool-name", "propose_items", "--tool-arg", "notes=Dana will book the trainer by Friday.")).rejects.toThrow(/isError/);
    const made = await cli(TOKEN, "--method", "tools/call", "--tool-name", "propose_items", "--tool-arg", "notes=Dana will book the trainer by Friday.", "meeting_date=2026-12-07");
    expect(made).toMatch(/waits? for a yes/);
    // Dry run: shows what would be shared and sealed, saves nothing.
    const dry = await cli(TOKEN, "--method", "tools/call", "--tool-name", "propose_items", "--tool-arg", "notes=Sam's medical leave starts Monday. Priya will order badges by Friday.", "dry_run=true", "meeting_date=2026-12-07");
    expect(dry).toContain("Dry run, nothing saved");
    expect(dry).not.toContain("Sam");
    const prompts = JSON.parse(await cli(TOKEN, "--method", "prompts/list")) as { prompts: { name: string }[] };
    expect(prompts.prompts.map((p) => p.name)).toContain("monday_email");
    const got = await cli(TOKEN, "--method", "prompts/get", "--prompt-name", "project_status", "--prompt-args", "project=Open enrollment");
    expect(got).toContain("Open enrollment");
    expect(got).toContain("Never rate, rank or compare people");
    const wait = await cli(TOKEN, "--method", "tools/call", "--tool-name", "whats_waiting_on_me");
    expect(wait).toMatch(/Needs your yes: [1-9]/);
    console.log(owe.slice(0, 900), "\n---\n", made.slice(0, 600), "\n---\n", wait.slice(0, 500));
  }, 300_000);

  it("refuses a bad token at the HTTP layer", async () => {
    await expect(cli(`hrid_${"X".repeat(43)}`, "--method", "tools/list")).rejects.toThrow();
  }, 120_000);
});
