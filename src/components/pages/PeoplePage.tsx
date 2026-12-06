"use client";

import { HelpTip } from "@/components/shell/HelpTip";
// People and access: the team (profiles that drive owner suggestions), who carries what (a count, never a rating), and who can read sealed work.
import { DeskEmpty } from "@/components/desk/DeskEmpty";
import { Eye, EyeOff, Lock, Users } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import { Button, FN_MARK, PageHeader, Panel, isFn } from "@/ui/kit";
import { ProjectPicker } from "@/components/desk/Projects";
import AccountabilityWeb from "@/components/desk/AccountabilityWeb";
import TeamPanel from "@/components/desk/TeamPanel";
import { inProject } from "@/lib/projects/summary";
import { copy } from "@/ui/copy";

export default function PeoplePage() {
  const desk = useDesk();
  const items = inProject(desk.items, desk.project);
  const active = items.filter((i) => !i.sealed && i.status !== "done");
  const people = Object.entries(active.reduce<Record<string, typeof active>>((a, i) => {
    const k = i.ownerName ?? "";
    (a[k] ??= []).push(i);
    return a;
  }, {})).sort((a, b) => (a[0] === "" ? 1 : b[0] === "" ? -1 : a[0].localeCompare(b[0])));
  const max = Math.max(1, ...people.map(([, l]) => l.length));
  const sealed = items.filter((i) => i.sealed);

  return (
    <>
      <PageHeader title={copy.people.title} subtitle={copy.people.subtitle} actions={<ProjectPicker />} />
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,8fr)_minmax(0,4fr)]">
        <div className="flex min-w-0 flex-col gap-5">
        <TeamPanel items={items} />
        <AccountabilityWeb items={items} />
        <Panel title={copy.people.load} icon={Users} id="load">
          <p className="mb-3 text-sm text-muted">{copy.people.loadNote}</p>
          {people.length === 0 ? <DeskEmpty>{copy.people.loadEmpty}</DeskEmpty> : (
            <ul className="flex flex-col gap-3">
              {people.map(([name, list]) => (
                <li key={name || "none"} className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)_2rem] items-center gap-3">
                  <span className={`truncate text-sm ${name ? "font-semibold text-ink" : "text-muted"}`}>{name || copy.people.noOwner}</span>
                  <span className="flex h-3 overflow-hidden rounded-[2px] bg-stone-2" style={{ width: `${(list.length / max) * 100}%` }} role="img" aria-label={`${list.length}`}>
                    {list.map((i) => <i key={i.id} className={`block h-full flex-1 border-r border-raised last:border-0 ${isFn(i.hrFunction) ? FN_MARK[i.hrFunction] : "bg-muted"}`} title={i.title} />)}
                  </span>
                  <span className="text-right text-sm text-muted tabular-nums">{list.length}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        </div>
        <Panel title={copy.people.sealedWork} icon={Lock} id="sealed" tip={<HelpTip tip="sealed" />}>
          <p className="mb-3 text-sm text-ink-body">{copy.people.sealedBody}</p>
          {sealed.length === 0 ? <DeskEmpty>{desk.viewerIsColleague ? copy.desk.sealedHiddenNote : copy.people.sealedEmpty}</DeskEmpty> : (
            <ul className="flex flex-col gap-2.5">
              {sealed.map((i) => (
                <li key={i.id} className="rounded-xl border border-porphyry-line bg-porphyry-soft p-3.5">
                  <p className="flex items-start gap-2 font-semibold text-ink"><Lock size={16} aria-hidden className="mt-1 shrink-0 text-porphyry" /><button onClick={() => desk.openItem(i.id)} title={copy.drawer.open(i.title)} className="cursor-pointer text-left underline-offset-2 hover:underline hover:text-laurel-ink">{i.title}</button></p>
                  <p className="mt-1.5 text-sm text-muted">{copy.people.readers(`${desk.nameOf(i.createdBy)} (${copy.people.creator})`)}</p>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4">
            {desk.mode === "guest" ? (
              <>
                <Button className="w-full" icon={desk.viewerIsColleague ? EyeOff : Eye} onClick={() => desk.setWho(desk.viewerIsColleague ? "you" : "colleague")}>
                  {desk.viewerIsColleague ? copy.people.back : copy.people.prove}
                </Button>
                {desk.viewerIsColleague ? <p className="mt-2 text-sm text-porphyry">{copy.people.proofGuest}</p> : null}
              </>
            ) : <p className="text-sm text-muted">{copy.people.proofLive}</p>}
          </div>
        </Panel>
      </div>
      {/* Legend for the bars, always with text labels */}
      {people.length ? (
        <ul className="mt-4 flex flex-wrap gap-3 text-xs text-muted" aria-label={copy.today.byArea}>
          {[...new Set(active.map((i) => i.hrFunction))].map((f) => (
            <li key={f} className="flex items-center gap-1.5"><i className={`block size-2.5 rounded-[2px] ${isFn(f) ? FN_MARK[f] : "bg-muted"}`} />{isFn(f) ? copy.functions[f] : f}</li>
          ))}
        </ul>
      ) : null}
    </>
  );
}
