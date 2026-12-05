// Words the desk's MCP server sends back to connected apps (src/lib/mcp). Plain, short, no dashes.
export const mcp = {
  fail: {
    unauthorized: "This connection is no longer valid. Create a new one in the desk under Settings, Connect Claude or ChatGPT.",
    read_only: "This connection is read only. To let it suggest new work, create a connection with the Propose scope in Settings.",
    rate_limited: "Too many requests from this connection. Wait a minute and try again.",
    invalid: "The desk could not use that text. Try shorter notes, or paste them into the desk directly.",
    error: "The desk could not answer just now. Try again in a moment.",
  } as Record<string, string>,
  sealedNote: "Sealed cards (pay, health, leave, discipline, investigations and anything about one named employee) are never shared with connected apps; open the desk to see them.",
  proposed: (n: number, url: string) => `${n} ${n === 1 ? "proposal now waits" : "proposals now wait"} for a yes in the desk at ${url}. Nothing is on the board until a person approves.`,
  proposedNone: (url: string) => `No shared proposals came from that text. Anything sensitive waits privately in the desk at ${url}.`,
  repeated: "(Already received; no duplicates made.)",
  dryRun: (shared: number, sealed: number) => `Dry run, nothing saved. ${shared} ${shared === 1 ? "proposal would be shared" : "proposals would be shared"} in the desk${sealed ? `, and ${sealed} would be sealed` : ""}:`,
  dryRunSealed: (n: number, cats: string[]) => `${n} ${n === 1 ? "item would be sealed" : "items would be sealed"} (${cats.join(", ") || "sensitive"}). Sealed text is never shown to connected apps.`,
  dryRunNothing: "Nothing was saved. If the person wants these proposed, they can ask you to run propose_items again without dry_run.",
  http: {
    tooMany: "Too many requests",
    noToken: "Missing or malformed token. Create one in the desk: Settings, Connect Claude or ChatGPT.",
    notConfigured: "The desk is not configured on this server.",
    badToken: "This token is not valid or was revoked.",
    unavailable: "The desk could not check this token just now. Try again in a moment.",
    tooLarge: "Request too large",
    usePost: "Use POST",
  },
} as const;
