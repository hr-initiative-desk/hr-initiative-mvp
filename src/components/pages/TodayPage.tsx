"use client";

// Today: what needs the person and what is stuck. The right column answers "what do I do next" per project:
// the Monday brief, then each project with numbers that open their cards and its next step. (The old "board at a glance"
// panel repeated those numbers without saying what they counted, so it was cut on Dec 5.)
import { DeskEmpty } from "@/components/desk/DeskEmpty";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowRight, Sparkles, Check, Clock, Inbox, User } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import BriefPanel from "@/components/desk/BriefPanel";
import { WelcomeBanner } from "@/components/desk/Tour";
import { SprigPromo } from "@/components/desk/SprigPromo";
import { SprigStops, type Stop } from "@/components/desk/SprigStops";
import { startStop, startStops, useSprigDo } from "@/components/desk/SprigDo";
import { PlantRail } from "@/components/desk/PlantRail";
import { useAgentic } from "@/components/desk/useAgentic";
import { useWide } from "@/components/desk/useWide";
import { sprigTop } from "@/ui/copy/sprigTop";
import DeskPanel from "@/components/desk/DeskPanel";
import FollowupsPanel from "@/components/desk/FollowupsPanel";
import YoursPanel from "@/components/desk/YoursPanel";
import { mine as mineCopy } from "@/ui/copy/mine";
import DocumentsPanel from "@/components/desk/Documents";
import { useNow } from "@/components/desk/useNow";
import { ProjectPicker, ProjectsPanel } from "@/components/desk/Projects";
import { NO_PROJECT, inProject, proposalProject } from "@/lib/projects/summary";
import { Button, Chip, FunctionChip, Panel, Row, Rows, RunProgress } from "@/ui/kit";
import { greeting, todayLabel } from "@/lib/greeting/greeting";
import { GreetingSprig } from "@/components/desk/SprigBuddy";
import { useGuide } from "@/components/desk/Guide";
import { daysUntil, shortDate } from "@/ui/format";
import { copy } from "@/ui/copy";
import { landOn } from "@/lib/land/land";

const projectName = (k: string) => (k === NO_PROJECT ? copy.projects.none : k);

