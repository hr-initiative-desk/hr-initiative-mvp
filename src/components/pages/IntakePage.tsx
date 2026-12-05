"use client";

// Intake: bring in a meeting, read it, and approve what belongs on the board.
import { DeskEmpty } from "@/components/desk/DeskEmpty";
import { CheckCheck, ChevronLeft, ChevronRight, Eye, FileText, ListChecks } from "lucide-react";
import { useEffect, useState } from "react";
import { onLandRequest, pendingLanding } from "@/lib/land/land";
import { stack as stackCopy } from "@/ui/copy/stack";
import { useTrust } from "@/components/desk/useTrust";
import { QuickYes, TrustOffer, areaName } from "@/components/desk/QuickYes";
import { canGraduate, quickEligible } from "@/lib/trust/ledger";
import { trust as trustCopy } from "@/ui/copy/trust";
import { useDesk } from "@/components/desk/DeskProvider";
import ProposalCard from "@/components/desk/ProposalCard";
import { goalFor } from "@/lib/deadlines/suggest";
import HandItem from "@/components/desk/HandItem";
import ImportFile, { useImport } from "@/components/desk/ImportFile";
import DueRadar from "@/components/desk/DueRadar";
import MeetingSources from "@/components/desk/MeetingSources";
import { ProjectPicker, projectLabel } from "@/components/desk/Projects";
import { NO_PROJECT, proposalProject } from "@/lib/projects/summary";
import { MAX_PROJECT } from "@/lib/data/types";
import { Button, Field, PageHeader, Panel, Stat, fieldClass } from "@/ui/kit";
import type { Reader } from "@/lib/ai/select";
import { copy } from "@/ui/copy";

