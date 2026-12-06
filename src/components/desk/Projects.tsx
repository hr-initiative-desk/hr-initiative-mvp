"use client";

// Projects: the rail list, the Today panel and the page picker. Picking a project focuses Today, Intake, Work and People on it.
// Every count comes from items this viewer can already read, so a colleague never sees sealed work counted.
import { DeskEmpty } from "@/components/desk/DeskEmpty";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Clock, FolderKanban, Inbox, Lock, User, type LucideIcon } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import { useNow } from "@/components/desk/useNow";
import { Panel, Progress, ProgressRing } from "@/ui/kit";
import type { ProjectSummary } from "@/lib/projects/summary";
import { projectHref, projectView, type NextStep } from "@/lib/projects/view";
import type { BriefFilter } from "@/lib/brief/filter";
import { ProjectTags } from "@/components/desk/ProjectBasics";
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
                  on ? "border-[#3A3D44] bg-rail-2 text-on-rail" : "border-transparent text-on-rail-muted hover:bg-rail-hover hover:text-on-rail"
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

/** A number that says what it counts and opens exactly those cards. Zero has nothing to open, so it rests faded. */
function CountButton({ n, text, name, onClick, tone = "neutral", icon: Icon, testId }: {
  n: number; text: string; name: string; onClick: () => void; tone?: "neutral" | "warn" | "danger" | "laurel"; icon?: LucideIcon; testId: string;
}) {
  const label = copy.projects.showCards(text, name);
  const tint = { neutral: "bg-stone text-ink-body hover:bg-stone-2", warn: "bg-warn-soft text-warn hover:brightness-95", danger: "bg-danger-soft text-danger hover:brightness-95", laurel: "bg-laurel-soft text-laurel-ink hover:brightness-95" }[tone];
  return (
    <button type="button" disabled={n === 0} onClick={onClick} aria-label={label} title={label} data-count={testId}
      className={`inline-flex min-h-7 cursor-pointer items-center gap-1 rounded-[2px] border border-transparent px-1.5 text-[13px] font-semibold tabular-nums transition-colors hover:border-line-strong active:brightness-90 disabled:cursor-default disabled:opacity-55 disabled:hover:border-transparent ${tint}`}>
      {Icon ? <Icon size={14} aria-hidden /> : null}
      <span aria-hidden>{text}</span>
    </button>
  );
}

/** What the person should do next for one project, as one button. */
export function NextStepButton({ step, projectKey, className = "" }: { step: NextStep | undefined; projectKey: string; className?: string }) {
  const desk = useDesk();
  const router = useRouter();
  const n = copy.projects.next;
  if (!step) return null;
  const text = step.kind === "approve" ? n.approve(step.count)
    : step.kind === "overdue" ? n.overdue(step.item.title, step.days)
    : step.kind === "noOwner" ? n.noOwner(step.item.title)
    : step.kind === "blocked" ? n.blocked(step.item.title, step.blocker.title)
    : step.kind === "noDate" ? n.noDate(step.item.title)
    : n.dueSoon(step.item.title, step.days);
  const run = () => {
    if (step.kind === "approve") { desk.setProject(projectKey); router.push("/intake"); }
    else desk.openItem(step.item.id);
  };
  return (
    <button type="button" onClick={run} data-next={step.kind}
      className={`group flex w-full cursor-pointer items-start gap-2 rounded-lg border border-line bg-raised px-2.5 py-2 text-left text-sm text-ink transition-colors hover:border-line-strong hover:bg-stone active:bg-stone-2 ${className}`}>
      <span className="shrink-0 font-semibold text-laurel-ink">{copy.projects.nextLabel}:</span>
      <span className="min-w-0 flex-1">{text}</span>
      <ArrowRight size={16} aria-hidden className="mt-0.5 shrink-0 text-muted transition-colors group-hover:text-ink" />
    </button>
  );
}

/**
 * Today: one block per project. Every number names what it counts (cards on the board, split by status; of those not done,
 * how many are late or unowned; proposals that are not cards yet) and opens exactly those cards. The name opens the project page.
 */
