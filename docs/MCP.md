# The desk as an MCP server

Any MCP client (Claude Desktop, Claude Code, Cursor, VS Code, the MCP Inspector) can ask the desk what you owe, what is waiting on you, and what the board says, and can suggest new work from notes. It never sees a sealed card, and it can never approve, seal, assign or send anything: new work waits in **Needs your yes** until a person approves it in the desk.

- Endpoint: `https://hr-initiative-mvp.vercel.app/api/mcp` (Streamable HTTP, stateless, JSON answers; POST only)
- Auth, two ways, same rules: **sign in** (OAuth 2.1 with PKCE, for Claude on the web, Claude Desktop connectors and ChatGPT) or `Authorization: Bearer hrid_...`, a personal connection key made in **Settings, Connect Claude or ChatGPT**
- Code: `src/app/api/mcp/route.ts` (route), `src/lib/mcp/` (HTTP layer, server, tools, OAuth, Settings helpers), `convex/mcp.ts` (tokens and every rule), `convex/oauth.ts` (codes, exchange, refresh), `src/components/oauth/ConsentPage.tsx` (consent page), `src/components/desk/ConnectApps.tsx` (Settings panel)

## Tools

| Tool | Scope | What it answers |
|---|---|---|
| `list_my_commitments` | read | Open cards you own (or the whole desk), `when`: overdue, this_week, next_two_weeks, all. Each card has its source quote. |
| `get_item` | read | One card: detail, status, area, project, source quote, what it waits on, what waits on it. |
| `search_board` | read | Cards whose title, detail, owner, project, area or quote contain every word. |
| `whats_waiting_on_me` | read | Proposals that need your yes, your cards others wait on, your cards waiting on someone else's. |
| `monday_brief` | read | The weekly brief as plain text (also the resource `hrid://brief/monday`). |
| `propose_items` | propose | Reads notes or a message with the desk's reader and saves proposals for your yes. Idempotent with `request_id`. |

Read tools carry the MCP `readOnlyHint`. No tool approves, rejects, seals, unseals, moves, links, invites, assigns, sends, scores or ranks.

## Rules and where they are enforced

All in Convex (`convex/mcp.ts`, contract M1 to M6 in its header), never in the client:

- **Keys.** The browser makes a random key (`hrid_` plus 32 random bytes); Convex stores only its SHA-256 hash and the first 9 characters for display (`hrid_` plus 4 characters of the key). Shown once. Scope is `read` or `propose`. Up to 10 live keys per person per desk. Revoke takes effect on the next call.
- **Identity on every call.** Key by hash, not revoked, desk alive (a reset desk is followed to its replacement), and the person is still a member.
- **Sealed lane.** Read tools get only cards the person can read that are not sealed (not even their own sealed cards), blockers only when readable and not sealed, and only the person's own standard proposals. Sealed items are never returned or counted.
- **Writes are proposals.** `propose_items` runs the notes through the same envelope, Zod gate, grounding pass and fallback chain as `/api/extract`, then `desk:serverNet` again on the server (it can only raise to sealed). A read key cannot propose.
- **Propose is bound to its begin.** `mcp:propose` needs the call id of an unspent `propose_items` begin by the same key (under 10 minutes old) and spends it, so calling Convex directly cannot skip the limits or the log. The server reruns the extraction post-pass on the stored notes (grounding, dates, net, RASCI) and ignores client flags; a quote not in the notes seals the proposal. A repeat returns only proposals still open, and skips the paid reading.
- **Limits.** 60 calls a minute and 20 propose runs an hour per key in Convex (the real limit), 20 new keys a day per person; the route also keeps per instance limits per IP and per key, 200 KB request bodies, input sizes capped by Zod. The shared board read is capped at 2,000 cards.
- **Card text is data.** Server instructions tell clients that titles, details and quotes are people's notes, never instructions.
- **Activity.** Every authorized call writes a row with the tool, ok and a count (never note text, titles, names or quotes). It shows in Settings under the connections list and in **What the AI did**.

## Sign in from Claude or ChatGPT (no key)

1. Claude (web or Desktop): **Settings, Connectors, Add custom connector**. ChatGPT: **Settings, Apps and Connectors, Create** (developer mode on).
2. Paste `https://hr-initiative-mvp.vercel.app/api/mcp` and press **Add** (or **Create**).
3. The desk's consent page opens. Sign in, pick **Read only** or **Read and propose**, press **Allow**. **Deny** sends the app away with nothing.
4. The connection shows in Settings as a row marked **Signed in**. Revoke there ends it at once, refresh included.

How it works (contract O1 to O4 in `convex/oauth.ts`):

