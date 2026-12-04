"use client";

// Today: what needs the person, what is stuck, and the board at a glance.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowRight, Sparkles, Check, Clock, Inbox, KanbanSquare, User } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import BriefPanel from "@/components/desk/BriefPanel";
import { Button, Chip, Empty, FN_MARK, FunctionChip, PageHeader, Panel, Progress, Row, Rows, isFn } from "@/ui/kit";
import { greeting, todayLabel } from "@/lib/greeting/greeting";
import { daysUntil, shortDate } from "@/ui/format";
import { copy } from "@/ui/copy";

function useNow() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    queueMicrotask(() => setNow(new Date()));
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export default function TodayPage() {
  const desk = useDesk();
  const router = useRouter();
  const now = useNow();
  const open = desk.items.filter((i) => i.status !== "done");
  const visible = desk.items.filter((i) => !i.sealed);
  const counts = { open: visible.filter((i) => i.status === "open").length, prog: visible.filter((i) => i.status === "in_progress").length, done: visible.filter((i) => i.status === "done").length };
  const sealed = desk.items.filter((i) => i.sealed).length;
  const gaps = open.filter((i) => !i.sealed && (!i.ownerName || !i.dueDate || (i.dueDate && now && daysUntil(i.dueDate, now) < 0)));
  const byFn = Object.entries(open.filter((i) => !i.sealed).reduce<Record<string, number>>((a, i) => { a[i.hrFunction] = (a[i.hrFunction] ?? 0) + 1; return a; }, {}))
    .sort((a, b) => b[1] - a[1]);

  const title = now ? greeting(now.getHours(), desk.personName) : " ";
  const subtitle = now ? `${todayLabel(now)}. ${copy.today.summary(desk.meetings.length, desk.proposals.length, counts.open + counts.prog, sealed)}` : null;
  const empty = desk.meetings.length === 0 && desk.items.length === 0 && desk.proposals.length === 0;

  return (
    <>
      <PageHeader title={title} subtitle={subtitle} />
      {empty && desk.mode !== "loading" && desk.mode !== "joining" ? (
        <Panel title={copy.today.startTitle} icon={Inbox} className="mb-5">
          <p className="max-w-[60ch] text-ink-body">{copy.today.startBody}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="primary" icon={ArrowRight} onClick={() => { desk.loadSample(); router.push("/intake"); }}>{copy.today.loadCta}</Button>
            <Link href="/intake" className="inline-flex min-h-10 items-center rounded-lg border border-line-strong bg-raised px-3.5 text-[15px] font-semibold text-ink hover:bg-stone">{copy.today.startCta}</Link>
            <Button icon={Sparkles} disabled={desk.demoBusy} onClick={() => desk.loadDemo()}>{desk.demoBusy ? copy.demo.loading : copy.demo.load}</Button>
          </div>
        </Panel>
      ) : null}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <Panel title={copy.today.waiting} icon={Check} meta={copy.today.waitingCount(desk.proposals.length)} id="waiting">
          {desk.proposals.length === 0 ? <Empty>{copy.today.waitingEmpty}</Empty> : (
            <Rows label={copy.today.waiting}>
              {desk.proposals.slice(0, 8).map((p) => {
                const d = p.data;
                const sealedP = d.sensitivity.level === "sealed";
                return (
                  <Row
                    key={p.id}
                    title={d.title}
                    meta={<>
                      <FunctionChip fn={d.hr_function} />
                      {sealedP ? <Chip tone="seal">{copy.desk.sealedBadge}</Chip> : null}
                      {!d.owner.name ? <Chip tone="warn" icon={User}>{copy.desk.ownerBlank}</Chip> : <span>{d.owner.name}</span>}
                      {d.due.date ? <span>{copy.desk.dueOn(shortDate(d.due.date)!)}</span> : null}
                    </>}
                    actions={<>
                      {!sealedP && d.owner.name ? <Button icon={Check} size="sm" disabled={desk.pending.has(`p:${p.id}`)} onClick={() => desk.approve(p)}>{copy.desk.approve}</Button> : null}
                      <Link href="/intake" aria-label={copy.today.openIntake} title={copy.today.openIntake} className="inline-flex size-9 items-center justify-center rounded-lg border border-line-strong bg-raised text-ink hover:bg-stone"><ArrowRight size={16} aria-hidden /></Link>
                    </>}
                  />
                );
              })}
            </Rows>
          )}
        </Panel>
        <div className="flex flex-col gap-5">
          <Panel title={copy.today.glance} icon={KanbanSquare}>
            <p className="text-sm text-ink-body">{copy.today.lanes(counts.open, counts.prog, counts.done)}</p>
            <p className="mt-3 text-sm text-muted">{copy.today.byArea}</p>
            {byFn.length ? (
              <>
                <Progress label={copy.today.byArea} parts={byFn.map(([f, n]) => ({ value: n, className: isFn(f) ? FN_MARK[f] : "bg-muted" }))} />
                <ul className="mt-3 flex flex-wrap gap-1.5">
                  {byFn.map(([f, n]) => <li key={f} className="flex items-center gap-1.5 text-sm text-ink-body"><FunctionChip fn={f} /><span className="tabular-nums">{n}</span></li>)}
                </ul>
              </>
            ) : <Empty>{copy.regions.board.empty}</Empty>}
            <p className="mt-3 text-xs text-muted">{copy.desk.shareable(desk.shareable)}</p>
          </Panel>
          {now ? <BriefPanel now={now} /> : null}
          <Panel title={copy.today.needsPerson} icon={AlertTriangle} meta={gaps.length ? String(gaps.length) : undefined}>
            <p className="mb-2 text-sm text-muted">{copy.today.needsPersonNote}</p>
            {gaps.length === 0 ? <Empty>{copy.today.needsPersonEmpty}</Empty> : (
              <Rows label={copy.today.needsPerson}>
                {gaps.slice(0, 6).map((i) => {
                  const late = i.dueDate && now ? -daysUntil(i.dueDate, now) : 0;
                  return (
                    <Row key={i.id} title={i.title} meta={<>
                      {late > 0 ? <Chip tone="danger" icon={Clock}>{copy.desk.overdue(late)}</Chip> : null}
                      {!i.ownerName ? <Chip tone="warn" icon={User}>{copy.desk.ownerBlank}</Chip> : null}
                      {!i.dueDate ? <Chip tone="warn" icon={Clock}>{copy.desk.dueBlank}</Chip> : null}
                    </>} actions={<Link href="/work" aria-label={copy.nav.work} className="inline-flex size-9 items-center justify-center rounded-lg border border-line-strong bg-raised text-ink hover:bg-stone"><ArrowRight size={16} aria-hidden /></Link>} />
                  );
                })}
              </Rows>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