export function ProjectsPanel() {
  const desk = useDesk();
  const router = useRouter();
  const now = useNow();
  const c = copy.projects;
  const toWork = (key: string, f: BriefFilter) => { desk.setProject(key); desk.setWorkFilter(f); router.push("/work"); };
  return (
    <Panel title={c.panel} icon={FolderKanban} id="projects">
      {desk.projects.length === 0 ? <DeskEmpty>{c.empty}</DeskEmpty> : (
        <>
          <p className="mb-1 text-sm text-muted">{c.panelNote}</p>
          <ul className="divide-y divide-line">
            {desk.projects.map((p) => {
              const name = projectLabel(p);
              const notDone = p.open + p.inProgress;
              const step = now ? projectView(p.key, desk.items, desk.proposals, desk.meetings, now).next[0] : undefined;
              return (
                <li key={p.key} data-project={name} className="grid grid-cols-[44px_minmax(0,1fr)] gap-3 py-3.5">
                  <ProgressRing total={p.total} arcs={[{ value: p.done, color: mark(p) }, { value: p.inProgress, color: mix(p, 55) }]} />
                  <div className="min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <span className="flex min-w-0 items-start gap-2 font-semibold leading-snug text-ink"><ProjectDot p={p} className="mt-1.5" /><span className="min-w-0 break-words">{name}</span></span>
                      <Link href={projectHref(p.key)} aria-label={c.openProjectLabel(name)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-line-strong bg-raised px-2 py-1 text-[13px] font-semibold text-ink transition-colors hover:border-muted hover:bg-stone active:bg-stone-2">
                        {c.openProject}<ArrowRight size={14} aria-hidden />
                      </Link>
                    </div>
                    <ProjectTags name={p.name} className="mt-1.5" />
                    {p.total ? (
                      <>
                        <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[13px] text-muted">
                          <span>{c.cards(p.total)}</span>
                          <CountButton testId="done" n={p.done} text={c.lane.done(p.done)} name={name} onClick={() => toWork(p.key, "done")} />
                          <CountButton testId="inProgress" n={p.inProgress} text={c.lane.inProgress(p.inProgress)} name={name} onClick={() => toWork(p.key, "inProgress")} />
                          <CountButton testId="open" n={p.open} text={c.lane.open(p.open)} name={name} onClick={() => toWork(p.key, "open")} />
                        </p>
                        <Progress
                          label={c.progressLabel(name, p.done, p.inProgress, p.open)}
                          total={p.total}
                          parts={[{ value: p.done, color: mark(p) }, { value: p.inProgress, color: mix(p, 55) }, { value: p.open, color: mix(p, 22) }]}
                        />
                        {notDone && (p.overdue || p.noOwner) ? (
                          <p className="mt-2 flex flex-wrap items-center gap-1.5 text-[13px] text-muted">
                            <span>{c.notDone(notDone)}</span>
                            {p.overdue ? <CountButton testId="overdue" tone="danger" icon={Clock} n={p.overdue} text={copy.projects.overdue(p.overdue)} name={name} onClick={() => toWork(p.key, "overdue")} /> : null}
                            {p.noOwner ? <CountButton testId="noOwner" tone="warn" icon={User} n={p.noOwner} text={copy.projects.noOwner(p.noOwner)} name={name} onClick={() => toWork(p.key, "noOwner")} /> : null}
                            {p.overdue && p.noOwner ? <span>{c.overlap}</span> : null}
                          </p>
                        ) : null}
                      </>
                    ) : <p className="mt-1.5 text-[13px] text-muted">{c.noCards}</p>}
                    {p.waiting ? (
                      <p className="mt-2 flex flex-wrap items-center gap-1.5 text-[13px] text-muted">
                        <button type="button" data-count="waiting" onClick={() => { desk.setProject(p.key); router.push("/intake"); }}
                          className="inline-flex min-h-7 cursor-pointer items-center gap-1 rounded-[2px] border border-transparent bg-laurel-soft px-1.5 font-semibold text-laurel-ink transition-colors hover:border-line-strong active:brightness-90">
                          <Inbox size={14} aria-hidden />{c.waitingYes(p.waiting)}
                        </button>
                      </p>
                    ) : null}
                    {p.sealed ? <p className="mt-1.5 flex items-center gap-1.5 text-[13px] text-muted"><Lock size={13} aria-hidden />{c.sealedNote(p.sealed)}</p> : null}
                    {step ? <NextStepButton step={step} projectKey={p.key} className="mt-2.5" /> : p.total ? <p className="mt-2 text-[13px] text-muted">{p.done === p.total ? c.allDone : c.nothingUrgent}</p> : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Panel>
  );
}
