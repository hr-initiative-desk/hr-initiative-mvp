import { describe, expect, it } from "vitest";
import { CONNECTORS, MAX_TEXT, parseGranolaList, parseGranolaMeeting, parseGranolaParticipants, parseTactiqAttendees, parseTactiqList, parseTactiqMeeting, parseTactiqTranscript, withAttendees, type Call } from "./registry";
import { sampleMeetings } from "./samples";
import { statusOf, type Saved } from "@/components/desk/MeetingSync";

const GRANOLA_LIST = `<meetings_data count="2">
<meeting id="not_a1" title="Benefits &amp; leave sync" meeting_at="2026-12-04T10:00:00-05:00" created_at="2026-12-04T10:01:00-05:00">
</meeting>
<meeting id="not_b2" title="Live now" meeting_at="2026-12-05T09:21:41-05:00" summary_status="transcript_only">
</meeting>
</meetings_data>`;

const GRANOLA_MEETING = `<meeting id="not_a1"><private_notes>my notes</private_notes>
<summary>
### Benefits
- Dana will send the reminder by Dec 8 &amp; log it.
</summary></meeting>`;

describe("Granola parsing", () => {
  it("lists meetings with ids, decoded titles and dates, and flags ones still in progress", () => {
    const list = parseGranolaList(GRANOLA_LIST);
    expect(list).toEqual([
      { externalId: "not_a1", title: "Benefits & leave sync", date: "2026-12-04", url: "https://notes.granola.ai/d/not_a1", inProgress: false },
      { externalId: "not_b2", title: "Live now", date: "2026-12-05", url: "https://notes.granola.ai/d/not_b2", inProgress: true },
    ]);
  });
  it("prefers the AI summary, then private notes, else nothing", () => {
    expect(parseGranolaMeeting(GRANOLA_MEETING)).toEqual({ kind: "summary", text: "### Benefits\n- Dana will send the reminder by Dec 8 & log it." });
    expect(parseGranolaMeeting("<private_notes>only notes</private_notes>")).toEqual({ kind: "notes", text: "only notes" });
    expect(parseGranolaMeeting("<meeting></meeting>")).toBeNull();
  });
  it("skips in-progress meetings and caps the text it hands to the reader", async () => {
    const calls: string[] = [];
    const call: Call = async (tool) => { calls.push(tool); return tool === "search_meetings" ? GRANOLA_LIST : `<summary>${"x".repeat(MAX_TEXT + 50)}</summary>`; };
    const refs = await CONNECTORS.granola.list(call, "2026-11-28T00:00:00Z");
    expect(refs.map((r) => r.externalId)).toEqual(["not_a1"]);
    const m = await CONNECTORS.granola.read(call, refs[0]);
    expect(m?.text.length).toBe(MAX_TEXT);
    expect(calls).toEqual(["search_meetings", "get_meetings"]);
  });
});

const TACTIQ_LIST = JSON.stringify({ results: [
  { id: "t1", title: "Recruiting sync", createdAt: "2026-12-05T12:46:33.000Z", durationSeconds: 2465, url: "https://app.tactiq.io/m/t1" },
  { id: "t2", title: "False start", createdAt: "2026-12-05T14:21:10.000Z", durationSeconds: 12 },
  { id: "t3", title: "Old", createdAt: "2026-10-01T10:00:00.000Z", durationSeconds: 900 },
] });

describe("Tactiq parsing", () => {
  it("lists only real meetings since the cut-off", async () => {
    expect(parseTactiqList("not json")).toEqual([]);
    const refs = await CONNECTORS.tactiq.list(async () => TACTIQ_LIST, "2026-11-28T00:00:00Z");
    expect(refs).toEqual([{ externalId: "t1", title: "Recruiting sync", date: "2026-12-05", url: "https://app.tactiq.io/m/t1" }]);
  });
  it("reads the detailed summary when it is ready", () => {
    expect(parseTactiqMeeting(JSON.stringify({ detailedSummary: { status: "ready", content: " Recap " } }))).toBe("Recap");
    expect(parseTactiqMeeting(JSON.stringify({ detailedSummary: { status: "generating", jobId: "j" } }))).toBeNull();
  });
  it("falls back to the transcript with speaker names when the summary is not ready or not allowed", async () => {
    expect(parseTactiqTranscript(JSON.stringify({ entries: [{ speaker: "Sam", text: "I'll fix it." }, { text: "  " }] }))).toBe("Sam: I'll fix it.");
    const call: Call = async (tool) => {
      if (tool === "get_meeting") throw new Error("access_required");
      return JSON.stringify({ entries: [{ speaker: "Avery", text: "Post the role by Friday." }] });
    };
    const m = await CONNECTORS.tactiq.read(call, { externalId: "t1", title: "Recruiting sync", date: "2026-12-05", url: null });
    expect(m).toMatchObject({ kind: "transcript", text: "Avery: Post the role by Friday." });
  });
});