export default function IntakePage() {
  const desk = useDesk();
  const { draft } = desk;
  const imp = useImport();
  const proposals = desk.project === null ? desk.proposals : desk.proposals.filter((p) => proposalProject(p, desk.meetings) === desk.project);
  // Earned autonomy: proposals in areas the person trusts wait in a checked list; the rest are reviewed one by one.
  const tr = useTrust();
  // "Review this one on its own" sends a quick-list proposal back to the full card, with Edit and Reject.
  const [pulled, setPulled] = useState<Set<string>>(new Set());
  const quick = proposals.filter((p) => !pulled.has(p.id) && quickEligible(p.data, tr.ledger));
  const each = proposals.filter((p) => !quick.includes(p));
  const decided = async (p: (typeof proposals)[number], ok: Promise<boolean>, outcome: "clean" | "edited" | "rejected") => {
    const forKey = tr.key;
    if (await ok && tr.note(p, outcome, forKey)) desk.say({ tone: "warn", text: trustCopy.dropped(areaName(p.data.hr_function)) });
  };
  // Phone stack: which proposal is showing. Approving or rejecting one shrinks the list, so clamp.
  const [stackAt, setAt] = useState(0);
  const at = Math.max(0, Math.min(stackAt, each.length - 1));
  // A landing on one proposal (from the radar, the pressure map or Today) brings it to the top of the phone stack,
  // so the shell can find it, scroll to it and light it up. Ids only.
  const eachIds = each.map((p) => p.id).join(",");
  useEffect(() => {
    const show = (id: string) => { const k = eachIds.split(",").indexOf(id); if (k >= 0) setAt(k); };
    const p = pendingLanding();
    if (p?.kind === "item") queueMicrotask(() => show(p.id));
    return onLandRequest((t) => { if (t.kind === "item") show(t.id); });
  }, [eachIds]);
  const standard = proposals.filter((p) => canGraduate(p.data));
  const stats = {
    actions: proposals.length,
    owner: proposals.filter((p) => !p.data.owner.name).length,
    date: proposals.filter((p) => !p.data.due.date).length,
    sealed: proposals.filter((p) => p.data.sensitivity.level === "sealed").length,
  };
  return (
    <>
      <PageHeader title={copy.intake.title} subtitle={copy.intake.subtitle} actions={<ProjectPicker />} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {/* Below xl the column dissolves into the grid so the radar can sit after "Needs your yes" on a phone. */}
        <div className="flex flex-col gap-5 max-xl:contents">
          <div data-guide="sources"><MeetingSources compact /></div>
          <Panel title={copy.intake.sources} icon={FileText} id="sources">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,11rem)]">
              <Field label={copy.desk.meetingTitle}><input value={draft.title} onChange={(e) => desk.setDraft({ title: e.target.value })} className={fieldClass} /></Field>
              <Field label={copy.desk.meetingDate}><input type="date" value={draft.date} onChange={(e) => desk.setDraft({ date: e.target.value })} className={fieldClass} /></Field>
            </div>
            <div className="mt-3">
              <Field label={copy.projects.field} hint={copy.projects.fieldHint}>
                <input
                  value={draft.project}
                  maxLength={MAX_PROJECT}
                  list="hrid-projects"
                  placeholder={desk.project && desk.project !== NO_PROJECT ? desk.project : ""}
                  onChange={(e) => desk.setDraft({ project: e.target.value })}
                  className={fieldClass}
                />
                <datalist id="hrid-projects">{desk.projects.filter((p) => p.name).map((p) => <option key={p.key} value={projectLabel(p)} />)}</datalist>
              </Field>
            </div>
            <div className="mt-3">
              <Field label={copy.desk.notesLabel}>
                <textarea
                  data-guide="notes"
                  value={draft.notes}
                  onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); }}
                  onDrop={imp.onDrop}
                  onChange={(e) => desk.setDraft({ notes: e.target.value })}
                  rows={12}
                  placeholder={copy.desk.notesPlaceholder}
                  className="min-h-48 w-full resize-y rounded-lg border border-line-strong bg-raised p-3 text-[0.9375rem] leading-relaxed text-ink placeholder:text-muted"
                />
              </Field>
              <ImportFile imp={imp} />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button data-guide="read" variant="primary" icon={Eye} disabled={desk.busy || !draft.notes.trim() || !desk.repo} onClick={() => desk.readNotes()}>
                {desk.busy ? copy.desk.reading : copy.intake.readTheNotes}
              </Button>
              <Button data-guide="sample" onClick={desk.loadSample}>{copy.desk.loadSample}</Button>
              <label className="ml-auto inline-flex max-w-full flex-wrap items-center gap-2 text-sm text-muted">
                {copy.desk.readerLabel}
                <select value={desk.reader} onChange={(e) => desk.setReader(e.target.value as Reader)} disabled={desk.busy} className="min-h-10 max-w-full min-w-0 cursor-pointer rounded-lg border border-line-strong bg-raised px-2 text-sm text-ink transition-colors hover:border-muted disabled:cursor-default disabled:opacity-45">
                  {desk.readers.map((r) => <option key={r} value={r}>{r === "openai" && desk.readers.includes("claude") ? copy.desk.readerShortBackup : copy.desk.readerShort[r]}</option>)}
                </select>
              </label>
            </div>
            {!desk.live && desk.reader === "claude" ? <p className="mt-2 text-xs text-muted">{copy.desk.guestReaderNote}</p> : null}
            <label className="mt-3 inline-flex items-center gap-2 text-sm text-muted">
              <input type="checkbox" checked={desk.outage} onChange={(e) => desk.setOutage(e.target.checked)} className="size-4 accent-[var(--laurel)]" />
              {copy.desk.simulateOutage}
            </label>
            <HandItem open={desk.handOpen} onToggle={desk.setHandOpen} onAdd={desk.addHand} busy={desk.busy} />
          </Panel>
          <div data-advanced className="contents">
          <Panel title={copy.intake.stats} icon={ListChecks}>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <Stat value={stats.actions} label={copy.intake.statActions} />
              <Stat value={stats.owner} label={copy.intake.statOwner} />
              <Stat value={stats.date} label={copy.intake.statDate} />
              <Stat value={stats.sealed} label={copy.intake.statSealed} />
            </div>
          </Panel>
          <div className="max-xl:order-last"><DueRadar /></div>
          </div>
        </div>
        <Panel
          title={copy.intake.needsYes}
          icon={CheckCheck}
          id="needs-yes"
          meta={proposals.length ? copy.intake.waiting(proposals.length) : undefined}
        >
          {standard.length > 1 ? (
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted">{copy.desk.approveAllNote}</p>
              <Button icon={CheckCheck} size="sm" disabled={desk.pending.has("approve-all")} onClick={() => desk.approveAll()}>{copy.desk.approveAll(standard.length)}</Button>
            </div>
          ) : null}
          <TrustOffer tr={tr} />
          <QuickYes tr={tr} list={quick} onReview={(id) => { setPulled((s) => new Set(s).add(id)); setAt(0); }} />
          {each.length === 0 ? (
            proposals.length ? null : <DeskEmpty>{desk.viewerIsColleague ? copy.desk.colleagueProposals : copy.regions.review.empty}</DeskEmpty>
          ) : (
            <>
            {each.length > 1 ? (
              <div role="group" aria-label={stackCopy.label} className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-line bg-stone px-2 py-1.5 sm:hidden">
                <button className="inline-flex size-10 cursor-pointer items-center justify-center rounded-lg border border-line bg-raised text-ink transition-colors duration-150 hover:bg-stone-2 disabled:pointer-events-none disabled:opacity-45" aria-label={stackCopy.prev} disabled={at === 0} onClick={() => setAt(at - 1)}><ChevronLeft size={18} aria-hidden /></button>
                <p aria-live="polite" className="text-sm font-semibold text-ink">{stackCopy.position(at + 1, each.length)}</p>
                <button className="inline-flex size-10 cursor-pointer items-center justify-center rounded-lg border border-line bg-raised text-ink transition-colors duration-150 hover:bg-stone-2 disabled:pointer-events-none disabled:opacity-45" aria-label={stackCopy.next} disabled={at >= each.length - 1} onClick={() => setAt(at + 1)}><ChevronRight size={18} aria-hidden /></button>
              </div>
            ) : null}
            <ol className="flex flex-col">
              {each.map((p, k) => (
                <ProposalCard
                  profiles={desk.profiles}
                  people={desk.members.map((m) => m.name)}
                  key={p.id}
                  stack={k === at ? "current" : "hidden"}
                  n={k + 1}
                  p={p}
                  areas={desk.areas}
                  goal={p.data.sensitivity.level === "standard" ? goalFor(desk.goals, proposalProject(p, desk.meetings)) : null}
                  busy={desk.pending.has(`p:${p.id}`) || desk.pending.has("approve-all")}
                  onApprove={(edits) => decided(p, desk.approve(p, edits), edits ? "edited" : "clean")}
                  onReject={() => decided(p, desk.reject(p), "rejected")}
                  onApproveShared={(edits) => desk.approveShared(p, edits)}
                />
              ))}
            </ol>
            </>
          )}
        </Panel>
      </div>
    </>
  );
}
