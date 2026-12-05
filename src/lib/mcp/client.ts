// The "Test connection" button: a real MCP handshake against /api/mcp with the new key, then one read tool. Plain fetch, JSON answers.
export type TestResult = { ok: true; tools: number; cards: number } | { ok: false };

export async function testConnection(url: string, token: string, today: string, f: typeof fetch = fetch): Promise<TestResult> {
  const call = async (id: number, method: string, params: unknown) => {
    const res = await f(url, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${token}`, "mcp-protocol-version": "2025-06-18" }, body: JSON.stringify({ jsonrpc: "2.0", id, method, params }) });
    if (!res.ok) throw new Error(String(res.status));
    const body = await res.json() as { result?: unknown; error?: unknown };
    if (body.error || !body.result) throw new Error("rpc");
    return body.result as Record<string, unknown>;
  };
  try {
    await call(1, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "hrid-settings-test", version: "1" } });
    const list = await call(2, "tools/list", {});
    const run = await call(3, "tools/call", { name: "list_my_commitments", arguments: { when: "this_week", today } });
    if (run.isError) return { ok: false };
    const cards = ((run.structuredContent as { cards?: unknown[] } | undefined)?.cards ?? []).length;
    return { ok: true, tools: Array.isArray(list.tools) ? list.tools.length : 0, cards };
  } catch { return { ok: false }; }
}

/** A new key: hrid_ plus 32 random bytes in url-safe base64 (43 characters). Made in the browser; only its hash is stored. */
export function newToken(): string {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return `hrid_${btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;
}

export function snippets(url: string, token: string) {
  return {
    claudeCode: `export HRID_TOKEN=${token}\nclaude mcp add --transport http hr-desk ${url} --header "Authorization: Bearer $HRID_TOKEN"`,
    claudeDesktop: JSON.stringify({ mcpServers: { "hr-desk": { command: "npx", args: ["-y", "mcp-remote", url, "--header", "Authorization:${HRID_AUTH}"], env: { HRID_AUTH: `Bearer ${token}` } } } }, null, 2),
    other: `URL: ${url}\nHeader: Authorization: Bearer ${token}`,
  };
}
