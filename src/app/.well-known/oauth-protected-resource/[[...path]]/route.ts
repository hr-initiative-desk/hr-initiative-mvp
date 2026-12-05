// RFC 9728: tells MCP clients that /api/mcp signs in through this desk's OAuth server. docs/MCP.md.
import { preflight, protectedResource } from "@/lib/mcp/oauthHttp";

export async function GET(req: Request) { return protectedResource(req); }
export async function OPTIONS() { return preflight(); }