export default function TodayPage() {
  const desk = useDesk();
  const router = useRouter();
  const now = useNow();
  const guide = useGuide();
  const doing = useSprigDo();
  // The picked project focuses the lists; the Projects panel always shows every project.
  const items = inProject(desk.items, desk.project);
  const proposals = desk.project === null ? desk.proposals : desk.proposals.filter((p) => proposalProject(p, desk.meetings) === desk.project);
  const open = items.filter((i) => i.status !== "done");
  const visible = items.filter((i) => !i.sealed);
  const counts = { open: visible.filter((i) => i.status === "open").length, prog: visible.filter((i) => i.status === "in_progress").length, done: visible.filter((i) => i.status === "done").length };
  const sealed = items.filter((i) => i.sealed).length;
  const gaps = open.filter((i) => !i.sealed && (!i.ownerName || !i.dueDate || (i.dueDate && now && daysUntil(i.dueDate, now) < 0)));

  const title = now ? greeting(now.getHours(), desk.personName) : " ";
  // Counts wait for the first snapshot, so a loading desk never says "0 projects".
  const summary = desk.loaded ? ` ${copy.today.summary(desk.projects.length, desk.proposals.length, counts.open + counts.prog, sealed)}` : "";
  const subtitle = now ? `${todayLabel(now)}.${summary}` : null;
  const empty = desk.meetings.length === 0 && desk.items.length === 0 && desk.proposals.length === 0;
  const { level } = useAgentic();
  const wide = useWide();
  // Today's stops are work Sprig does (SprigDo.tsx): at Auto she does it while you watch. A stop is done only when the work is.
  const t = sprigTop.stops;
  const stops: Stop[] = !desk.loaded || empty ? [] : [
    { key: "waiting" as const, title: t.waiting.title(proposals.length), why: t.waiting.why[level], target: "waiting-title", done: proposals.length === 0 },
    ...(gaps.length ? [{ key: "gaps" as const, title: t.gaps.title(gaps.length), why: t.gaps.why, target: "needs-person-title", done: gaps.length === 0 }] : []),
    { key: "followups" as const, title: t.followups.title, why: t.followups.why, target: "followups-title", done: false },
    { key: "brief" as const, title: t.brief.title, why: t.brief.why, target: "brief-title", done: false },
  ].slice(0, 3);

  return (
    <>
      <SprigStops title={title} subtitle={subtitle} actions={<ProjectPicker />} stops={stops} sealed={desk.loaded ? sealed : 0} sprig={now && guide.on ? <GreetingSprig /> : undefined} run={{ mark: doing.marks, active: doing.phase === "working" || doing.phase === "confirm" ? doing.stop : null, onRun: startStop, onRunAll: startStops }} />
      <SprigPromo />
      <WelcomeBanner />
      {empty && desk.mode !== "loading" && desk.mode !== "joining" ? (
        <Panel title={copy.today.startTitle} icon={Inbox} className="mb-5">
          <p className="max-w-[60ch] text-ink-body">{copy.today.startBody}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="primary" icon={ArrowRight} onClick={() => { desk.loadSample(); router.push("/intake"); }}>{copy.today.loadCta}</Button>
            <Link href="/intake" className="inline-flex min-h-10 items-center rounded-lg border border-line-strong bg-raised px-3.5 text-[0.9375rem] font-semibold text-ink hover:bg-stone">{copy.today.startCta}</Link>
            <Button icon={Sparkles} disabled={desk.demoBusy} onClick={() => desk.loadDemo()}>{desk.demoBusy ? copy.demo.loading : copy.demo.load}</Button>
          </div>
          {desk.demoRun ? <RunProgress className="mt-3 max-w-xl" testId="demo-run" run={desk.demoRun} /> : null}
        </Panel>
      ) : null}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] 2xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)_200px]">
        <div className="flex flex-col gap-5">
          {now && !empty ? <DeskPanel now={now} /> : null}
          {now && !empty ? <YoursPanel now={now} /> : null}
          {now && !empty ? <FollowupsPanel now={now} /> : null}
          {now && !empty ? <DocumentsPanel /> : null}
          <Panel title={copy.today.waiting} icon={Check} meta={desk.loaded ? copy.today.waitingCount(proposals.length) : undefined} id="waiting">
            {proposals.length === 0 ? <DeskEmpty>{copy.today.waitingEmpty}{desk.live ? <span className="mt-1 block text-xs">{mineCopy.intakeNote}</span> : null}</DeskEmpty> : (
              <Rows label={copy.today.waiting}>
                {proposals.slice(0, 8).map((p) => {
                  const d = p.data;
                  const sealedP = d.sensitivity.level === "sealed";
                  return (
                    <Row
                      key={p.id}
                      title={d.title}
                      meta={<>
                        <FunctionChip fn={d.hr_function} />
                        {desk.project === null ? <span>{projectName(proposalProject(p, desk.meetings))}</span> : null}
                        {sealedP ? <Chip tone="seal">{copy.desk.sealedBadge}</Chip> : null}
                        {!d.owner.name ? <Chip tone="warn" icon={User}>{copy.desk.ownerBlank}</Chip> : <span>{d.owner.name}</span>}
                        {d.due.date ? <span>{copy.desk.dueOn(shortDate(d.due.date)!)}</span> : null}
                      </>}
                      actions={<>
                        {!sealedP && d.owner.name ? <Button icon={Check} size="sm" disabled={desk.pending.has(`p:${p.id}`)} onClick={() => desk.approve(p)}>{copy.desk.approve}</Button> : null}
                        <Link href="/intake" onClick={() => landOn({ id: p.id, kind: "item" })} aria-label={copy.today.openIntake} title={copy.today.openIntake} className="inline-flex size-9 items-center justify-center rounded-lg border border-line-strong bg-raised text-ink hover:bg-stone"><ArrowRight size={16} aria-hidden /></Link>
                      </>}
                    />
                  );
                })}
              </Rows>
            )}
          </Panel>
          <Panel title={copy.today.needsPerson} icon={AlertTriangle} meta={gaps.length ? String(gaps.length) : undefined} id="needs-person">
            <p className="mb-2 text-sm text-muted">{copy.today.needsPersonNote}</p>
            {gaps.length === 0 ? <DeskEmpty>{copy.today.needsPersonEmpty}</DeskEmpty> : (
              <Rows label={copy.today.needsPerson}>
                {gaps.slice(0, 6).map((i) => {
                  const late = i.dueDate && now ? -daysUntil(i.dueDate, now) : 0;
                  return (
                    <Row key={i.id} title={i.title} meta={<>
                      {late > 0 ? <Chip tone="danger" icon={Clock}>{copy.desk.overdue(late)}</Chip> : null}
                      {!i.ownerName ? <Chip tone="warn" icon={User}>{copy.desk.ownerBlank}</Chip> : null}
                      {!i.dueDate ? <Chip tone="warn" icon={Clock}>{copy.desk.dueBlank}</Chip> : null}
                    </>} actions={<Button variant="icon" size="sm" icon={ArrowRight} aria-label={copy.drawer.open(i.title)} title={copy.drawer.open(i.title)} onClick={() => desk.openItem(i.id)} />} />
                  );
                })}
              </Rows>
            )}
          </Panel>
        </div>
        <div className="flex flex-col gap-5">
          {now ? <BriefPanel now={now} /> : null}
          <ProjectsPanel />
          {wide ? null : <PlantRail />}
        </div>
        {wide ? <div className="sticky top-4"><PlantRail /></div> : null}
      </div>
    </>
  );
}
