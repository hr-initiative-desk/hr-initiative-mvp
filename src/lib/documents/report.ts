// The weekly status report, built from the shareable board in code: no AI, no spend, nothing invented.
// About the work only: grouped by project and date, never by person, and no owner is ranked or counted against another.
// Sealed cards never enter; a shareable card whose words trip the net is counted but never named.
import { cardFlagged, longDate, type CardIn } from "./fill";

const DAY = 86_400_000;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const days = (today: string, due: string) => Math.round((Date.parse(due) - Date.parse(today)) / DAY);
const NO_PROJECT = "No project";

export type ReportLine = { id: string; title: string; project: string; due: string | null; days: number | null };
export type ProjectRow = { project: string; open: number; inProgress: number; done: number; late: number };
export type Report = {
  today: string;
  totals: { open: number; inProgress: number; done: number; late: number; dueThisWeek: number; noOwner: number; waiting: number };
  projects: ProjectRow[];
  late: ReportLine[];
  dueThisWeek: ReportLine[];
  noOwner: ReportLine[];
  waiting: ReportLine[];
  /** Shareable cards left unnamed because the net flagged their words. */
  held: number;
};

const MAX_LINES = 10;

export function buildReport(cards: CardIn[], today: string): Report {
  const board = cards.filter((c) => c.sealed === false);
  const named = board.filter((c) => !cardFlagged(c));
  const held = board.length - named.length;
  const line = (c: CardIn): ReportLine => ({
    id: c.id, title: c.title.replace(/[\u2014\u2013]/g, ",").trim(), project: c.project?.trim() || NO_PROJECT,
    due: c.dueDate && ISO.test(c.dueDate) ? c.dueDate : null, days: c.dueDate && ISO.test(c.dueDate) ? days(today, c.dueDate) : null,
  });
  const live = named.filter((c) => c.status !== "done").map((c) => ({ c, l: line(c) }));
  const byDate = (a: ReportLine, b: ReportLine) => (a.days ?? 9e9) - (b.days ?? 9e9) || a.title.localeCompare(b.title);
  const late = live.filter(({ l }) => l.days !== null && l.days < 0).map(({ l }) => l).sort(byDate);
  const dueThisWeek = live.filter(({ l }) => l.days !== null && l.days >= 0 && l.days <= 7).map(({ l }) => l).sort(byDate);
  const noOwner = live.filter(({ c }) => !c.ownerName?.trim()).map(({ l }) => l).sort(byDate);
  const ids = new Set(board.map((c) => c.id));
  const waiting = live.filter(({ c }) => c.waitsOn && ids.has(c.waitsOn) && board.find((b) => b.id === c.waitsOn)?.status !== "done").map(({ l }) => l).sort(byDate);

  const rows = new Map<string, ProjectRow>();
  for (const c of named) {
    const l = line(c);
    const r = rows.get(l.project) ?? { project: l.project, open: 0, inProgress: 0, done: 0, late: 0 };
    if (c.status === "done") r.done++; else if (c.status === "in_progress") r.inProgress++; else r.open++;
    if (c.status !== "done" && l.days !== null && l.days < 0) r.late++;
    rows.set(l.project, r);
  }
  const projects = [...rows.values()].sort((a, b) => a.project.localeCompare(b.project));
  const count = (s: CardIn["status"]) => board.filter((c) => c.status === s).length;
  return {
    today,
    totals: {
      open: count("open"), inProgress: count("in_progress"), done: count("done"),
      late: late.length, dueThisWeek: dueThisWeek.length, noOwner: noOwner.length, waiting: waiting.length,
    },
    projects, held,
    late: late.slice(0, MAX_LINES), dueThisWeek: dueThisWeek.slice(0, MAX_LINES), noOwner: noOwner.slice(0, MAX_LINES), waiting: waiting.slice(0, MAX_LINES),
  };
}

/** One plain sentence for the top of the report, from the counts only. */
export function headline(r: Report): string {
  const t = r.totals;
  const live = t.open + t.inProgress;
  const parts = [`${live} ${live === 1 ? "piece of work is" : "pieces of work are"} open across ${r.projects.length} ${r.projects.length === 1 ? "project" : "projects"}`];
  parts.push(t.late ? `${t.late} ${t.late === 1 ? "is" : "are"} past ${t.late === 1 ? "its" : "their"} date` : "nothing is past its date");
  if (t.dueThisWeek) parts.push(`${t.dueThisWeek} ${t.dueThisWeek === 1 ? "is" : "are"} due in the next 7 days`);
  return `${parts.join(", ")}. ${t.done} ${t.done === 1 ? "is" : "are"} done.`;
}

export const lineDue = (l: ReportLine) => (l.due ? longDate(l.due) : "No date");
