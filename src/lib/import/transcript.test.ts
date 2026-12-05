import { describe, it, expect } from "vitest";
import { csvMeetings, dateFrom, importText, parseCsv, refuse, titleFromName, MAX_NOTES } from "./transcript";

describe("transcript import", () => {
  it("cleans a WebVTT caption file into speaker lines", () => {
    const vtt = "WEBVTT\n\nNOTE made by a tool\n\n1\n00:00:01.000 --> 00:00:04.000\n<v Dana Reyes>Priya will send the deduction table on Monday.</v>\n\n2\n00:00:04.500 --> 00:00:06.000\n<v Dana Reyes>Then I finish the FAQ.</v>\n\n3\n00:00:06.000 --> 00:00:08.000\n<v Sam>Great.</v>\n";
    const r = importText("Benefits sync 2026-12-03.vtt", vtt);
    expect(r.source).toBe("vtt");
    expect(r.notes).toBe("Dana Reyes: Priya will send the deduction table on Monday. Then I finish the FAQ.\nSam: Great.");
    expect(r.title).toBe("Benefits sync");
    expect(r.date).toBe("2026-12-03");
  });

  it("cleans an SRT file", () => {
    const srt = "1\n00:00:01,000 --> 00:00:03,000\nSam: Jordan will set up reminders\nby Dec 14.\n\n2\n00:00:03,500 --> 00:00:05,000\nJordan: Yes.\n";
    const r = importText("call.srt", srt);
    expect(r.source).toBe("srt");
    expect(r.notes).toBe("Sam: Jordan will set up reminders by Dec 14.\nJordan: Yes.");
  });

  it("strips time stamps from a Tactiq style text export and keeps speakers", () => {
    const txt = "00:00:05.120 Sam Okafor: Morning everyone.\n00:00:09.000 Dana Reyes: Priya will send the table Monday.\n00:01:10 Dana Reyes: I will finish the FAQ by Dec 12.\n[00:02:00] Sam Okafor: Thanks.";
    const r = importText("Tactiq transcript.txt", txt);
    expect(r.source).toBe("tactiq");
    expect(r.notes).toBe("Sam Okafor: Morning everyone.\nDana Reyes: Priya will send the table Monday. I will finish the FAQ by Dec 12.\nSam Okafor: Thanks.");
  });

  it("leaves plain notes alone and caps very long files", () => {
    expect(importText("notes.md", "# Kickoff\n\n- Priya sends the guide Friday").notes).toBe("# Kickoff\n\n- Priya sends the guide Friday");
    const r = importText("long.txt", "a ".repeat(MAX_NOTES));
    expect(r.cut).toBe(true);
    expect(r.notes.length).toBe(MAX_NOTES);
  });

  it("parses quoted CSV with commas, quotes and new lines", () => {
    expect(parseCsv('title,notes\r\n"A, B","line 1\nline ""2"""\r\n')).toEqual([["title", "notes"], ["A, B", 'line 1\nline "2"']]);
  });

  it("reads meetings from a notes export, preferring the transcript", () => {
    const csv = 'Title,Created At,Summary,Transcript\n"Enrollment kickoff",2026-12-03T15:00:00Z,"Short summary","Sam: Priya sends the guide Friday."\n"Reviews",2026-12-01,"Only a summary",""\n"Empty",2026-11-30,"",""\n';
    const m = csvMeetings(csv);
    expect(m).toEqual([
      { title: "Enrollment kickoff", date: "2026-12-03", notes: "Sam: Priya sends the guide Friday." },
      { title: "Reviews", date: "2026-12-01", notes: "Only a summary" },
    ]);
    expect(csvMeetings("a,b\n1,2\n")).toEqual([]);
  });

  it("names, dates and refusals", () => {
    expect(titleFromName("2026-12-03_Q1-hiring-sync.txt")).toBe("Q1 hiring sync");
    expect(dateFrom("x 20261203 y")).toBe("2026-12-03");
    expect(dateFrom("no date")).toBeNull();
    expect(refuse("deck.pdf", 10)).toBe("binary");
    expect(refuse("a.txt", 3_000_000)).toBe("big");
    expect(refuse("a.vtt", 10)).toBeNull();
  });
});
