import "server-only";
// The desk as an MCP client: one short session per sync over Streamable HTTP, authorized with the person's own token.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { toolText, type Call } from "./registry";

export const TOOL_TIMEOUT_MS = 20_000;


export class NeedsReconnect extends Error { constructor() { super("reconnect"); } }

export async function withMcp<T>(url: string, token: string, run: (call: Call) => Promise<T>): Promise<T> {
  const transport = new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { Authorization: `Bearer ${token}` } } });
  const client = new Client({ name: "hr-initiative-desk", version: "1.0.0" });
  try {
    await client.connect(transport);
  } catch (e) {
    if (/401|403|unauthori[sz]ed|invalid_token/i.test(String(e))) throw new NeedsReconnect();
    throw e;
  }
  const call: Call = async (name, args) => {
    // A short leash per tool, so one slow source can never hold the whole sync past the function's time limit.
    const res = await client.callTool({ name, arguments: args }, undefined, { timeout: TOOL_TIMEOUT_MS }).catch((e: unknown) => {
      if (/401|unauthori[sz]ed|invalid_token/i.test(String(e))) throw new NeedsReconnect();
      console.warn(`[connectors] ${name} failed: ${String(e).slice(0, 300)}`);
      throw e;
    });
    const text = toolText(res);
    if (res.isError) {
      console.warn(`[connectors] ${name} tool error: ${text.slice(0, 300)}`);
      throw new Error(`tool_error:${name}:${text.slice(0, 200)}`);
    }
    return text;
  };
  try { return await run(call); } finally { await client.close().catch(() => {}); }
}
