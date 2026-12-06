"use client";

// Goal dates and suggested deadlines (Mo, Dec 5). The project's goal date is set by a desk owner; each open card gets the latest
// day it can finish without making the goal or a later card late (lib/deadlines). Every suggestion shows why, can be nudged a day
// at a time or slid, and changes nothing until a person taps Set. Each set is in the card's history and has an Undo.
import { useId, useState } from "react";
import { CalendarCheck, CalendarClock, ChevronDown, ChevronLeft, ChevronRight, Flag, Route, RotateCcw, TriangleAlert, X } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import { useNow } from "@/components/desk/useNow";
import { actionable, addDays, between, DAYS_LEFT, goalFor, toDay, type Plan } from "@/lib/deadlines/suggest";
import type { Item } from "@/lib/data/types";
import { Button, Chip, Panel, fieldClass } from "@/ui/kit";
import { shortDate } from "@/ui/format";
import { deadlines as c } from "@/ui/copy/deadlines";

const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** "2026-12-06" -> "Sun, Dec 6". */
export const dayLabel = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${DAY[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${shortDate(iso)}`;
};

/** The trace, top to bottom: the deciding goal or date, each card that waits, and the day that leaves for this one. */
export function Trace({ plan, today }: { plan: Plan; today: string }) {
  const lines: string[] = [];
  for (const s of plan.trace) {
    if (s.kind === "goal") { lines.push(c.traceGoal(s.project, dayLabel(s.date))); continue; }
    if (s.source === "set") lines.push(c.traceSet(s.title, dayLabel(s.deadline)));
    lines.push(c.traceNeeds(s.title, s.days, dayLabel(addDays(s.deadline, -s.days))));
  }
  if (!plan.hasWaiters) lines.push(c.traceNoChain);
  lines.push(c.traceEnd(dayLabel(plan.latest)));
  if (plan.suggest !== plan.latest) lines.push(c.traceToday(dayLabel(today)));
  return (
    <div data-testid="deadline-trace" className="rounded-lg border border-line bg-stone px-3 py-2.5 motion-safe:animate-[land_.28s_cubic-bezier(.2,.8,.2,1)]">
      <ol className="flex flex-col gap-1.5 text-sm text-ink-body">
        {lines.map((l, k) => (
          <li key={k} className="grid grid-cols-[18px_minmax(0,1fr)] gap-2">
            <span aria-hidden className="pt-px text-right font-semibold tabular-nums text-muted">{k + 1}</span><span>{l}</span>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-xs text-muted">{c.rule(DAYS_LEFT.open, DAYS_LEFT.in_progress)}</p>
    </div>
  );
}

/** One suggestion: the date, its chips, a day nudge and slider, Why, and Set. */
export function DeadlineRow({ plan, item, goal, compact = false }: { plan: Plan; item: Item; goal: string; compact?: boolean }) {
  const desk = useDesk();
  const now = useNow();
  const today = now ? toDay(now) : plan.suggest;
  const [date, setDate] = useState(plan.suggest);
  const [why, setWhy] = useState(false);
  const traceId = useId();
  const busy = desk.pending.has(`i:${item.id}`) || desk.pending.has("set-dues");
  // The slider runs from today to the later of the goal and the date picked, so any sensible day is in reach.
  const max = [goal, date, plan.suggest].sort().pop()!;
  const span = Math.max(1, between(today, max));
  const offset = Math.min(span, Math.max(0, between(today, date)));
  const late = date > plan.latest;
  const behind = plan.slack < 0 ? -plan.slack : 0;
  const nudge = (n: number) => { const next = addDays(date, n); if (next >= today) setDate(next); };

  return (
    <li data-testid="deadline-row" data-card={item.id} className={compact ? "" : "rounded-lg border border-line bg-raised p-3"}>
      {!compact ? (
        <button type="button" onClick={() => desk.openItem(item.id)} className="cursor-pointer text-left font-semibold leading-snug text-ink underline-offset-2 hover:underline">{item.title}</button>
      ) : null}
      <div className={`flex flex-wrap items-center gap-1.5 ${compact ? "" : "mt-1.5"}`}>
        <span title={c.badgeTitle}><Chip tone="laurel" icon={CalendarClock}>{c.badge}: {dayLabel(plan.suggest)}</Chip></span>
        {behind ? <span title={c.behindTitle}><Chip tone="danger" icon={TriangleAlert}>{c.behind(behind)}</Chip></span>
          : plan.critical ? <span title={c.criticalTitle}><Chip icon={Route}>{c.critical}</Chip></span>
          : <span className="text-[13px] text-muted">{c.slack(plan.slack)}</span>}
        {plan.reason === "tooLate" && plan.current ? <Chip tone="warn">{c.nowDue(shortDate(plan.current)!)}</Chip> : !plan.current ? <span className="text-[13px] text-muted">{c.noDate}</span> : null}
      </div>
      <div className="mt-2.5 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
        <Button variant="icon" size="sm" icon={ChevronLeft} aria-label={c.earlier} title={c.earlier} disabled={busy || date <= today} onClick={() => nudge(-1)} />
        <input type="range" min={0} max={span} step={1} value={offset} disabled={busy} aria-label={c.slide(item.title)} aria-valuetext={dayLabel(date)}
          onChange={(e) => setDate(addDays(today, Number(e.target.value)))}
          className="h-9 w-full min-w-0 cursor-pointer accent-[var(--laurel)] disabled:cursor-default disabled:opacity-45" />
        <Button variant="icon" size="sm" icon={ChevronRight} aria-label={c.later} title={c.later} disabled={busy} onClick={() => nudge(1)} />
      </div>
      {late ? <p className="mt-1 text-sm text-warn">{c.afterLatest(dayLabel(plan.latest))}</p> : null}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button variant="primary" size="sm" icon={CalendarCheck} disabled={busy || date === item.dueDate} data-testid="deadline-set" onClick={() => { void desk.setDue(item, date); }}>{c.set(dayLabel(date))}</Button>
        {date !== plan.suggest ? <Button size="sm" variant="ghost" icon={RotateCcw} disabled={busy} onClick={() => setDate(plan.suggest)}>{c.reset}</Button> : null}
        <Button size="sm" variant="ghost" icon={ChevronDown} aria-expanded={why} aria-controls={traceId} className={why ? "[&>svg]:rotate-180" : ""} onClick={() => setWhy(!why)}>{why ? c.hideWhy : c.why}</Button>
      </div>
      <div id={traceId} className="mt-2 empty:hidden">{why ? <Trace plan={plan} today={today} /> : null}</div>
    </li>
  );
}

/** Project page: the goal date (owners set it) and the suggested deadlines worked back from it. */
export function GoalPanel({ project }: { project: string | null }) {
  const desk = useDesk();
  const now = useNow();
  const goal = goalFor(desk.goals, project);
  const owner = desk.role === "owner";
  const [draft, setDraft] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const busy = desk.pending.has("goals");
  const today = now ? toDay(now) : null;
  const list = project && goal ? actionable(desk.plans, project) : [];
  const items = new Map(desk.items.map((i) => [i.id, i]));
  const rows = list.filter((p) => items.has(p.itemId));
  const value = draft ?? goal?.date ?? "";
  const save = async () => { if (project && value && (await desk.setGoal(project, value))) { setEditing(false); setDraft(null); } };

  return (
    <Panel title={c.panel} icon={Flag} id="project-goal" meta={rows.length ? String(rows.length) : undefined}>
      {project === null ? <p className="text-sm text-muted">{c.goalNamedOnly}</p> : (
        <>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-muted">{c.goal}</p>
              {goal ? (
                <p data-testid="goal-date" className="font-display text-2xl font-bold leading-tight text-ink">
                  {dayLabel(goal.date)}
                  {today ? <span className="ml-2 align-middle font-sans text-sm font-semibold text-muted">{c.daysLeft(between(today, goal.date))}</span> : null}
                </p>
              ) : <p className="text-[0.9375rem] text-ink-body">{owner ? c.goalNone : c.goalNoneMember}</p>}
            </div>
            {owner && !editing ? <Button size="sm" icon={CalendarClock} disabled={busy} data-testid="goal-edit" onClick={() => { setEditing(true); setDraft(goal?.date ?? (today ? addDays(today, 14) : "")); }}>{goal ? c.goalChange : c.goalSet}</Button> : null}
          </div>
          {owner && editing ? (
            <div className="mt-3 flex flex-wrap items-center gap-2 motion-safe:animate-[land_.28s_cubic-bezier(.2,.8,.2,1)]">
              <label className="min-w-0 flex-1 basis-40">
                <span className="sr-only">{c.goalPick}</span>
                <input type="date" data-testid="goal-input" value={value} min={today ?? undefined} onChange={(e) => setDraft(e.target.value)} className={fieldClass} />
              </label>
              <Button variant="primary" icon={CalendarCheck} disabled={busy || !value} data-testid="goal-save" onClick={() => { void save(); }}>{c.goalSet}</Button>
              {goal ? <Button variant="ghost" icon={X} disabled={busy} onClick={() => { void desk.setGoal(project, null).then((ok) => { if (ok) { setEditing(false); setDraft(null); } }); }}>{c.goalClear}</Button> : null}
              <Button variant="ghost" disabled={busy} onClick={() => { setEditing(false); setDraft(null); }}>{c.cancel}</Button>
            </div>
          ) : null}
          <p className="mt-2 text-sm text-muted">{goal ? c.goalNote : owner ? c.goalNote : c.goalOwnerOnly}</p>
          {goal ? (
            <div className="mt-4 border-t border-line pt-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-ink">{c.suggested}</h3>
                  <p className="text-sm text-muted">{c.suggestedNote}</p>
                </div>
                {rows.length > 1 ? (
                  <Button size="sm" icon={CalendarCheck} data-testid="deadline-set-all" disabled={desk.pending.has("set-dues")}
                    onClick={() => { void desk.setDues(rows.map((p) => ({ item: items.get(p.itemId)!, date: p.suggest }))); }}>{c.setAll(rows.length)}</Button>
                ) : null}
              </div>
              {rows.length ? (
                <ul className="flex flex-col gap-2">
                  {rows.map((p) => <DeadlineRow key={`${p.itemId}:${p.suggest}`} plan={p} item={items.get(p.itemId)!} goal={goal.date} />)}
                </ul>
              ) : <p className="text-sm text-muted">{c.none}</p>}
            </div>
          ) : null}
        </>
      )}
    </Panel>
  );
}

/** Card drawer: this card's suggested deadline, when a goal reaches it and its date does not fit yet. */
export function DrawerDeadline({ item }: { item: Item }) {
  const desk = useDesk();
  const plan = desk.plans.get(item.id);
  // A card can be reached through a card in another project, so the slider tops out at its own goal or its latest safe day.
  const top = goalFor(desk.goals, item.project)?.date ?? plan?.latest;
  if (!plan || !top || plan.reason === null) return null;
  return (
    <section aria-labelledby="drawer-deadline" className="rounded-xl border border-line bg-stone p-3">
      <h3 id="drawer-deadline" className="mb-1.5 text-sm font-semibold text-muted">{c.drawerTitle}</h3>
      <ul><DeadlineRow key={plan.suggest} plan={plan} item={item} goal={top} compact /></ul>
    </section>
  );
}
