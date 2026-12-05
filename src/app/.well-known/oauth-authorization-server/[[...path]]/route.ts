// RFC 8414: the desk's OAuth endpoints for MCP clients (Claude on the web, ChatGPT). docs/MCP.md.
import { authorizationServer, preflight } from "@/lib/mcp/oauthHttp";

export async function GET(req: Request) { return authorizationServer(req); }
export async function OPTIONS() { return preflight(); }