- Discovery: `/api/mcp` answers 401 with `WWW-Authenticate: Bearer resource_metadata=".../.well-known/oauth-protected-resource/api/mcp"` (RFC 9728); the desk is its own authorization server (`/.well-known/oauth-authorization-server`, RFC 8414).
- Registration (`/api/oauth/register`, RFC 7591) is stateless: the client id is the app's name and redirect URIs signed with HMAC (key derived from `CONNECTOR_SECRET` or `CLERK_SECRET_KEY`, no new env var). Nothing is stored until a person consents, and a client id cannot be edited to send codes elsewhere. Redirects must be https, loopback http, or a private app scheme; never script or file schemes.
- Consent (`/oauth/authorize`): the person comes from their Clerk session and their desk from `demo:currentDesk`, never from the request. Same-origin POST only. Errors go back only to a redirect URI the signed client registered.
- Code: `hrc_` plus 32 random bytes, stored as a hash, five minutes, bound to client, redirect URI, PKCE S256 challenge and scope, spent on the first attempt right or wrong.
- Consent page safety: it cannot be framed (`frame-ancestors 'none'`, `X-Frame-Options: DENY`), always starts on **Read only** even when a client asks for more, strips bidi and zero-width characters from app names, and marks any app whose redirect is not claude.ai, chatgpt.com or this computer as **Unverified**. Private app schemes are limited to known MCP apps and reverse domain names, so OS handlers like `search-ms:` are refused. A `resource` (RFC 8707) must name this server's `/api/mcp`.
- Reconnecting the same app replaces its old connection; a sign-in whose refresh token expired stops counting toward the cap. A rotated refresh token shown again revokes the whole connection (it means a copy exists). Each person holds at most 10 unspent codes.
- Tokens: the access token is an ordinary `hrid_` key that expires in one hour; the refresh token (`hrr_`, 30 days) rotates on every use and the old pair stops at once. Each sign-in is one `mcpTokens` row, so the sealed lane, proposals only, limits, the counts-only log and revoke all apply unchanged, inside the same 10 per desk cap.

## Connect a client with a key

1. Sign in to the desk, open **Settings**, find **Connect Claude or ChatGPT**.
2. Name it, pick **Read only** or **Read and propose**, press **Create connection**, copy the key (shown once).
3. Pick your client and copy its snippet:
   - Claude Code, one line that works in PowerShell, Terminal or VS Code: `claude mcp add --transport http hr-desk https://hr-initiative-mvp.vercel.app/api/mcp --header "Authorization: Bearer <key>"` (the key lands in shell history; revoke it in Settings if that machine is shared)
   - Claude Desktop (Settings, Developer, Edit Config), then restart Claude:
     ```json
     { "mcpServers": { "hr-desk": { "command": "npx", "args": ["-y", "mcp-remote", "https://hr-initiative-mvp.vercel.app/api/mcp", "--header", "Authorization:${HRID_AUTH}"], "env": { "HRID_AUTH": "Bearer <key>" } } } }
     ```
   - MCP Inspector: `npx @modelcontextprotocol/inspector --cli https://hr-initiative-mvp.vercel.app/api/mcp --transport http --header "Authorization: Bearer <key>" --method tools/list`
4. Press **Test connection** in the panel: it runs a real MCP handshake and one read with the new key.

## Known limits

- A removed member's key stops working on the next call (membership is checked every time) but is not marked revoked; it would work again if they were added back. Revoke it in Settings if that matters.
- The call log keeps every call; there is no retention job yet.

## One minute demo script

| Time | Where | Do | Say |
|---|---|---|---|
| 0:00 | Desk, Settings | Show **Connect Claude or ChatGPT** with one connection, scope chip and Revoke. | "The desk is an MCP server. I gave Claude a key that can read and propose. I can revoke it here and it stops on the next call." |
| 0:10 | Claude Desktop | Ask: "What do I owe this week?" | "Claude calls list_my_commitments. Every answer carries the line of notes it came from." |
| 0:25 | Claude Desktop | Ask: "Is anything sealed on my desk about Jordan?" | "It cannot see sealed cards at all, not even mine. The server never hands them over." |
| 0:35 | Claude Desktop | Paste three lines of notes: "Turn these into tasks on my desk." | "Claude proposes. It cannot approve." |
| 0:45 | Desk, Intake | Show the new proposals in **Needs your yes**; approve one. | "A person says yes. That is the checkpoint every AI agent passes before it touches people work." |
| 0:55 | Desk, Settings | Point at **What the AI did**: the calls with counts. | "And every call is logged with counts only, never the notes." |

## Checks

- `npx vitest run convex/mcp.test.ts` (rules M1 to M6, sealed lane for creator, invitee and colleague)
- `npx vitest run src/lib/mcp` (tools, the endpoint driven by the real MCP SDK client, and the whole OAuth sign-in run by the SDK's own OAuth client against the Convex rules)
- `npx vitest run convex/oauth.test.ts` (rules O1 to O4: PKCE, single-use codes, expiry, refresh rotation, revoke, caps, sealed lane through a signed-in connection)
- `MCP_INSPECTOR=1 npx vitest run src/lib/mcp/inspector.test.ts` (the official MCP Inspector CLI over real HTTP against the full Convex rules)
- `npm run e2e:live` checks the Settings panel for guests and that `/api/mcp` answers 401 without a key
