// For the consent page: the asking app's name and where the answer goes, after checking its signed client id.
import { describeClient } from "@/lib/mcp/oauthHttp";

export async function GET(req: Request) { return describeClient(req); }
