// R-Tier 1. The desk's MCP server: tool and resource definitions over a Backend (Convex in production, a fake in tests).
// Every tool call opens with backend.begin, which checks the token on the server, charges the rate limits and hands back the
// shared board (never a sealed item). The only write is propose_items, which lands proposals in "Needs your yes" for a person.
// No tool approves, rejects, seals, unseals, moves, assigns, invites or sends anything, and none scores or ranks a person.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import type { ExtractResult } from "@/lib/ai/extract";
import { commitments, itemView, line, mondayBrief, search, waitingOnMe, type OpenProposal, type SharedItem } from "./tools";

export const TOOL_NAMES = ["list_my_commitments", "get_item", "search_board", "whats_waiting_on_me", "propose_items", "monday_brief"] as const;
export type ToolName = (typeof TOOL_NAMES)[number];
export type BeginOk = { ok: true; callId: string; me: string | null; desk: string; scope: "read" | "propose"; items: SharedItem[]; proposals: OpenProposal[]; people: string[] };
export type BeginFail = { ok: false; code: "unauthorized" | "read_only" | "rate_limited" };
export type ProposeArgs = { title: string; notes: string; meetingDate: string | null; clientKey: string; proposals: unknown[] };
export type ProposeOut = { ok: true; proposals: OpenProposal[]; repeated: boolean } | { ok: false; code: string };

export type Backend = {
  /** Is the token live? (convex/mcp:check) Used for the 401 before any tool runs. */
  check(): Promise<boolean>;
  begin(tool: ToolName): Promise<BeginOk | BeginFail>;
  propose(a: ProposeArgs): Promise<ProposeOut>;
  finish(callId: string, ok: boolean, count: number): Promise<void>;
  /** Reads notes into proposals (envelope, Zod gate, grounding pass and sensitivity net inside). */
  extract(input: { notes: string; meetingDate: string | null; knownPeople: string[] }): Promise<ExtractResult>;
};

export type ServerOptions = { now?: () => Date; deskUrl: string };

const FAIL_TEXT: Record<string, string> = {
  unauthorized: "This connection is no longer valid. Create a new one in the desk under Settings, Connect Claude or ChatGPT.",
  read_only: "This connection is read only. To let it suggest new work, create a connection with the Propose scope in Settings.",
  rate_limited: "Too many requests from this connection. Wait a minute and try again.",
  invalid: "The desk could not use that text. Try shorter notes, or paste them into the desk directly.",
  error: "The desk could not answer just now. Try again in a moment.",
};
const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const SEALED_NOTE = "Sealed cards (pay, health, leave, discipline, investigations and anything about one named employee) are never shared with connected apps; open the desk to see them.";

const text = (t: string, data?: Record<string, unknown>): CallToolResult => ({ content: [{ type: "text", text: t }], ...(data ? { structuredContent: data } : {}) });
const failed = (code: string): CallToolResult => ({ content: [{ type: "text", text: FAIL_TEXT[code] ?? FAIL_TEXT.error }], isError: true });
/** Local calendar day the caller gave (so "this week" follows their clock), else the server's day. */
const dayOf = (today: string | undefined, now: () => Date) => {
  if (!today) return now();
  const [y, m, d] = today.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
};

