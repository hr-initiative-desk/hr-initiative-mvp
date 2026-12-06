"use client";

// One project: what to do next, its cards by status, what is late or blocked, and who is named on it.
// Built from the same pure rules as Today's Projects panel and Work's filter bar (lib/projects/view), so the numbers agree.
// Only shareable cards are listed; a sealed card is only counted in one line for a viewer who can already read it.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Bell, Clock, KanbanSquare, ListChecks, Lock, TriangleAlert, User, Users } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import { DeskEmpty } from "@/components/desk/DeskEmpty";
import { NextStepButton, ProjectDot, projectLabel } from "@/components/desk/Projects";
import { GoalPanel } from "@/components/desk/Deadlines";
import { ProjectBasicsPanel } from "@/components/desk/ProjectBasics";
import { ProjectReminders } from "@/components/desk/Reminders";
import { reminders as remindCopy } from "@/ui/copy/reminders";
import { NO_PROJECT } from "@/lib/projects/summary";
import { useNow } from "@/components/desk/useNow";
import { paramToKey, projectHref, projectView } from "@/lib/projects/view";
import type { Item } from "@/lib/data/types";
import { Button, Chip, FunctionChip, PageHeader, Panel, Pending } from "@/ui/kit";
import { daysUntil, shortDate } from "@/ui/format";
import { copy } from "@/ui/copy";


function CardButton({ i, now }: { i: Item; now: Date }) {
  const desk = useDesk();
  const late = i.status !== "done" && i.dueDate ? -daysUntil(i.dueDate, now) : 0;
  return (
    <li>
      <button type="button" onClick={() => desk.openItem(i.id)} data-card={i.id}
        className="group w-full cursor-pointer rounded-lg border border-line bg-raised px-3 py-2.5 text-left transition-colors hover:border-line-strong hover:bg-stone active:bg-stone-2">
        <span className="flex items-start justify-between gap-2">
          <span className="font-semibold leading-snug text-ink">{i.title}</span>
          <ArrowRight size={16} aria-hidden className="mt-0.5 shrink-0 text-muted group-hover:text-ink" />
        </span>
        <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted">
          <FunctionChip fn={i.hrFunction} />
          {i.ownerName ? <span>{i.ownerName}</span> : <Chip tone="warn" icon={User}>{copy.desk.ownerBlank}</Chip>}
          {late > 0 ? <Chip tone="danger" icon={Clock}>{copy.desk.overdue(late)}</Chip> : i.dueDate ? <span>{copy.desk.dueOn(shortDate(i.dueDate)!)}</span> : i.status !== "done" ? <Chip tone="warn" icon={Clock}>{copy.desk.dueBlank}</Chip> : null}
        </span>
      </button>
    </li>
  );
}

