// RFC 7591 dynamic client registration, stateless: the client id is signed, nothing is stored. src/lib/mcp/oauth.ts.
import { preflight, register } from "@/lib/mcp/oauthHttp";

export async function POST(req: Request) { return register(req); }
export async function OPTIONS() { return preflight(); }