describe("sample meetings and card status", () => {
  it("has fictional meetings for every source, one with a sensitive item to show the seal", () => {
    for (const id of ["granola", "tactiq"] as const) expect(sampleMeetings(id).length).toBeGreaterThan(0);
    expect(sampleMeetings("granola").some((m) => /accommodation/i.test(m.text))).toBe(true);
  });
  it("shows status as words a person can read, with problems before pause", () => {
    const base: Omit<Saved, "mode"> = { paused: false, since: "", lastSyncAt: null, seen: [], log: [], problem: null };
    expect(statusOf({ ...base, mode: "off" }, false)).toBe("off");
    expect(statusOf({ ...base, mode: "live" }, true)).toBe("syncing");
    expect(statusOf({ ...base, mode: "live", problem: "reconnect" }, false)).toBe("reconnect");
    expect(statusOf({ ...base, mode: "live", paused: true }, false)).toBe("paused");
    expect(statusOf({ ...base, mode: "sample" }, false)).toBe("sample");
    expect(statusOf({ ...base, mode: "live" }, false)).toBe("live");
  });
});

describe("Granola upcoming events", () => {
  it("never treats an upcoming calendar event as a meeting", async () => {
    const xml = `<meeting id="evt_9" title="Tomorrow" meeting_at="2026-12-06T10:00:00-05:00"></meeting><meeting id="not_1" title="Done" meeting_at="2026-12-04T10:00:00-05:00"></meeting>`;
    let args: Record<string, unknown> = {};
    const refs = await CONNECTORS.granola.list(async (_t, a) => { args = a; return xml; }, "2026-11-28T00:00:00Z");
    expect(refs.map((r) => r.externalId)).toEqual(["not_1"]);
    expect(typeof args.to_date).toBe("string");
  });
});

describe("tool answers in odd shapes", () => {
  it("reads JSON wrapped in a sentence or split into blocks", async () => {
    const { looseJson } = await import("./registry");
    const { toolText } = await import("./registry");
    expect(looseJson<{ a: number }>('Here you go: {"a":1} thanks')).toEqual({ a: 1 });
    expect(toolText({ content: [{ type: "text", text: "note" }, { type: "text", text: '{"a":1}' }] })).toBe('{"a":1}');
    expect(toolText({ content: [], structuredContent: { a: 2 } })).toBe('{"a":2}');
    expect(parseTactiqMeeting('Summary:\n{"detailedSummary":{"status":"ready","content":"Recap"}}')).toBe("Recap");
  });
});

describe("set-aside meetings", () => {
  it("get another chance on the next open unless they were read", async () => {
    const { unstick } = await import("@/components/desk/MeetingSync");
    const row = (externalId: string, result: "proposed" | "empty" | "failed") => ({ externalId, title: externalId, date: null, at: "", url: null, result });
    const s: Saved = { mode: "live", paused: false, since: "", lastSyncAt: null, problem: null, seen: ["a", "b", "c"], log: [row("a", "proposed"), row("b", "empty"), row("c", "failed")], tries: { d: 2 } };
    expect(unstick(s).seen).toEqual(["a"]);
  });
});

