"use client";

// Projects: the rail list, the Today panel and the page picker. Picking a project focuses Today, Intake, Work and People on it.
// Every count comes from items this viewer can already read, so a colleague never sees sealed work counted.
import { DeskEmpty } from "@/components/desk/DeskEmpty";
import { Clock, FolderKanban, User } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import { Chip, Panel, Progress, ProgressRing } from "@/ui/kit";
import type { ProjectSummary } from "@/lib/projects/summary";
import { copy } from "@/ui/copy";

export const projectLabel = (p: Pick<ProjectSummary, "name">) => p.name ?? copy.projects.none;
const mark = (p: Pick<ProjectSummary, "color">) => `var(${p.color})`;
const mix = (p: Pick<ProjectSummary, "color">, pct: number) => `color-mix(in srgb, var(${p.color}) ${pct}%, var(--raised))`;

export function ProjectDot({ p, className = "" }: { p: Pick<ProjectSummary, "color">; className?: string }) {
  return <i aria-hidden className={`inline-block size-2.5 shrink-0 rounded-[2px] ${className}`} style={{ background: mark(p) }} />;
}

/** The rail list (desktop). Selection is a soft fill inside a full hairline, never a side stripe. */
export function RailProjects() {
  const desk = useDesk();
  if (!desk.projects.length) return null;
  return (
    <div>
      <p className="mb-1 px-2.5 text-[0.8125rem] text-on-rail-muted">{copy.projects.rail}</p>
      <ul className="flex flex-col gap-0.5">
        {desk.projects.map((p) => {
          const on = desk.project === p.key;
          const open = p.total - p.done;
          return (
            <li key={p.key}>
              <button
                aria-pressed={on}
                onClick={() => desk.setProject(on ? null : p.key)}
                title={on ? copy.projects.showAll : copy.projects.focus(projectLabel(p))}
                className={`grid min-h-10 w-full grid-cols-[10px_minmax(0,1fr)_auto] items-center gap-2.5 rounded-lg border px-2.5 py-1.5 text-left text-sm transition-colors ${
                  on ? "border-[#3A3D44] bg-rail-2 text-on-rail" : "border-transparent text-on-rail-muted hover:bg-rail-2 hover:text-on-rail"
                }`}
              >
                <ProjectDot p={p} />
                <span className="leading-snug">{projectLabel(p)}</span>
                <small className="text-xs tabular-nums" aria-label={copy.projects.openCount(open)}>{open}</small>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** A select for page headers and the phone, where the rail list is not shown. */
export function ProjectPicker() {
  const desk = useDesk();
  if (desk.projects.length < 2) return null;
  return (
    <label className="inline-flex items-center gap-2 text-sm text-muted">
      <span className="sr-only">{copy.projects.picker}</span>
      <select
        value={desk.project ?? ""}
        onChange={(e) => desk.setProject(e.target.value || null)}
        className="min-h-10 max-w-[18rem] cursor-pointer rounded-lg border border-line-strong bg-raised px-2.5 text-[0.9375rem] font-semibold text-ink transition-colors hover:border-muted"
      >
        <option value="">{copy.projects.all}</option>
        {desk.projects.map((p) => <option key={p.key} value={p.key}>{projectLabel(p)}</option>)}
      </select>
    </label>
  );
}

/** Today: progress per project with the gaps that need a person. */
export function ProjectsPanel() {
  const desk = useDesk();
  return (
    <Panel title={copy.projects.panel} icon={FolderKanban} id="projects">
      {desk.projects.length === 0 ? <DeskEmpty>{copy.projects.empty}</DeskEmpty> : (
        <ul className="divide-y divide-line">
          {desk.projects.map((p) => {
            const on = desk.project === p.key;
            return (
              <li key={p.key}>
                <button
                  onClick={() => desk.setProject(on ? null : p.key)}
                  aria-pressed={on}
                  className={`-mx-2 grid w-[calc(100%+1rem)] grid-cols-[44px_minmax(0,1fr)] items-center gap-3 rounded-lg border px-2 py-3 text-left transition-colors ${on ? "border-laurel/40 bg-laurel-soft" : "border-transparent hover:border-line hover:bg-stone active:bg-stone-2"} cursor-pointer`}
                >
                  <ProgressRing total={p.total} arcs={[{ value: p.done, color: mark(p) }, { value: p.inProgress, color: mix(p, 55) }]} />
                  <span className="block min-w-0">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="flex min-w-0 items-center gap-2 font-semibold text-ink"><ProjectDot p={p} /><span className="truncate">{projectLabel(p)}</span></span>
                      <span className="shrink-0 text-sm tabular-nums text-muted">{copy.projects.doneOf(p.done, p.total)}</span>
                    </span>
                    <Progress
                      label={copy.projects.progressLabel(projectLabel(p), p.done, p.inProgress, p.open)}
                      total={p.total || 1}
                      parts={[{ value: p.done, color: mark(p) }, { value: p.inProgress, color: mix(p, 55) }, { value: p.open, color: mix(p, 22) }]}
                    />
                    {p.waiting || p.overdue || p.noOwner ? (
                      <span className="mt-2 flex flex-wrap gap-1.5">
                        {p.waiting ? <Chip>{copy.projects.needYes(p.waiting)}</Chip> : null}
                        {p.overdue ? <Chip tone="danger" icon={Clock}>{copy.projects.overdue(p.overdue)}</Chip> : null}
                        {p.noOwner ? <Chip tone="warn" icon={User}>{copy.projects.noOwner(p.noOwner)}</Chip> : null}
                      </span>
                    ) : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
