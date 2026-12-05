// Meeting connectors: each one is a hosted MCP server the desk calls as a client, with the person's own OAuth sign-in.
// Adding a source (Otter, Fireflies, Fathom) is one entry here: where its MCP server lives, how to list meetings, how to read one.
// Pure: every function takes a `call` that runs one MCP tool, so the parsing is tested without a network.

export type ConnectorId = "granola" | "tactiq";
export const CONNECTOR_IDS: ConnectorId[] = ["granola", "tactiq"];
export const isConnectorId = (s: string): s is ConnectorId => (CONNECTOR_IDS as string[]).includes(s);

/** Runs one MCP tool and returns its text content (throws on a tool error). */
export type Call = (tool: string, args: Record<string, unknown>) => Promise<string>;
export type MeetingRef = { externalId: string; title: string; date: string | null; url: string | null };
export type SyncedMeeting = MeetingRef & { text: string; kind: "summary" | "notes" | "transcript" };

export type Connector = {
  id: ConnectorId;
  name: string;
  mcpUrl: string;
  /** New meetings since an ISO time, newest first. */
  list(call: Call, since: string): Promise<MeetingRef[]>;
  /** The best text for reading: the AI summary (it names owners and dates), else notes, else the transcript. */
  read(call: Call, ref: MeetingRef): Promise<SyncedMeeting | null>;
};

/** The notes go to the reader capped, so a long call cannot blow the request size. */
export const MAX_TEXT = 20_000;
const cap = (s: string) => (s.length > MAX_TEXT ? s.slice(0, MAX_TEXT) : s);

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
export const unescapeXml = (s: string) => s.replace(/&(amp|lt|gt|quot|apos);/g, (_, e: string) => ENTITIES[e]);
const attr = (tag: string, name: string) => {
  const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`));
  return m ? unescapeXml(m[1]) : null;
};
const block = (xml: string, name: string) => {
  const m = xml.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  return m ? unescapeXml(m[1]).trim() : "";
};
const day = (iso: string | null) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10) : null);

/** Granola answers in XML-like text: <meeting id=".." title=".." meeting_at=".." summary_status="..">. */
export function parseGranolaList(xml: string): (MeetingRef & { inProgress: boolean })[] {
  const out: (MeetingRef & { inProgress: boolean })[] = [];
  for (const m of xml.matchAll(/<meeting\s[^>]*>/g)) {
    const tag = m[0];
    const id = attr(tag, "id");
    if (!id) continue;
    out.push({
      externalId: id,
      title: (attr(tag, "title") ?? attr(tag, "calendar_title") ?? "Granola meeting").trim(),
      date: day(attr(tag, "meeting_at") ?? attr(tag, "created_at")),
      url: `https://notes.granola.ai/d/${id}`,
      inProgress: attr(tag, "summary_status") === "transcript_only",
    });
  }
  return out;
}

export function parseGranolaMeeting(xml: string): { text: string; kind: SyncedMeeting["kind"] } | null {
  const summary = block(xml, "summary");
  if (summary) return { text: summary, kind: "summary" };
  const notes = block(xml, "private_notes");
  if (notes) return { text: notes, kind: "notes" };
  return null;
}

type TactiqList = { results?: { id: string; title?: string; createdAt?: string; durationSeconds?: number; url?: string }[] };
export function parseTactiqList(json: string): (MeetingRef & { seconds: number; at: string | null })[] {
  let data: TactiqList;
  try { data = JSON.parse(json) as TactiqList; } catch { return []; }
  return (data.results ?? []).filter((r) => r && typeof r.id === "string").map((r) => ({
    externalId: r.id,
    title: (r.title ?? "Tactiq meeting").trim(),
    date: day(r.createdAt ?? null),
    url: r.url ?? null,
    seconds: r.durationSeconds ?? 0,
    at: r.createdAt ?? null,
  }));
}

export function parseTactiqMeeting(json: string): string | null {
  try {
    const d = JSON.parse(json) as { detailedSummary?: { status?: string; content?: string } };
    return d.detailedSummary?.status === "ready" && d.detailedSummary.content?.trim() ? d.detailedSummary.content.trim() : null;
  } catch { return null; }
}

export function parseTactiqTranscript(json: string): string | null {
  try {
    const d = JSON.parse(json) as { entries?: { speaker?: string; text?: string }[] };
    const lines = (d.entries ?? []).filter((e) => e.text?.trim()).map((e) => (e.speaker ? `${e.speaker}: ${e.text!.trim()}` : e.text!.trim()));
    return lines.length ? lines.join("\n") : null;
  } catch { return null; }
}

/** Meetings shorter than this are test recordings or false starts, not worth a reading. */
const MIN_SECONDS = 120;

export const CONNECTORS: Record<ConnectorId, Connector> = {
  granola: {
    id: "granola",
    name: "Granola",
    mcpUrl: "https://mcp.granola.ai/mcp",
    async list(call, since) {
      const xml = await call("search_meetings", { from_date: since.slice(0, 10), to_date: new Date().toISOString(), limit: 10, intent: "Turning new meetings into proposed HR action items." });
      // A meeting still being summarized is picked up on a later sync, once Granola has finished it.
      // evt_ ids are upcoming calendar events, not meetings yet.
      return parseGranolaList(xml).filter((m) => !m.inProgress && !m.externalId.startsWith("evt_")).map((m) => ({ externalId: m.externalId, title: m.title, date: m.date, url: m.url }));
    },
    async read(call, ref) {
      const xml = await call("get_meetings", { meeting_ids: [ref.externalId], attachments: "none", max_participants: 10, intent: "Turning a meeting into proposed HR action items." });
      const got = parseGranolaMeeting(xml);
      return got ? { ...ref, text: cap(got.text), kind: got.kind } : null;
    },
  },
  tactiq: {
    id: "tactiq",
    name: "Tactiq",
    mcpUrl: "https://mcp.tactiq.io",
    async list(call, since) {
      const rows = parseTactiqList(await call("list_recent_meetings", { limit: 10 }));
      const from = Date.parse(since);
      return rows.filter((r) => r.seconds >= MIN_SECONDS && (!r.at || Number.isNaN(from) || Date.parse(r.at) >= from))
        .map((r) => ({ externalId: r.externalId, title: r.title, date: r.date, url: r.url }));
    },
    async read(call, ref) {
      const summary = parseTactiqMeeting(await call("get_meeting", { meetingId: ref.externalId }).catch(() => ""));
      if (summary) return { ...ref, text: cap(summary), kind: "summary" };
      const transcript = parseTactiqTranscript(await call("get_transcript", { meetingId: ref.externalId, page: 1 }).catch(() => ""));
      return transcript ? { ...ref, text: cap(transcript), kind: "transcript" } : null;
    },
  },
};
