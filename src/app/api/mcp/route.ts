// /api/mcp: the desk as a remote MCP server (Streamable HTTP, stateless, JSON answers). Docs: docs/MCP.md.
// Auth is a personal access token made in Settings (Authorization: Bearer hrid_...). This route only carries the token: Convex
// (convex/mcp.ts) checks it on every call, enforces the sealed lane, the scope and the rate limits, and logs counts only.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { CONVEX_URL } from "@/lib/config";
import { deskUrl, handle, json, type Deps } from "@/lib/mcp/http";
import { convexBackend } from "@/lib/mcp/convexBackend";
import { mcp as m } from "@/ui/copy/mcp";

export const maxDuration = 300;

let workflowsText: Promise<string> | null = null;
const deps: Deps = {
  caller: (token) => (CONVEX_URL ? { token, convexUrl: CONVEX_URL } : null),
  backend: (c) => convexBackend(c, () => readFile(path.join(process.cwd(), "prompts/extract.md"), "utf8")),
  deskUrl,
  // Read once per server instance; a failed read is retried on the next call.
  workflows: () => (workflowsText ??= readFile(path.join(process.cwd(), "prompts/mcp-workflows.md"), "utf8").catch((e) => { workflowsText = null; throw e; })),
};

export async function POST(req: Request) { return handle(req, deps); }
// Stateless server: no standalone SSE stream and no sessions to end.
export async function GET() { return json(405, { error: m.http.usePost }, { allow: "POST" }); }
export async function DELETE() { return json(405, { error: m.http.usePost }, { allow: "POST" }); }