export function buildServer(backend: Backend, o: ServerOptions): McpServer {
  const now = o.now ?? (() => new Date());
  const server = new McpServer(
    { name: "hr-initiative-desk", version: "1.0.0" },
    { instructions: `HR Initiative Desk: the people team's accountable commitments from meetings. Read tools return only shared (unsealed) cards, each with the line of notes it came from; quote it when you answer. propose_items only suggests: a person approves every card in the desk at ${o.deskUrl}/intake. You cannot approve, reject, seal, assign or send anything. Never rate, rank or compare people.` },
  );

  /** One tool call: begin (auth, limits, board), run, then record ok and a count. Never note text. */
  async function run(tool: ToolName, fn: (b: BeginOk) => Promise<{ result: CallToolResult; count: number }>): Promise<CallToolResult> {
    let b: BeginOk | BeginFail;
    try { b = await backend.begin(tool); } catch { return failed("error"); }
    if (!b.ok) return failed(b.code);
    try {
      const { result, count } = await fn(b);
      await backend.finish(b.callId, !result.isError, count).catch(() => undefined);
      return result;
    } catch {
      await backend.finish(b.callId, false, 0).catch(() => undefined);
      return failed("error");
    }
  }

  const readOnly = { readOnlyHint: true, destructiveHint: false, openWorldHint: false } as const;

  server.registerTool("list_my_commitments", {
    title: "List my commitments",
    description: "Open cards on the desk that you own (or the whole desk), filtered by when they are due. Use for questions like 'what do I owe this week' or 'what is overdue'. Each card carries the quote from the notes it came from. Sealed cards are never included.",
    inputSchema: {
      when: z.enum(["overdue", "this_week", "next_two_weeks", "all"]).default("this_week").describe("overdue: past due. this_week: due within 7 days, late ones included. next_two_weeks: within 14 days. all: every open card."),
      whose: z.enum(["me", "desk"]).default("me").describe("me: cards whose owner is you. desk: every shared open card."),
      today: DATE.optional().describe("Your local date as YYYY-MM-DD, so 'this week' follows your calendar."),
    },
    annotations: { title: "List my commitments", ...readOnly },
  }, async ({ when, whose, today }) => run("list_my_commitments", async (b) => {
    const list = commitments(b.items, { me: b.me, when, whose, now: dayOf(today, now) });
    const head = list.length ? `${list.length} open card${list.length === 1 ? "" : "s"} on ${b.desk}${whose === "me" ? ` for ${b.me ?? "you"}` : ""} (${when.replace(/_/g, " ")}):` : `Nothing ${when === "overdue" ? "overdue" : "due"} on ${b.desk}${whose === "me" ? ` for ${b.me ?? "you"}` : ""} (${when.replace(/_/g, " ")}).`;
    return { result: text([head, ...list.map(line), "", SEALED_NOTE].join("\n"), { desk: b.desk, me: b.me, when, whose, cards: list }), count: list.length };
  }));

  server.registerTool("get_item", {
    title: "Get a card",
    description: "One card by id: title, detail, owner, due date, status, area, project, the source quote, what it waits on and what waits on it.",
    inputSchema: { id: z.string().min(1).max(64).describe("The card id from another tool's answer.") },
    annotations: { title: "Get a card", ...readOnly },
  }, async ({ id }) => run("get_item", async (b) => {
    const v = itemView(b.items, id, now());
    if (!v) return { result: { content: [{ type: "text", text: "No shared card with that id." }], isError: true }, count: 0 };
    const lines = [line(v), v.detail ? `  Detail: ${v.detail}` : "", `  Status: ${v.status.replace("_", " ")}. Area: ${v.area}.${v.project ? ` Project: ${v.project}.` : ""}`,
      v.waits_on ? `  Waits on: ${v.waits_on.title} [${v.waits_on.id}]` : "", v.holding_up.length ? `  Holding up: ${v.holding_up.map((x) => x.title).join("; ")}` : ""].filter(Boolean);
    return { result: text(lines.join("\n"), { card: v }), count: 1 };
  }));

  server.registerTool("search_board", {
    title: "Search the board",
    description: "Find shared cards whose title, detail, owner, project, area or source quote contain every word of the query.",
    inputSchema: {
      query: z.string().min(1).max(200),
      include_done: z.boolean().default(false),
      limit: z.number().int().min(1).max(50).default(20),
    },
    annotations: { title: "Search the board", ...readOnly },
  }, async ({ query, include_done, limit }) => run("search_board", async (b) => {
    const list = search(b.items, query, { includeDone: include_done, now: now(), limit });
    return { result: text(list.length ? [`${list.length} match${list.length === 1 ? "" : "es"} on ${b.desk}:`, ...list.map(line)].join("\n") : `No shared card matches "${query}".`, { cards: list }), count: list.length };
  }));

  server.registerTool("whats_waiting_on_me", {
    title: "What is waiting on me",
    description: "Proposals that need your yes in the desk, your open cards that other cards wait on, and your cards waiting on someone else's. Approving happens only in the desk.",
    inputSchema: { today: DATE.optional() },
    annotations: { title: "What is waiting on me", ...readOnly },
  }, async ({ today }) => run("whats_waiting_on_me", async (b) => {
    const w = waitingOnMe(b.items, b.proposals, { me: b.me, now: dayOf(today, now) });
    const out = [`Needs your yes: ${w.needs_your_yes.length} proposal${w.needs_your_yes.length === 1 ? "" : "s"}. Review them at ${o.deskUrl}/intake.`, ...w.needs_your_yes.map((p) => `- ${p.title}${p.owner ? ` (${p.owner})` : ""}`)];
    if (w.holding_up_others.length) out.push("", "Your cards others are waiting on:", ...w.holding_up_others.map((r) => `${line(r.yours)}\n  Waiting: ${r.waiting.map((x) => x.title).join("; ")}`));
    if (w.you_wait_on.length) out.push("", "Your cards waiting on someone else:", ...w.you_wait_on.map((r) => `${line(r.yours)}\n  Waits on: ${r.on.title} (${r.on.owner ?? "no owner yet"})`));
    out.push("", SEALED_NOTE);
    return { result: text(out.join("\n"), { ...w, review_url: `${o.deskUrl}/intake` }), count: w.needs_your_yes.length + w.holding_up_others.length + w.you_wait_on.length };
  }));

  server.registerTool("monday_brief", {
    title: "Monday brief",
    description: "The desk's weekly status brief as plain text: counts, overdue, due this week, in progress, no owner yet, done. Shared cards only. For a person to read or paste; nothing is sent.",
    inputSchema: {},
    annotations: { title: "Monday brief", ...readOnly },
  }, async () => run("monday_brief", async (b) => {
    const brief = mondayBrief(b.items, now());
    return { result: text(brief.text), count: brief.count };
  }));

  server.registerTool("propose_items", {
    title: "Propose cards from notes",
    description: "Read meeting notes or a message and suggest cards. They wait in the desk under 'Needs your yes' until a person approves each one; nothing goes on the board from here. Sensitive items are sealed automatically and are not echoed back. Needs a connection with the Propose scope.",
    inputSchema: {
      notes: z.string().min(1).max(30_000).describe("The notes or message to read, as written."),
      title: z.string().max(120).optional().describe("A short title for where the notes came from."),
      meeting_date: DATE.optional().describe("When it happened, so 'Friday' resolves to a date."),
      request_id: z.string().min(1).max(64).optional().describe("Any id; sending the same id twice never makes duplicates."),
    },
    annotations: { title: "Propose cards from notes", readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async ({ notes, title, meeting_date, request_id }) => run("propose_items", async (b) => {
    const read = await backend.extract({ notes, meetingDate: meeting_date ?? null, knownPeople: b.people });
    if (!read.ok) return { result: failed(read.code === "too_long" || read.code === "empty" ? "invalid" : "error"), count: 0 };
    const key = request_id ?? (await digest(`${meeting_date ?? ""}\n${title ?? ""}\n${notes}`));
    const saved = await backend.propose({ title: title ?? read.meeting.title ?? "", notes, meetingDate: meeting_date ?? null, clientKey: key, proposals: read.proposals });
    if (!saved.ok) return { result: failed(saved.code), count: 0 };
    const n = saved.proposals.length;
    const head = n ? `${n} ${n === 1 ? "proposal now waits" : "proposals now wait"} for a yes in the desk at ${o.deskUrl}/intake. Nothing is on the board until a person approves.` : `No shared proposals came from that text. Anything sensitive waits privately in the desk at ${o.deskUrl}/intake.`;
    return { result: text([saved.repeated ? `${head} (Already received; no duplicates made.)` : head, ...saved.proposals.map((p) => `- ${p.title}${p.owner ? ` (${p.owner})` : ""}${p.due ? `, due ${p.due}` : ""}`), "", SEALED_NOTE].join("\n"), { proposals: saved.proposals, review_url: `${o.deskUrl}/intake` }), count: n };
  }));

  server.registerResource("monday-brief", "hrid://brief/monday", {
    title: "Monday brief",
    description: "This week's status brief for the desk (shared cards only).",
    mimeType: "text/plain",
  }, async (uri) => {
    const r = await run("monday_brief", async (b) => { const brief = mondayBrief(b.items, now()); return { result: text(brief.text), count: brief.count }; });
    const t = r.content[0]?.type === "text" ? r.content[0].text : FAIL_TEXT.error;
    return { contents: [{ uri: uri.href, mimeType: "text/plain", text: t }] };
  });

  return server;
}

async function digest(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf).slice(0, 16), (x) => x.toString(16).padStart(2, "0")).join("");
}