describe("the pick list", () => {
  const base: Saved = { mode: "live", paused: false, since: "", lastSyncAt: null, problem: null, seen: ["done"], log: [], found: [] };
  const ref = (externalId: string, date: string | null) => ({ externalId, title: externalId, date, url: null });
  it("lists new meetings newest first, never twice and never one already read or skipped", async () => {
    const { addFound } = await import("@/components/desk/MeetingSync");
    const a = addFound(base, [ref("old", "2026-12-01"), ref("done", "2026-12-05"), ref("new", "2026-12-04")]);
    expect(a.found!.map((f) => f.externalId)).toEqual(["new", "old"]);
    const b = addFound(a, [ref("new", "2026-12-04"), ref("newer", "2026-12-05")]);
    expect(b.found!.map((f) => f.externalId)).toEqual(["newer", "new", "old"]);
    expect(addFound(b, [ref("old", null)])).toBe(b);
  });
  it("takes read or skipped meetings off the list for good, and reads nothing by default", async () => {
    const { addFound, markDone, unstick } = await import("@/components/desk/MeetingSync");
    const s = markDone(addFound(base, [ref("x", "2026-12-05"), ref("y", "2026-12-04")]), ["x"]);
    expect(s.found!.map((f) => f.externalId)).toEqual(["y"]);
    expect(s.seen).toContain("x");
    expect(unstick(s).seen).toContain("x");
    expect(addFound(s, [ref("x", "2026-12-05")]).found!.map((f) => f.externalId)).toEqual(["y"]);
    expect(base.autoRead).toBeFalsy();
  });
  it("Not now moves meetings to Skipped with their titles; a check never lists them; Put back returns exactly those", async () => {
    const { addFound, markSkipped, restoreSkipped } = await import("@/components/desk/MeetingSync");
    const listed = [ref("ricky", "2026-12-05"), ref("y", "2026-12-04"), ref("z", "2026-12-03")];
    const s = markSkipped(addFound(base, listed), ["ricky", "z"]);
    expect(s.found!.map((f) => f.externalId)).toEqual(["y"]);
    expect(s.skipped!.map((f) => f.title)).toEqual(["ricky", "z"]);
    expect(addFound(s, listed).found!.map((f) => f.externalId)).toEqual(["y"]);
    const back = restoreSkipped(s, ["ricky"]);
    expect(back.found!.map((f) => f.externalId)).toEqual(["ricky", "y"]);
    expect(back.skipped!.map((f) => f.externalId)).toEqual(["z"]);
    expect(back.seen).not.toContain("ricky");
    expect(back.seen).toContain("z");
    expect(restoreSkipped(back, ["nope"])).toBe(back);
    expect(markSkipped(back, ["not-listed"])).toBe(back);
  });
  it("a meeting read after Put back leaves Skipped and the pick list for good", async () => {
    const { addFound, markDone, markSkipped, restoreSkipped } = await import("@/components/desk/MeetingSync");
    const s = markDone(restoreSkipped(markSkipped(addFound(base, [ref("a", "2026-12-05")]), ["a"]), ["a"]), ["a"]);
    expect(s.found).toEqual([]);
    expect(s.skipped).toEqual([]);
    expect(s.seen).toContain("a");
  });
  it("finds older skips once on a desk saved before skips were kept, and never touches read meetings", async () => {
    const { recoverSkipped } = await import("@/components/desk/MeetingSync");
    const row = (externalId: string) => ({ externalId, title: externalId, date: null, at: "", url: null, result: "proposed" as const });
    const old: Saved = { ...base, seen: ["read-logged", "read-on-desk", "skipped-old"], log: [row("read-logged")] };
    const listed = [ref("read-logged", "2026-12-05"), ref("read-on-desk", "2026-12-05"), ref("skipped-old", "2026-12-04"), ref("brand-new", "2026-12-05")];
    const out = recoverSkipped(old, listed, ["read-on-desk"]);
    expect(out.skipped!.map((f) => f.externalId)).toEqual(["skipped-old"]);
    expect(out.skipTracked).toBe(true);
    expect(out.seen).toEqual(old.seen);
  });
});

describe("attendees reach the reader", () => {
  it("reads Granola participants as names only", () => {
    const xml = "<known_participants>\nAda Byron (note creator) (ada@x.com)\nBo Lin (bo@x.com)\n</known_participants>";
    expect(parseGranolaParticipants(xml)).toEqual(["Ada Byron", "Bo Lin"]);
    expect(parseGranolaParticipants("<meeting></meeting>")).toEqual([]);
  });
  it("reads Tactiq attendees and drops anything that is not a name", () => {
    expect(parseTactiqAttendees(JSON.stringify({ attendees: ["Ricky Garrard", "x@y.com", 4, "Ricky Garrard", "Mo Deis"] }))).toEqual(["Ricky Garrard", "Mo Deis"]);
    expect(parseTactiqAttendees("nope")).toEqual([]);
  });
  it("puts an Attendees line first, and nothing when there are none", () => {
    expect(withAttendees("Recap", ["Ada Byron", "Bo Lin"])).toBe("Attendees: Ada Byron, Bo Lin\n\nRecap");
    expect(withAttendees("Recap", [])).toBe("Recap");
  });
});
