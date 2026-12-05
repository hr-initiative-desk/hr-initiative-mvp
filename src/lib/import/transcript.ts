// Turns a meeting file into plain notes for Intake: Tactiq TXT exports, caption files (VTT, SRT), Granola's CSV export,
// Markdown or plain text. Pure and local: nothing is sent anywhere until the person presses "Read the notes", and then
// only inside the <source> envelope like typed notes. Output is text for a textarea, never HTML.

export const MAX_FILE_BYTES = 2_000_000;
export const MAX_NOTES = 30_000;

export type Imported = { notes: string; title: string | null; date: string | null; source: "vtt" | "srt" | "tactiq" | "csv" | "text"; cut: boolean };
export type CsvMeeting = { title: string; date: string | null; notes: string };

const TIME = String.raw`(?:\d{1,2}:)?\d{1,2}:\d{2}(?:[.,]\d{1,3})?`;
const CUE = new RegExp(String.raw`^\s*${TIME}\s*-->\s*${TIME}.*$`);
const LEAD_TIME = new RegExp(String.raw`^\s*\[?${TIME}\]?\s*(?:[-|]\s*)?`);

/** A title from a file name: no extension, separators as spaces, no leading date. */
export function titleFromName(name: string): string | null {
  const t = name.replace(/\.[a-z0-9]{1,5}$/i, "").replace(/[_]+/g, " ").replace(/\s*-\s*/g, " ").replace(/\b\d{4}[ .]?\d{2}[ .]?\d{2}\b/, "").replace(/\s+/g, " ").trim();
  return t ? t.slice(0, 120) : null;
}

/** An ISO date found in a file name or header (2026-12-03, 2026_12_03 or 20261203). */
export function dateFrom(s: string): string | null {
  const m = s.match(/(?<!\d)(20\d{2})[-_.]?(0[1-9]|1[0-2])[-_.]?(0[1-9]|[12]\d|3[01])(?!\d)/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

/** Joins "Name: text" lines, merging a run of lines by the same speaker into one paragraph. */
function joinSpeakers(lines: string[]): string {
  const out: { who: string | null; text: string }[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(/^([A-Z][\w.'\- ]{0,40}?):\s+(.+)$/);
    const who = m ? m[1].trim() : null;
    const text = m ? m[2].trim() : line;
    const last = out[out.length - 1];
    if (last && who !== null && last.who === who) last.text += ` ${text}`;
    else if (last && who === null && last.who !== null && !/[.!?]$/.test(last.text)) last.text += ` ${text}`;
    else out.push({ who, text });
  }
  return out.map((p) => (p.who ? `${p.who}: ${p.text}` : p.text)).join("\n");
}

/** Caption files: drop the header, cue numbers, timings and markup; keep who said what. */
function fromCaptions(text: string): string {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/);
  const keep: string[] = [];
  let skipBlock = false;
  for (const l of lines) {
    if (/^WEBVTT/.test(l) || /^(NOTE|STYLE|REGION)\b/.test(l)) { skipBlock = true; continue; }
    if (!l.trim()) { skipBlock = false; continue; }
    if (skipBlock || CUE.test(l) || /^\d+\s*$/.test(l)) continue;
    // <v Dana>text</v> voice tags become "Dana: text"; other tags go.
    const v = l.match(/^<v(?:\.[^ >]+)?\s+([^>]+)>(.*?)(?:<\/v>)?$/);
    keep.push(v ? `${v[1].trim()}: ${v[2].replace(/<[^>]+>/g, "").trim()}` : l.replace(/<[^>]+>/g, "").trim());
  }
  return joinSpeakers(keep);
}

/** Tactiq-style text: lines that start with a time stamp. The stamps go; speakers stay. */
function fromTimestamped(text: string): string {
  return joinSpeakers(text.split(/\r?\n/).map((l) => l.replace(LEAD_TIME, "")));
}

const looksTimestamped = (text: string) => {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  return lines.length >= 3 && lines.filter((l) => LEAD_TIME.test(l) && /^\s*\[?\d/.test(l)).length / lines.length >= 0.5;
};

/** RFC 4180 CSV: quoted fields may hold commas, quotes ("") and new lines. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], field = "", q = false;
  const s = text.replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"') { if (s[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((f) => f.trim())) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f.trim())) rows.push(row);
  return rows;
}

/** Meetings in a notes export such as Granola's CSV: the transcript when there is one, else the notes or summary. */
export function csvMeetings(text: string): CsvMeeting[] {
  const rows = parseCsv(text);
  if (rows.length < 2) return [];
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const col = (...names: RegExp[]) => { for (const n of names) { const k = head.findIndex((h) => n.test(h)); if (k >= 0) return k; } return -1; };
  const t = col(/^title$/, /title|name|subject/);
  const d = col(/^date$/, /date|created|start/);
  const body = [col(/transcript/), col(/^notes?$/, /note/), col(/summary/)].filter((k) => k >= 0);
  if (!body.length) return [];
  return rows.slice(1).map((r) => {
    const parts = body.map((k) => (r[k] ?? "").trim()).filter(Boolean);
    const raw = parts[0] ?? "";
    return { title: (t >= 0 ? r[t]?.trim() : "") || "Untitled meeting", date: d >= 0 ? dateFrom(r[d] ?? "") : null, notes: looksTimestamped(raw) ? fromTimestamped(raw) : raw.replace(/\n{3,}/g, "\n\n") };
  }).filter((m) => m.notes);
}

const clip = (s: string) => {
  const t = s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/\n{3,}/g, "\n\n").trim();
  return t.length > MAX_NOTES ? { notes: t.slice(0, MAX_NOTES), cut: true } : { notes: t, cut: false };
};

/** Turns one meeting file's text into notes. CSV exports with several meetings use csvMeetings and a picker instead. */
export function importText(name: string, text: string): Imported {
  const lower = name.toLowerCase();
  const title = titleFromName(name);
  const date = dateFrom(name) ?? dateFrom(text.slice(0, 400));
  if (lower.endsWith(".vtt") || /^﻿?WEBVTT/.test(text)) return { ...clip(fromCaptions(text)), title, date, source: "vtt" };
  if (lower.endsWith(".srt") || /^﻿?\d+\r?\n\s*\d{1,2}:\d{2}:\d{2},\d{3}\s*-->/.test(text)) return { ...clip(fromCaptions(text)), title, date, source: "srt" };
  if (looksTimestamped(text)) return { ...clip(fromTimestamped(text)), title, date, source: "tactiq" };
  return { ...clip(text), title, date, source: "text" };
}

/** Why a file cannot be imported, or null when it can. */
export function refuse(name: string, size: number): "binary" | "big" | null {
  if (/\.(docx?|pdf|pages|rtf|odt|xlsx?|zip|m4a|mp3|mp4|wav|webm)$/i.test(name)) return "binary";
  if (size > MAX_FILE_BYTES) return "big";
  return null;
}
