"use client";

// R23 "Yours": the open cards that name the signed-in person, soonest first. Cards name people the way the notes do
// ("Fakhruddin Akbari"), and a sign-in can be a handle ("applications.akbari"), so until the person says which name is theirs
// the panel asks once ("This is me"). Matching is exact (src/lib/people/mine.ts): a wrong "yours" would hide work.
import { useState } from "react";
import { ArrowRight, Clock, Lock, UserCheck } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import { DeskEmpty } from "@/components/desk/DeskEmpty";
import { Button, Chip, FunctionChip, Panel, Row, Rows } from "@/ui/kit";
import { claimable, isMine, normName } from "@/lib/people/mine";
import { inProject } from "@/lib/projects/summary";
import { daysUntil, shortDate } from "@/ui/format";
import { copy } from "@/ui/copy";
import { mine as m } from "@/ui/copy/mine";

export default function YoursPanel({ now }: { now: Date }) {
  const desk = useDesk();
  const [pick, setPick] = useState("");
  const cards = inProject(desk.items, desk.project)
    .filter((i) => i.status !== "done" && isMine(i.ownerName, desk.myNames))
    .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || a.title.localeCompare(b.title));
  const linked = desk.profiles.filter((p) => p.userId === desk.actor.id).map((p) => p.name);
  const options = desk.live ? claimable(desk.items, desk.profiles, desk.actor.id).filter((n) => !desk.myNames.includes(normName(n))) : [];
  const shown = desk.myNames.length ? [...new Set([...linked, ...(desk.personName && desk.myNames.includes(normName(desk.personName)) ? [desk.personName] : [])])] : [];

  return (
    <Panel title={m.title} icon={UserCheck} meta={desk.loaded && desk.myNames.length ? m.count(cards.length) : undefined} id="yours">
      {desk.myNames.length ? (
        <>
          <p className="mb-2 text-sm text-muted">{m.note}</p>
          {cards.length === 0 ? <DeskEmpty>{m.empty}</DeskEmpty> : (
            <Rows label={m.title}>
              {cards.slice(0, 8).map((i) => {
                const late = i.dueDate ? -daysUntil(i.dueDate, now) : 0;
                return (
                  <Row key={i.id} title={i.title} meta={<>
                    <FunctionChip fn={i.hrFunction} />
                    {i.sealed ? <Chip tone="seal" icon={Lock}>{m.sealed}</Chip> : null}
                    {late > 0 ? <Chip tone="danger" icon={Clock}>{copy.desk.overdue(late)}</Chip> : i.dueDate ? <span>{m.dueOn(shortDate(i.dueDate)!)}</span> : <Chip tone="warn" icon={Clock}>{m.noDate}</Chip>}
                    {i.project ? <span>{i.project}</span> : null}
                  </>} actions={<Button variant="icon" size="sm" icon={ArrowRight} aria-label={copy.drawer.open(i.title)} title={copy.drawer.open(i.title)} onClick={() => desk.openItem(i.id)} />} />
                );
              })}
            </Rows>
          )}
          {desk.live && shown.length ? (
            <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
              <span>{m.you(shown.join(", "))}</span>
              {linked.map((n) => <Button key={n} size="sm" variant="ghost" aria-label={m.notMeLabel(n)} disabled={desk.pending.has("claim")} onClick={() => void desk.claimName(n, false)}>{m.notMe}</Button>)}
            </p>
          ) : null}
        </>
      ) : (
        <>
          <p className="mb-1 font-semibold text-ink">{m.askTitle}</p>
          <p className="mb-3 max-w-[62ch] text-sm text-muted">{m.askBody}</p>
          {options.length ? <ClaimRow options={options} pick={pick} setPick={setPick} /> : <DeskEmpty>{m.noNames}</DeskEmpty>}
        </>
      )}
    </Panel>
  );
}

function ClaimRow({ options, pick, setPick }: { options: string[]; pick: string; setPick: (s: string) => void }) {
  const desk = useDesk();
  const value = options.includes(pick) ? pick : "";
  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="flex flex-col gap-1 text-sm text-muted">
        <span>{m.pick}</span>
        <select data-testid="yours-pick" value={value} onChange={(e) => setPick(e.target.value)} className="min-h-10 cursor-pointer rounded-lg border border-line-strong bg-raised px-2 text-[0.9375rem] text-ink transition-colors hover:border-muted">
          <option value="">{m.pickNone}</option>
          {options.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
      <Button variant="primary" icon={UserCheck} disabled={!value || desk.pending.has("claim")} onClick={async () => { if (await desk.claimName(value, true)) setPick(""); }}>{m.claim}</Button>
    </div>
  );
}
