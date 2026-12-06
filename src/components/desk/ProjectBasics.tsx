"use client";

// R27 project basics (Mo, Dec 6): a project's status, a one-line status note, a lead and its due date, shown as tags on
// Today's Projects panel and the project page, and changed on the project page by a desk owner. Each change saves on its own
// and offers Undo, like every other change on the desk. Members read; the server refuses anyone else.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { projectHref } from "@/lib/projects/view";
import { CalendarClock, CircleDot, Pencil, User } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import { useNow } from "@/components/desk/useNow";
import { Button, Chip, Panel, fieldClass, selectClass, type ChipTone } from "@/ui/kit";
import { infoFor, MAX_STATUS_NOTE, PROJECT_STATUSES, type ProjectStatus } from "@/lib/data/projectInfo";
import { goalFor, between, toDay } from "@/lib/deadlines/suggest";
import { shortDate } from "@/ui/format";
import { copy } from "@/ui/copy";

const c = copy.projects.basics;

export const STATUS_TONE: Record<ProjectStatus, ChipTone> = { not_started: "neutral", active: "laurel", at_risk: "danger", on_hold: "warn", done: "ok" };

/** Status, due date and lead as tags. Nothing shows for a project with none of them, so an empty project stays quiet. */
export function ProjectTags({ name, className = "" }: { name: string | null; className?: string }) {
  const desk = useDesk();
  const now = useNow();
  if (!name) return null;
  const info = infoFor(desk.projectInfo, name);
  const goal = goalFor(desk.goals, name);
  if (!info && !goal) return null;
  const left = goal && now ? between(toDay(now), goal.date) : null;
  const late = left !== null && left < 0 && info?.status !== "done";
  return (
    <p className={`flex flex-wrap items-center gap-1.5 ${className}`} data-project-tags={name}>
      {info ? <Chip tone={STATUS_TONE[info.status]} icon={CircleDot}>{c.statuses[info.status]}</Chip> : null}
      {goal ? <Chip tone={late ? "danger" : "neutral"} icon={CalendarClock}>{c.dueLabel(shortDate(goal.date) ?? goal.date)}{left !== null && info?.status !== "done" ? `, ${c.dueIn(left)}` : ""}</Chip> : null}
      {info?.lead ? <Chip icon={User}>{info.lead}</Chip> : null}
    </p>
  );
}

/** Project page: the basics, with one-tap edits for owners. */
export function ProjectBasicsPanel({ project }: { project: string | null }) {
  const desk = useDesk();
  const router = useRouter();
  const owner = desk.role === "owner";
  const info = infoFor(desk.projectInfo, project);
  const goal = goalFor(desk.goals, project);
  const [note, setNote] = useState<string | null>(null);
  const [naming, setNaming] = useState<string | null>(null);
  const busy = desk.pending.has("project-info") || desk.pending.has("project-rename");
  if (!project) return null;
  const status = info?.status ?? null;
  const people = [...new Set([...desk.profiles.map((p) => p.name), ...desk.members.map((m) => m.name), ...(info?.lead ? [info.lead] : [])])].sort((a, b) => a.localeCompare(b));
  // Status, note and lead travel together on the server; a lead or note needs a status, so "Active" is the starting one.
  const save = (next: { status?: ProjectStatus; note?: string | null; lead?: string | null }) =>
    desk.setProjectInfo(project, { status: next.status ?? status ?? "active", note: next.note !== undefined ? next.note : info?.note ?? null, lead: next.lead !== undefined ? next.lead : info?.lead ?? null });
  const noteValue = note ?? info?.note ?? "";

  return (
    <Panel title={c.title} icon={CircleDot} id="project-basics">
      <ProjectTags name={project} className="mb-3" />
      {owner ? (
        <div className="grid gap-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm font-medium text-muted">{c.status}
              <select data-testid="project-status" value={status ?? ""} disabled={busy} className={selectClass}
                onChange={(e) => { const v = e.target.value; void (v ? save({ status: v as ProjectStatus }) : desk.setProjectInfo(project, null)); }}>
                <option value="">{c.noStatus}</option>
                {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{c.statuses[s]}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-sm font-medium text-muted">{c.lead}
              <select data-testid="project-lead" value={info?.lead ?? ""} disabled={busy} className={selectClass}
                onChange={(e) => { void save({ lead: e.target.value || null }); }}>
                <option value="">{c.noLead}</option>
                {people.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
          </div>
          <form className="grid gap-1 text-sm font-medium text-muted" onSubmit={(e) => { e.preventDefault(); void save({ note: noteValue.trim() || null }).then((ok) => { if (ok) setNote(null); }); }}>
            <label htmlFor="project-note">{c.note}</label>
            <div className="flex gap-2">
              <input id="project-note" data-testid="project-note" value={noteValue} maxLength={MAX_STATUS_NOTE} placeholder={c.notePlaceholder} disabled={busy} onChange={(e) => setNote(e.target.value)} className={fieldClass} />
              <Button type="submit" disabled={busy || note === null || noteValue.trim() === (info?.note ?? "")}>{c.noteSave}</Button>
            </div>
            <span className="text-xs font-normal">{c.noteHint}</span>
          </form>
          {naming === null ? (
            <div><Button size="sm" icon={Pencil} disabled={busy} data-testid="project-rename" onClick={() => setNaming(project)}>{c.rename}</Button></div>
          ) : (
            <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); const to = naming.trim(); if (!to || to === project) { setNaming(null); return; } void desk.renameProject(project, to).then((ok) => { if (ok) { setNaming(null); router.replace(projectHref(to)); } }); }}>
              <label className="sr-only" htmlFor="project-name">{c.renameLabel}</label>
              <input id="project-name" data-testid="project-name" autoFocus value={naming} maxLength={80} onChange={(e) => setNaming(e.target.value)} className={`${fieldClass} flex-1 basis-48`} />
              <Button type="submit" variant="primary" disabled={busy || !naming.trim()}>{c.renameSave}</Button>
              <Button variant="ghost" disabled={busy} onClick={() => setNaming(null)}>{c.cancel}</Button>
            </form>
          )}
          <p className="text-xs text-muted">{goal ? c.dueNote : `${c.noDue}. ${c.dueNote}`}</p>
        </div>
      ) : (
        <>
          {info?.note ? <p className="text-[0.9375rem] text-ink-body">{info.note}</p> : null}
          {!info && !goal ? <p className="text-sm text-muted">{c.noStatus}.</p> : null}
          <p className="mt-2 text-xs text-muted">{c.ownerOnly}</p>
        </>
      )}
    </Panel>
  );
}