export default function ProjectPage() {
  const desk = useDesk();
  const router = useRouter();
  const now = useNow();
  const params = useSearchParams();
  const key = paramToKey(params.get("p"), params.get("other") === "1");
  const c = copy.projects.page;
  const summary = key === null ? undefined : desk.projects.find((p) => p.key === key);

  const back = <Link href="/" className="mb-3 inline-flex items-center gap-1.5 rounded-[4px] text-sm font-semibold text-muted hover:text-ink"><ArrowLeft size={16} aria-hidden />{c.back}</Link>;
  // The desk's project list fills one render after it loads, so an empty list right after loading still means "wait".
  if (!desk.loaded || !now || (desk.items.length > 0 && desk.projects.length === 0)) return <>{back}<Pending>{copy.projects.page.loading}</Pending></>;
  if (!summary || key === null) return <>{back}<PageHeader title={copy.projects.panel} /><DeskEmpty>{c.notFound}</DeskEmpty></>;

  const name = projectLabel(summary);
  const v = projectView(key, desk.items, desk.proposals, desk.meetings, now);
  const showBoard = () => { desk.setProject(key); desk.setWorkFilter(null); router.push("/work"); };
  const lanes: { k: keyof typeof v.lanes; title: string }[] = [
    { k: "open", title: copy.lanes.open }, { k: "inProgress", title: copy.lanes.inProgress }, { k: "done", title: copy.lanes.done },
  ];
  const others = desk.projects.filter((p) => p.key !== key);

  return (
    <>
      {back}
      <PageHeader
        title={name}
        subtitle={c.subtitle(v.total, v.lanes.done.length, v.waiting.length)}
        actions={<Button variant="primary" icon={KanbanSquare} onClick={showBoard}>{c.onBoard}</Button>}
      />
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="flex flex-col gap-5">
          <Panel title={c.nextTitle} icon={ListChecks} id="project-next">
            <p className="mb-3 text-sm text-muted">{c.nextNote}</p>
            {v.next.length ? (
              <ol className="flex flex-col gap-2">
                {v.next.slice(0, 5).map((s, n) => <li key={n}><NextStepButton step={s} projectKey={key} /></li>)}
              </ol>
            ) : <p className="text-sm text-muted">{!v.total ? copy.projects.noCards : v.lanes.done.length === v.total ? copy.projects.allDone : copy.projects.nothingUrgent}</p>}
          </Panel>
          <Panel title={c.byStatus} icon={KanbanSquare} id="project-lanes"
            meta={c.cardCount(v.total)}>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3 xl:grid-cols-1 2xl:grid-cols-3">
              {lanes.map(({ k, title }) => (
                <section key={k} aria-label={title} data-lane={k} className="min-w-0 rounded-xl border border-line bg-stone p-3">
                  <h3 className="mb-2 flex items-center font-bold text-ink">{title}<span className="ml-auto text-sm font-medium tabular-nums text-muted">{v.lanes[k].length}</span></h3>
                  {v.lanes[k].length ? <ul className="flex flex-col gap-2">{v.lanes[k].map((i) => <CardButton key={i.id} i={i} now={now} />)}</ul> : <p className="text-sm text-muted">{c.laneEmpty}</p>}
                </section>
              ))}
            </div>
            {v.sealed ? <p className="mt-3 flex items-center gap-1.5 text-sm text-muted"><Lock size={14} aria-hidden />{copy.projects.sealedNote(v.sealed)}</p> : null}
          </Panel>
        </div>
        <div className="flex flex-col gap-5">
          <ProjectBasicsPanel project={key === NO_PROJECT ? null : summary.name} />
          <GoalPanel project={key === NO_PROJECT ? null : summary.name} />
          <Panel title={remindCopy.set} icon={Bell} id="project-remind">
            <ProjectReminders projectKey={key} name={name} />
          </Panel>
          <Panel title={c.stuckTitle} icon={TriangleAlert} id="project-stuck" meta={v.overdue.length + v.blocked.length ? String(new Set([...v.overdue.map((i) => i.id), ...v.blocked.map((b) => b.item.id)]).size) : undefined}>
            {v.overdue.length + v.blocked.length === 0 ? <DeskEmpty>{c.stuckEmpty}</DeskEmpty> : (
              <ul className="flex flex-col gap-2">
                {v.overdue.map((i) => <CardButton key={`o${i.id}`} i={i} now={now} />)}
                {v.blocked.filter((b) => !v.overdue.some((o) => o.id === b.item.id)).map((b) => (
                  <li key={`b${b.item.id}`}>
                    <button type="button" onClick={() => desk.openItem(b.item.id)}
                      className="group w-full cursor-pointer rounded-lg border border-line bg-raised px-3 py-2.5 text-left transition-colors hover:border-line-strong hover:bg-stone active:bg-stone-2">
                      <span className="block font-semibold text-ink">{b.item.title}</span>
                      <span className="mt-1 block"><Chip tone="warn">{c.waitsOn(b.blocker.title)}</Chip></span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title={c.peopleTitle} icon={Users} id="project-people">
            <p className="mb-2 text-sm text-muted">{c.peopleNote}</p>
            {v.involved.length === 0 ? <DeskEmpty>{c.peopleEmpty}</DeskEmpty> : (
              <ul className="flex flex-col [&>li+li]:border-t [&>li+li]:border-line">
                {v.involved.map((p) => (
                  <li key={p.name} className="py-2.5">
                    <p className="font-semibold text-ink">{p.name}</p>
                    <ul className="mt-1 flex flex-col gap-1">
                      {p.on.map((o) => (
                        <li key={`${o.id}${o.role}`} className="flex flex-wrap items-baseline gap-x-2 text-sm text-ink-body">
                          <Chip>{c.role[o.role]}</Chip>
                          <button type="button" onClick={() => desk.openItem(o.id)} className="cursor-pointer text-left underline-offset-2 hover:text-ink hover:underline">{o.title}</button>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          {others.length ? (
            <Panel title={c.other} id="project-others">
              <ul className="flex flex-wrap gap-2">
                {others.map((p) => (
                  <li key={p.key}>
                    <Link href={projectHref(p.key)} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-line-strong bg-raised px-3 text-sm font-semibold text-ink transition-colors hover:bg-stone active:bg-stone-2">
                      <ProjectDot p={p} />{projectLabel(p)}
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}
        </div>
      </div>
    </>
  );
}
