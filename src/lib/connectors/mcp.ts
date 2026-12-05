import "server-only";
// The desk as an MCP client: one short session per sync over Streamable HTTP, authorized with the person's own token.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { Call } from "./registry";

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
    const res = await client.callTool({ name, arguments: args }).catch((e: unknown) => {
      if (/401|unauthori[sz]ed|invalid_token/i.test(String(e))) throw new NeedsReconnect();
      throw e;
    });
    const text = (res.content as { type: string; text?: string }[] | undefined)?.filter((c) => c.type === "text").map((c) => c.text ?? "").join("\n") ?? "";
    if (res.isError) throw new Error(`tool_error:${name}:${text.slice(0, 200)}`);
    return text;
  };
  try { return await run(call); } finally { await client.close().catch(() => {}); }
}
